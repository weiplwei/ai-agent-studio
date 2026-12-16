import crypto from 'node:crypto';
import type { StudioEvent } from '@studio/shared';
import { redactText, sanitizeRecord } from '@studio/shared';

export interface AntigravityHookPayload {
  conversationId?: string;
  workspacePaths?: string[];
  transcriptPath?: string;
  artifactDirectoryPath?: string;
  modelName?: string;
  lastUserInput?: string;
  hookEventName?: string;
  cwd?: string;
  stepIdx?: number;
  invocationNum?: number;
  error?: string;
  terminationReason?: string;
  fullyIdle?: boolean;
  toolCall?: {
    id?: string;
    name?: string;
    args?: Record<string, unknown>;
  };
}

export function normalizeHookPayload(rawPayload: unknown): StudioEvent | null {
  if (!rawPayload || typeof rawPayload !== 'object') return null;
  const payload = sanitizeRecord(rawPayload as AntigravityHookPayload);
  const conversationId = payload.conversationId;
  if (!conversationId) return null;

  const now = new Date().toISOString();
  const hookName = payload.hookEventName ?? '';
  const workspacePath = payload.workspacePaths?.[0] ?? payload.cwd ?? null;
  const stepIdx = typeof payload.stepIdx === 'number' ? payload.stepIdx : undefined;
  const uniqueHash = crypto
    .createHash('sha1')
    .update(`${conversationId}:${hookName}:${stepIdx ?? ''}:${payload.toolCall?.id ?? ''}:${payload.invocationNum ?? ''}`)
    .digest('hex')
    .slice(0, 12);

  switch (hookName) {
    case 'SessionStart':
      return {
        id: `hk-${uniqueHash}`,
        dedupeKey: `hk:${conversationId}:SessionStart`,
        type: 'session.created',
        timestamp: now,
        source: 'hook',
        isDemo: false,
        conversationId,
        workspacePath,
        modelRaw: payload.modelName ?? null,
        taskSummary: payload.lastUserInput ? redactText(payload.lastUserInput, 140) : null,
        isRunning: true,
      };

    case 'PreInvocation':
      return {
        id: `hk-${uniqueHash}`,
        dedupeKey: `hk:${conversationId}:PreInv:${payload.invocationNum ?? now}`,
        type: payload.invocationNum === 0 && payload.lastUserInput ? 'task.assigned' : 'agent.started',
        timestamp: now,
        source: 'hook',
        isDemo: false,
        conversationId,
        workspacePath,
        modelRaw: payload.modelName ?? null,
        taskSummary: payload.lastUserInput ? redactText(payload.lastUserInput, 140) : null,
        isRunning: true,
      };

    case 'PreToolUse': {
      const toolName = payload.toolCall?.name ?? 'unknown_tool';
      const argsSummary = summarizeHookArgs(payload.toolCall?.args);
      const isApproval = toolName.toLowerCase() === 'ask_question';
      return {
        id: `hk-${uniqueHash}`,
        dedupeKey: `hk:${conversationId}:PreTool:${payload.toolCall?.id ?? stepIdx ?? now}`,
        type: isApproval ? 'approval.requested' : 'tool.started',
        timestamp: now,
        source: 'hook',
        isDemo: false,
        conversationId,
        workspacePath,
        modelRaw: payload.modelName ?? null,
        toolName,
        toolCallId: payload.toolCall?.id ?? null,
        toolArgsSummary: argsSummary,
        waitingReason: isApproval ? argsSummary || '等待老板确认提问' : null,
        isRunning: true,
        stepIndex: stepIdx,
      };
    }

    case 'PostToolUse': {
      const toolName = payload.toolCall?.name ?? 'unknown_tool';
      return {
        id: `hk-${uniqueHash}`,
        dedupeKey: `hk:${conversationId}:PostTool:${payload.toolCall?.id ?? stepIdx ?? now}`,
        type: 'tool.completed',
        timestamp: now,
        source: 'hook',
        isDemo: false,
        conversationId,
        workspacePath,
        toolName,
        toolCallId: payload.toolCall?.id ?? null,
        toolError: payload.error ? redactText(payload.error, 240) : null,
        isRunning: true,
        stepIndex: stepIdx,
      };
    }

    case 'PostInvocation':
      return {
        id: `hk-${uniqueHash}`,
        dedupeKey: `hk:${conversationId}:PostInv:${payload.invocationNum ?? now}`,
        type: 'state.unknown',
        timestamp: now,
        source: 'hook',
        isDemo: false,
        conversationId,
        workspacePath,
        isRunning: true,
      };

    case 'Stop': {
      const reason = payload.terminationReason ?? 'NO_TOOL_CALL';
      if (reason === 'ERROR' || payload.error) {
        return {
          id: `hk-${uniqueHash}`,
          dedupeKey: `hk:${conversationId}:Stop:${now}`,
          type: 'task.failed',
          timestamp: now,
          source: 'hook',
          isDemo: false,
          conversationId,
          workspacePath,
          toolError: redactText(payload.error || reason, 240),
          isRunning: false,
        };
      }
      if (reason === 'USER_CANCELED') {
        return {
          id: `hk-${uniqueHash}`,
          dedupeKey: `hk:${conversationId}:Stop:${now}`,
          type: 'agent.cancelled',
          timestamp: now,
          source: 'hook',
          isDemo: false,
          conversationId,
          workspacePath,
          isRunning: false,
        };
      }
      return {
        id: `hk-${uniqueHash}`,
        dedupeKey: `hk:${conversationId}:Stop:${now}`,
        type: payload.fullyIdle ? 'task.completed' : 'agent.waiting',
        timestamp: now,
        source: 'hook',
        isDemo: false,
        conversationId,
        workspacePath,
        waitingReason: payload.fullyIdle ? null : '等待后台子任务结束',
        deliverableSummary: payload.fullyIdle ? '本轮执行正常完成' : null,
        isRunning: !payload.fullyIdle,
      };
    }

    default:
      return null;
  }
}

function summarizeHookArgs(args?: Record<string, unknown>): string {
  if (!args) return '';
  for (const key of ['CommandLine', 'Path', 'focus', 'query', 'Role', 'Prompt']) {
    if (typeof args[key] === 'string') return redactText(args[key] as string, 140);
  }
  return redactText(JSON.stringify(args), 140);
}
