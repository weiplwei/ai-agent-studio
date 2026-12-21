import crypto from 'node:crypto';
import type { StudioEvent } from '@studio/shared';
import {
  extractModifiedFilesFromToolArgs,
  extractStepProgressFromToolArgs,
  redactText,
  sanitizeRecord,
  unwrapArgValue,
} from '@studio/shared';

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
  if (!rawPayload || typeof rawPayload !== 'object' || Array.isArray(rawPayload)) return null;
  const payload = sanitizeRecord(rawPayload as AntigravityHookPayload);
  const conversationId = typeof payload.conversationId === 'string' ? payload.conversationId.trim() : '';
  if (!conversationId) return null;

  const now = new Date().toISOString();
  const hookName = typeof payload.hookEventName === 'string' ? payload.hookEventName : '';
  const workspacePaths = Array.isArray(payload.workspacePaths) ? payload.workspacePaths : [];
  const workspacePath =
    (typeof workspacePaths[0] === 'string' ? workspacePaths[0] : null) ??
    (typeof payload.cwd === 'string' ? payload.cwd : null);
  const stepIdx = typeof payload.stepIdx === 'number' && Number.isFinite(payload.stepIdx) ? payload.stepIdx : undefined;
  const invNum =
    typeof payload.invocationNum === 'number' && Number.isFinite(payload.invocationNum)
      ? payload.invocationNum
      : undefined;
  const turnToken = invNum ?? stepIdx ?? now;
  const includeTurn =
    hookName === 'Stop' || hookName === 'PreInvocation' || hookName === 'PostInvocation';
  const uniqueHash = crypto
    .createHash('sha1')
    .update(`${conversationId}:${hookName}:${stepIdx ?? ''}:${payload.toolCall?.id ?? ''}:${invNum ?? ''}:${includeTurn ? turnToken : ''}`)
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
      const rawToolArgs = (rawPayload as AntigravityHookPayload).toolCall?.args;
      const modifiedFiles = extractModifiedFilesFromToolArgs(toolName, rawToolArgs);
      const stepProgress = extractStepProgressFromToolArgs(toolName, payload.toolCall?.args);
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
        ...(modifiedFiles.length > 0 ? { modifiedFiles } : {}),
        ...(stepProgress ? { stepProgress } : {}),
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
      const reason = typeof payload.terminationReason === 'string' ? payload.terminationReason : 'NO_TOOL_CALL';
      const stopDedupe = `hk:${conversationId}:Stop:${invNum ?? stepIdx ?? now}`;
      if (reason === 'ERROR' || payload.error) {
        return {
          id: `hk-${uniqueHash}`,
          dedupeKey: stopDedupe,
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
          dedupeKey: stopDedupe,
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
        dedupeKey: stopDedupe,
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
  if (!args || typeof args !== 'object') return '';
  for (const key of ['CommandLine', 'Path', 'focus', 'query', 'Role', 'toolSummary', 'Prompt', 'question']) {
    if (args[key] !== undefined) return redactText(unwrapArgValue(args[key]), 140);
  }
  return redactText(JSON.stringify(sanitizeRecord(args)), 140);
}
