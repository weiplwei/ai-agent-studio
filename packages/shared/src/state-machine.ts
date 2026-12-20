import type { AgentWorkState, DepartmentId, JobRole, ReasoningTier } from './types.js';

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
    name === 'swarm'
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
  if (name === 'run_command' || name.includes('run_checks')) {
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
  if (lower.includes('xhigh') || lower.includes('extra')) reasoningTier = 'Extra High';
  else if (lower.includes('-high') || lower.endsWith('high')) reasoningTier = 'High';
  else if (lower.includes('medium')) reasoningTier = 'Medium';
  else if (lower.includes('low') || lower.includes('lite')) reasoningTier = 'Low';

  let modelDisplay = modelRaw;
  if (lower.includes('gemini-4-neon')) modelDisplay = 'Gemini 4 Neon';
  else if (lower.includes('gemini-4-carbon')) modelDisplay = 'Gemini 4 Carbon';
  else if (lower.includes('gemini-4-hydrogen')) modelDisplay = 'Gemini 4 Hydrogen';
  else if (lower.includes('orchestrator')) modelDisplay = 'Orchestrator';
  else if (lower.includes('claude-sonnet')) modelDisplay = modelRaw.replace(/-high|-medium|-low/gi, '');
  else if (lower === 'flash') modelDisplay = 'Flash (Tier Alias)';
  else if (lower === 'flash_lite') modelDisplay = 'Flash Lite (Tier Alias)';
  else if (lower === 'pro') modelDisplay = 'Pro (Tier Alias)';

  return { modelDisplay, reasoningTier };
}
