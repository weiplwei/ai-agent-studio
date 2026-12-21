import { execFile } from 'node:child_process';
import fs from 'node:fs';
import { promisify } from 'node:util';
import { redactText } from '@studio/shared';

const execFileAsync = promisify(execFile);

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

  const runGit = async (args: string[]): Promise<string> => {
    const { stdout } = await execFileAsync('git', ['-c', 'core.fsmonitor=false', ...args], {
      cwd: workspacePath,
      timeout: 5000,
      maxBuffer: 256 * 1024,
      windowsHide: true,
    });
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
      runGit(['diff', '--stat', '--no-ext-diff']).catch(() => ''),
      runGit(['diff', '--no-ext-diff', '--unified=2']).catch((err: NodeJS.ErrnoException) =>
        err?.code === 'ERR_CHILD_PROCESS_STDIO_MAXBUFFER' ? diffOverflowMsg('工作区') : '',
      ),
      runGit(['diff', '--cached', '--stat', '--no-ext-diff']).catch(() => ''),
      runGit(['diff', '--cached', '--no-ext-diff', '--unified=2']).catch((err: NodeJS.ErrnoException) =>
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
