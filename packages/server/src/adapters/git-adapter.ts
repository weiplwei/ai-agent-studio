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

  const runGit = async (args: string[]): Promise<string> => {
    const { stdout } = await execFileAsync('git', args, {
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

    const [branchOut, statusOut, statOut, diffOut, logOut] = await Promise.all([
      runGit(['rev-parse', '--abbrev-ref', 'HEAD']).catch(() => ''),
      runGit(['status', '--short']).catch(() => ''),
      runGit(['diff', '--stat']).catch(() => ''),
      runGit(['diff', '--unified=2']).catch(() => ''),
      runGit(['log', '-n', '8', '--oneline']).catch(() => ''),
    ]);

    return {
      available: true,
      branch: branchOut.trim() || 'HEAD',
      statusLines: statusOut
        .split(/\r?\n/)
        .map((s) => redactText(s, 180))
        .filter(Boolean)
        .slice(0, 50),
      diffStat: redactText(statOut.trim(), 2000),
      diffPreview: redactText(diffOut.trim(), 8000),
      recentCommits: logOut
        .split(/\r?\n/)
        .map((s) => redactText(s, 140))
        .filter(Boolean),
    };
  } catch (err) {
    return {
      available: false,
      reason: err instanceof Error ? err.message : 'Git 检查不可用',
      statusLines: [],
      diffStat: '',
      diffPreview: '',
      recentCommits: [],
    };
  }
}
