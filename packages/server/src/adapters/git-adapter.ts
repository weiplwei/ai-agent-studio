import { execFile } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';
import { redactText } from '@studio/shared';

const execFileAsync = promisify(execFile);

let cachedGitExecutable: string | null | undefined;

/**
 * Resolves and caches an absolute path to the system `git` executable from a safe
 * directory (`os.tmpdir()`) so Windows never resolves a repo-local `git.exe` inside `cwd`.
 */
export async function resolveGitExecutable(): Promise<string | null> {
  if (cachedGitExecutable !== undefined) return cachedGitExecutable;

  const isWin = process.platform === 'win32';
  const locator = isWin
    ? path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'where.exe')
    : 'which';

  try {
    const { stdout } = await execFileAsync(locator, ['git'], {
      cwd: os.tmpdir(),
      timeout: 3000,
      maxBuffer: 64 * 1024,
      windowsHide: true,
    });
    const candidates = stdout
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter((line) => line.length > 0 && path.isAbsolute(line));

    const picked = isWin
      ? candidates.find((p) => /\.(?:exe|cmd)$/i.test(p) && fs.existsSync(p)) ??
        candidates.find((p) => fs.existsSync(p))
      : candidates.find((p) => fs.existsSync(p));

    cachedGitExecutable = picked ?? null;
  } catch {
    // Fallback to well-known system install paths if `where`/`which` is unavailable
    const fallbackPaths = isWin
      ? [
          'C:\\Program Files\\Git\\cmd\\git.exe',
          'C:\\Program Files\\Git\\bin\\git.exe',
          'C:\\Program Files (x86)\\Git\\cmd\\git.exe',
        ]
      : ['/usr/bin/git', '/usr/local/bin/git', '/opt/homebrew/bin/git'];
    cachedGitExecutable = fallbackPaths.find((p) => fs.existsSync(p)) ?? null;
  }
  return cachedGitExecutable;
}

export interface GitInspectionResult {
  available: boolean;
  reason?: string;
  branch?: string;
  statusLines: string[];
  diffStat: string;
  diffPreview: string;
  recentCommits: string[];
}

export async function inspectGitWorkspace(workspacePath: string | null): Promise<GitInspectionResult> {
  if (!workspacePath || !fs.existsSync(workspacePath)) {
    return {
      available: false,
      reason: '当前项目未关联本地工作区目录',
      statusLines: [],
      diffStat: '',
      diffPreview: '',
      recentCommits: [],
    };
  }

  try {
    if (!fs.statSync(workspacePath).isDirectory()) {
      return {
        available: false,
        reason: '关联的工作区路径不是有效目录',
        statusLines: [],
        diffStat: '',
        diffPreview: '',
        recentCommits: [],
      };
    }
  } catch {
    return {
      available: false,
      reason: '无法访问关联的工作区目录',
      statusLines: [],
      diffStat: '',
      diffPreview: '',
      recentCommits: [],
    };
  }

  const gitBin = await resolveGitExecutable();
  if (!gitBin) {
    return {
      available: false,
      reason: '未在系统 PATH 中检测到可用的 git 可执行文件',
      statusLines: [],
      diffStat: '',
      diffPreview: '',
      recentCommits: [],
    };
  }

  const runGit = async (args: string[]): Promise<string> => {
    const { stdout } = await execFileAsync(
      gitBin,
      [
        '-c',
        'core.fsmonitor=false',
        '-c',
        'core.hooksPath=',
        '-c',
        'diff.external=false',
        '-c',
        'filter.lfs.smudge=',
        '-c',
        'filter.lfs.clean=',
        ...args,
      ],
      {
        cwd: workspacePath,
        timeout: 5000,
        maxBuffer: 256 * 1024,
        windowsHide: true,
      },
    );
    return stdout;
  };

  try {
    const inside = (await runGit(['rev-parse', '--is-inside-work-tree'])).trim();
    if (inside !== 'true') {
      return {
        available: false,
        reason: '当前工作区不是 Git 仓库',
        statusLines: [],
        diffStat: '',
        diffPreview: '',
        recentCommits: [],
      };
    }

    const diffOverflowMsg = (label: string) =>
      `[${label} Diff 内容超过 256 KB，已截断显示；请在终端执行 git diff 查看完整内容]`;
    const [branchOut, statusOut, statOut, diffOut, cachedStatOut, cachedDiffOut, logOut] = await Promise.all([
      runGit(['rev-parse', '--abbrev-ref', 'HEAD']).catch(() => ''),
      runGit(['status', '--short']).catch(() => ''),
      runGit(['diff', '--stat', '--no-ext-diff', '--no-textconv']).catch(() => ''),
      runGit(['diff', '--no-ext-diff', '--no-textconv', '--unified=2']).catch((err: NodeJS.ErrnoException) =>
        err?.code === 'ERR_CHILD_PROCESS_STDIO_MAXBUFFER' ? diffOverflowMsg('工作区') : '',
      ),
      runGit(['diff', '--cached', '--stat', '--no-ext-diff', '--no-textconv']).catch(() => ''),
      runGit(['diff', '--cached', '--no-ext-diff', '--no-textconv', '--unified=2']).catch(
        (err: NodeJS.ErrnoException) =>
          err?.code === 'ERR_CHILD_PROCESS_STDIO_MAXBUFFER' ? diffOverflowMsg('暂存区') : '',
      ),
      runGit(['log', '-n', '8', '--oneline']).catch(() => ''),
    ]);

    const unstagedStat = statOut.trim();
    const stagedStat = cachedStatOut.trim();
    const unstagedDiff = diffOut.trim();
    const stagedDiff = cachedDiffOut.trim();

    const combinedStat =
      stagedStat && unstagedStat
        ? `[暂存区 Staged]\n${stagedStat}\n\n[工作区 Unstaged]\n${unstagedStat}`
        : stagedStat
          ? `[暂存区 Staged]\n${stagedStat}`
          : unstagedStat;

    const combinedDiff =
      stagedDiff && unstagedDiff
        ? `[暂存区 Staged]\n${stagedDiff}\n\n[工作区 Unstaged]\n${unstagedDiff}`
        : stagedDiff
          ? `[暂存区 Staged]\n${stagedDiff}`
          : unstagedDiff;

    return {
      available: true,
      branch: redactText(branchOut.trim() || 'HEAD', 120),
      statusLines: statusOut
        .split(/\r?\n/)
        .map((s) => redactText(s, 180))
        .filter(Boolean)
        .slice(0, 50),
      diffStat: redactText(combinedStat, 2000),
      diffPreview: redactText(combinedDiff, 8000),
      recentCommits: logOut
        .split(/\r?\n/)
        .map((s) => redactText(s, 140))
        .filter(Boolean),
    };
  } catch (err) {
    return {
      available: false,
      reason: redactText(err instanceof Error ? err.message : 'Git 检查不可用', 240),
      statusLines: [],
      diffStat: '',
      diffPreview: '',
      recentCommits: [],
    };
  }
}
