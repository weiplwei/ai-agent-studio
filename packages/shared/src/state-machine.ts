import type { AgentWorkState, DepartmentId, JobRole, ReasoningTier, StepChecklistProgress } from './types.js';
import { redactText, unwrapArgValue } from './redactor.js';

export const WORK_STATE_LABELS: Record<AgentWorkState, string> = {
  idle: '空闲中',
  assigned: '已接收任务',
  planning: '规划方案中',
  reading: '阅读代码中',
  coding: '编写代码中',
  researching: '查阅资料中',
  running_command: '执行命令中',
  testing: '运行测试中',
  waiting: '等待中',
  awaiting_approval: '等待老板授权',
  error: '遇到错误',
  submitting: '提交成果中',
  completed: '任务完成',
  offline: '离线/已归档',
  processing: '处理中',
  unknown: '状态未知',
};

const TEST_COMMAND_PATTERN = /\b(vitest|jest|pytest|playwright|mocha|unittest|npm\s+test|pnpm\s+test|yarn\s+test|cargo\s+test|go\s+test|tsc\s+--noEmit|typecheck)\b/i;
const DOC_FILE_PATTERN = /\.(md|mdx|txt|rst)$/i;
const DESIGN_FILE_PATTERN = /\.(css|scss|svg|png|jpg|webp|tsx|jsx)$/i;

/**
 * Maps real Antigravity tool names and optional args to an honest, non-fabricated AgentWorkState.
 */
export function mapToolToWorkState(toolName?: string | null, argsSummary?: string | null): AgentWorkState {
  if (!toolName) return 'processing';
  const name = toolName.toLowerCase();

  if (name === 'ask_question') return 'awaiting_approval';
  if (
    name === 'update_steps' ||
    name === 'enter_plan_mode' ||
    name === 'exit_plan_mode' ||
    name === 'update_focus' ||
    name === 'invoke_subagent' ||
    name === 'swarm' ||
    name === 'run_workflow' ||
    name === 'define_subagent' ||
    name === 'manage_subagents' ||
    name === 'schedule'
  ) {
    return 'planning';
  }
  if (name === 'send_message') return 'submitting';
  if (
    name === 'read_file' ||
    name.includes('read_slices') ||
    name.includes('quick_outline') ||
    name === 'list_resources' ||
    name === 'read_resource'
  ) {
    return 'reading';
  }
  if (
    name === 'edit_file' ||
    name === 'write_file' ||
    name.includes('apply_edits')
  ) {
    return 'coding';
  }
  if (
    name === 'search_web' ||
    name.includes('batch_search') ||
    name === 'webview_browser' ||
    name.includes('search_docs') ||
    name.includes('ctx_search') ||
    name === 'search_marketplace' ||
    name.includes('gemini_get_doc')
  ) {
    return 'researching';
  }
  if (name === 'run_command' || name.includes('run_checks') || name === 'manage_task') {
    if (argsSummary && TEST_COMMAND_PATTERN.test(argsSummary)) {
      return 'testing';
    }
    return 'running_command';
  }
  if (name.includes('image')) {
    return 'coding';
  }
  return 'processing';
}

export function inferDepartmentFromContext(opts: {
  roleHint?: string | null;
  typeNameHint?: string | null;
  workState?: AgentWorkState;
  toolName?: string | null;
  filePath?: string | null;
  isRoot?: boolean;
}): { department: DepartmentId; role: JobRole } {
  // Prioritize explicit Role hint over generic subagent TypeName (e.g. TypeName "research" acting as Security Reviewer)
  const roleOnly = (opts.roleHint ?? '').toLowerCase();
  const hint = `${roleOnly} ${(opts.typeNameHint ?? '').toLowerCase()}`;

  const matchByText = (text: string): { department: DepartmentId; role: JobRole } | null => {
    if (text.includes('security') || text.includes('review') || text.includes('审查') || text.includes('安全')) {
      return { department: 'security_review', role: 'reviewer' };
    }
    if (/\bqa\b/.test(text) || text.includes('test') || text.includes('测试')) {
      return { department: 'qa', role: 'qa_engineer' };
    }
    if (text.includes('architect') || text.includes('架构')) {
      return { department: 'architecture', role: 'architect' };
    }
    if (text.includes('design') || /\bui\b/.test(text) || text.includes('image') || text.includes('设计')) {
      return { department: 'design', role: 'designer' };
    }
    if (text.includes('devops') || text.includes('docker') || /\bops\b/.test(text) || text.includes('deploy') || text.includes('运维')) {
      return { department: 'devops', role: 'devops' };
    }
    if (/\bdocs?\b/.test(text) || text.includes('documentation') || text.includes('writer') || text.includes('文档')) {
      return { department: 'docs', role: 'writer' };
    }
    if (/\bdev\b/.test(text) || text.includes('engineer') || text.includes('coder') || text.includes('developer') || text.includes('开发')) {
      return { department: 'engineering', role: 'developer' };
    }
    if (text.includes('research') || text.includes('browser') || text.includes('情报') || text.includes('研究')) {
      return { department: 'research', role: 'researcher' };
    }
    return null;
  };

  const fromRole = roleOnly ? matchByText(roleOnly) : null;
  if (fromRole) return fromRole;
  const fromCombined = matchByText(hint);
  if (fromCombined) return fromCombined;

  if (opts.isRoot) {
    return { department: 'hq', role: 'general_manager' };
  }

  if (opts.workState === 'testing') return { department: 'qa', role: 'qa_engineer' };
  if (opts.workState === 'researching') return { department: 'research', role: 'researcher' };
  if (opts.workState === 'running_command') return { department: 'devops', role: 'devops' };
  if (opts.filePath && DOC_FILE_PATTERN.test(opts.filePath)) {
    return { department: 'docs', role: 'writer' };
  }
  if (opts.filePath && DESIGN_FILE_PATTERN.test(opts.filePath) && opts.workState === 'coding') {
    return { department: 'design', role: 'designer' };
  }
  if (opts.workState === 'coding' || opts.workState === 'reading') {
    return { department: 'engineering', role: 'developer' };
  }
  return { department: 'hq', role: 'general_manager' };
}

export function parseModelInfo(modelRaw?: string | null): {
  modelDisplay: string;
  reasoningTier: ReasoningTier;
} {
  if (!modelRaw) {
    return { modelDisplay: '未知模型', reasoningTier: '未知' };
  }
  const lower = modelRaw.toLowerCase();

  let reasoningTier: ReasoningTier = '未知';
  if (/(?:^|[\s(\-_])(?:xhigh|extra(?:[\s_-]?high)?)(?:$|[\s)\-_])/i.test(modelRaw)) {
    reasoningTier = 'Extra High';
  } else if (/(?:^|[\s(\-_])high(?:$|[\s)\-_])/i.test(modelRaw)) {
    reasoningTier = 'High';
  } else if (/(?:^|[\s(\-_])medium(?:$|[\s)\-_])/i.test(modelRaw)) {
    reasoningTier = 'Medium';
  } else if (/(?:^|[\s(\-_])(?:low|lite)(?:$|[\s)\-_])/i.test(modelRaw)) {
    reasoningTier = 'Low';
  }

  let modelDisplay = modelRaw;
  if (/\bgemini[\s_-]+(?:4[\s_-]+)?neon\b/i.test(modelRaw)) modelDisplay = 'Gemini 4 Neon';
  else if (/\bgemini[\s_-]+(?:4[\s_-]+)?carbon\b/i.test(modelRaw)) modelDisplay = 'Gemini 4 Carbon';
  else if (/\bgemini[\s_-]+(?:4[\s_-]+)?hydrogen\b/i.test(modelRaw)) modelDisplay = 'Gemini 4 Hydrogen';
  else if (/\bgemini[\s_-]+(?:4[\s_-]+)?helium\b/i.test(modelRaw)) modelDisplay = 'Gemini 4 Helium';
  else if (lower.includes('orchestrator')) modelDisplay = 'Orchestrator';
  else if (/claude[\s_-]+(?:sonnet|opus|haiku)/i.test(modelRaw)) {
    modelDisplay = modelRaw
      .replace(/(?:-(?:xhigh|high|medium|low)|\s*\((?:xhigh|high|medium|low)\))/gi, '')
      .trim();
  } else if (lower === 'flash') modelDisplay = 'Flash (Tier Alias)';
  else if (lower === 'flash_lite') modelDisplay = 'Flash Lite (Tier Alias)';
  else if (lower === 'pro') modelDisplay = 'Pro (Tier Alias)';

  return { modelDisplay, reasoningTier };
}

export function extractModifiedFilesFromToolArgs(
  toolName: string,
  args: Record<string, unknown> | undefined,
): string[] {
  if (!args || typeof args !== 'object') return [];
  const lower = toolName.toLowerCase();
  if (lower === 'write_file' || lower === 'edit_file') {
    const p = unwrapArgValue(args.Path);
    return p ? [p] : [];
  }
  if (lower.includes('apply_edits')) {
    let parsedEdits: unknown = args.edits;
    if (typeof parsedEdits === 'string') {
      const rawEditsStr = parsedEdits;
      try {
        parsedEdits = JSON.parse(rawEditsStr);
      } catch {
        const matches = [...rawEditsStr.matchAll(/"path"\s*:\s*"([^"]+)"/g)].map((m) => redactText(m[1], 240));
        return matches.slice(0, 10);
      }
    }
    if (Array.isArray(parsedEdits)) {
      return parsedEdits
        .map((item) =>
          item && typeof item === 'object' && typeof (item as { path?: unknown }).path === 'string'
            ? redactText((item as { path: string }).path, 240)
            : '',
        )
        .filter(Boolean)
        .slice(0, 10);
    }
  }
  return [];
}

export function extractStepProgressFromToolArgs(
  toolName: string,
  args: Record<string, unknown> | undefined,
): StepChecklistProgress | null {
  if (toolName !== 'update_steps' || !args || !args.steps) return null;
  try {
    const raw = typeof args.steps === 'string' ? JSON.parse(args.steps) : args.steps;
    if (!Array.isArray(raw)) return null;
    const total = raw.length;
    const completed = raw.filter((s: { status?: string }) => s?.status === 'done').length;
    const active = raw.find((s: { status?: string; title?: string }) => s?.status === 'in_progress');
    return {
      completed,
      total,
      currentTitle: active?.title ? redactText(String(active.title), 80) : undefined,
    };
  } catch {
    return null;
  }
}
