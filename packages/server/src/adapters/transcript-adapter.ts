import fs from 'node:fs';
import path from 'node:path';
import type { StepChecklistProgress, StudioEvent } from '@studio/shared';
import { redactText, unwrapArgValue } from '@studio/shared';
import type { StudioEventBus } from '../core/event-bus.js';

interface RawTranscriptLine {
  step_index?: number;
  source?: string;
  type?: string;
  status?: string;
  created_at?: string;
  model?: string;
  input_tokens?: number;
  cache_read_tokens?: number;
  output_tokens?: number;
  tool_calls?: Array<{
    name?: string;
    args?: Record<string, unknown>;
  }>;
  content?: string;
  exit_code?: number;
  error?: string;
  // Explicitly ignored/stripped: thinking
}

interface PendingSubagentSpawn {
  roleHint?: string;
  typeNameHint?: string;
  modelHint?: string;
  promptSummary?: string;
}

interface WatchedFileState {
  conversationId: string;
  filePath: string;
  offset: number;
  leftover: string;
  pendingSpawns: PendingSubagentSpawn[];
  knownParentId: string | null;
  knownRoleHint: string | null;
  knownTypeNameHint: string | null;
  lastToolName: string | null;
  lastStepIndex: number;
}

export class TranscriptAdapter {
  private readonly brainDir: string;
  private readonly bus: StudioEventBus;
  private readonly recentLimit: number;
  private readonly pollIntervalMs: number;
  private readonly staleWindowMs: number;
  private readonly watched = new Map<string, WatchedFileState>();
  private dirWatcher: fs.FSWatcher | null = null;
  private pollTimer: NodeJS.Timeout | null = null;

  constructor(opts: {
    brainDir: string;
    bus: StudioEventBus;
    recentLimit?: number;
    pollIntervalMs?: number;
    staleWindowMs?: number;
  }) {
    this.brainDir = opts.brainDir;
    this.bus = opts.bus;
    this.recentLimit = opts.recentLimit ?? 40;
    this.pollIntervalMs = opts.pollIntervalMs ?? 1500;
    this.staleWindowMs = opts.staleWindowMs ?? 20000;
  }

  isAvailable(): { available: boolean; reason: string } {
    if (!fs.existsSync(this.brainDir)) {
      return {
        available: false,
        reason: `未找到 Antigravity 本地会话目录: ${this.brainDir}`,
      };
    }
    return {
      available: true,
      reason: `只读监听本地 Antigravity 会话日志 (${this.brainDir})`,
    };
  }

  start(): void {
    if (!fs.existsSync(this.brainDir)) return;
    this.scanRecentTranscripts();
    try {
      this.dirWatcher = fs.watch(this.brainDir, { persistent: false }, () => {
        this.scanRecentTranscripts();
      });
    } catch {
      // fs.watch on root dir can fail on some Windows network drives; polling covers it
    }
    this.pollTimer = setInterval(() => {
      this.scanRecentTranscripts();
      for (const state of this.watched.values()) {
        this.readIncrement(state);
      }
    }, this.pollIntervalMs);
  }

  stop(): void {
    if (this.dirWatcher) {
      this.dirWatcher.close();
      this.dirWatcher = null;
    }
    if (this.pollTimer) {
      clearInterval(this.pollTimer);
      this.pollTimer = null;
    }
  }

  scanRecentTranscripts(): void {
    if (!fs.existsSync(this.brainDir)) return;
    let entries: string[];
    try {
      entries = fs.readdirSync(this.brainDir);
    } catch {
      return;
    }

    const candidates: Array<{ conversationId: string; filePath: string; mtimeMs: number }> = [];
    for (const id of entries) {
      const filePath = path.join(this.brainDir, id, '.system_generated', 'logs', 'transcript.jsonl');
      try {
        const stat = fs.statSync(filePath);
        if (stat.isFile()) {
          candidates.push({ conversationId: id, filePath, mtimeMs: stat.mtimeMs });
        }
      } catch {
        // ignore dirs without transcript.jsonl
      }
    }

    candidates.sort((a, b) => b.mtimeMs - a.mtimeMs);
    const recent = candidates.slice(0, this.recentLimit);

    // Process oldest-to-newest on initial scan so parent conversations are registered cleanly
    for (const item of [...recent].reverse()) {
      if (!this.watched.has(item.conversationId)) {
        const state: WatchedFileState = {
          conversationId: item.conversationId,
          filePath: item.filePath,
          offset: 0,
          leftover: '',
          pendingSpawns: [],
          knownParentId: null,
          knownRoleHint: null,
          knownTypeNameHint: null,
          lastToolName: null,
          lastStepIndex: -1,
        };
        this.watched.set(item.conversationId, state);
      }
      const state = this.watched.get(item.conversationId)!;
      this.readIncrement(state);
    }
  }

  readIncrement(state: WatchedFileState): void {
    let stat: fs.Stats;
    try {
      stat = fs.statSync(state.filePath);
    } catch {
      return;
    }

    if (stat.size < state.offset) {
      // File truncated/rotated: reset
      state.offset = 0;
      state.leftover = '';
    }
    if (stat.size === state.offset) return;

    const bytesToRead = stat.size - state.offset;
    const fd = fs.openSync(state.filePath, 'r');
    let chunk = '';
    try {
      const buf = Buffer.allocUnsafe(bytesToRead);
      const bytesRead = fs.readSync(fd, buf, 0, bytesToRead, state.offset);
      state.offset += bytesRead;
      chunk = buf.subarray(0, bytesRead).toString('utf8');
    } finally {
      fs.closeSync(fd);
    }

    const combined = state.leftover + chunk;
    const lines = combined.split(/\r?\n/);
    // Keep partial trailing line for next read
    state.leftover = lines.pop() ?? '';

    const isRecentlyModified = Date.now() - stat.mtimeMs <= this.staleWindowMs;

    for (const rawLine of lines) {
      const trimmed = rawLine.trim();
      if (!trimmed) continue;
      let parsed: RawTranscriptLine;
      try {
        // Strip thinking right away at JSON parse boundary
        parsed = JSON.parse(trimmed, (key, value) => (key === 'thinking' ? undefined : value)) as RawTranscriptLine;
      } catch {
        continue;
      }
      this.handleRecord(state, parsed, isRecentlyModified);
    }
  }

  private handleRecord(state: WatchedFileState, rec: RawTranscriptLine, isRecentlyModified: boolean): void {
    const stepIdx = typeof rec.step_index === 'number' ? rec.step_index : state.lastStepIndex + 1;
    state.lastStepIndex = stepIdx;
    const ts = rec.created_at || new Date().toISOString();
    const isRunning = rec.status === 'RUNNING' || (isRecentlyModified && rec.status !== 'CANCELED');

    if (rec.type === 'USER_INPUT') {
      const rawContent = rec.content ?? '';
      const cleanSummary = this.extractUserTaskSummary(rawContent);
      const workspacePath = this.extractWorkspacePathHint(rawContent);

      this.emitEvent({
        id: `${state.conversationId}-user-${stepIdx}`,
        dedupeKey: `tx:${state.conversationId}:${stepIdx}:user`,
        type: stepIdx === 0 ? 'session.created' : 'task.assigned',
        timestamp: ts,
        source: 'transcript',
        isDemo: false,
        conversationId: state.conversationId,
        parentConversationId: state.knownParentId,
        roleHint: state.knownRoleHint,
        typeNameHint: state.knownTypeNameHint,
        workspacePath,
        taskSummary: cleanSummary,
        isRunning,
        stepIndex: stepIdx,
      });
      return;
    }

    if (rec.type === 'PLANNER_RESPONSE') {
      // Emit token usage if present
      if (
        typeof rec.input_tokens === 'number' ||
        typeof rec.output_tokens === 'number' ||
        typeof rec.cache_read_tokens === 'number'
      ) {
        this.emitEvent({
          id: `${state.conversationId}-usage-${stepIdx}`,
          dedupeKey: `tx:${state.conversationId}:${stepIdx}:usage`,
          type: 'usage.updated',
          timestamp: ts,
          source: 'transcript',
          isDemo: false,
          conversationId: state.conversationId,
          modelRaw: rec.model ?? null,
          tokenUsage: {
            available: true,
            inputTokens: rec.input_tokens ?? null,
            cacheReadTokens: rec.cache_read_tokens ?? null,
            outputTokens: rec.output_tokens ?? null,
          },
          isRunning,
          stepIndex: stepIdx,
        });
      }

      const toolCalls = Array.isArray(rec.tool_calls) ? rec.tool_calls : [];
      if (toolCalls.length === 0 && rec.status === 'DONE') {
        // Final text response without further tool calls
        this.emitEvent({
          id: `${state.conversationId}-done-${stepIdx}`,
          dedupeKey: `tx:${state.conversationId}:${stepIdx}:done`,
          type: 'task.completed',
          timestamp: ts,
          source: 'transcript',
          isDemo: false,
          conversationId: state.conversationId,
          modelRaw: rec.model ?? null,
          deliverableSummary: redactText(rec.content ?? '已完成当前轮次响应', 220),
          isRunning: false,
          stepIndex: stepIdx,
        });
        return;
      }

      for (let i = 0; i < toolCalls.length; i++) {
        const tc = toolCalls[i];
        const toolName = tc.name ?? 'unknown_tool';
        state.lastToolName = toolName;
        const args = tc.args ?? {};
        const argsSummary = this.summarizeToolArgs(toolName, args);
        const modifiedFiles = this.extractModifiedFiles(toolName, args);
        const stepProgress = this.extractStepProgress(toolName, args);

        if (toolName === 'invoke_subagent') {
          state.pendingSpawns.push({
            roleHint: unwrapArgValue(args.Role),
            typeNameHint: unwrapArgValue(args.TypeName),
            modelHint: unwrapArgValue(args.Model),
            promptSummary: unwrapArgValue(args.Prompt),
          });
        }

        this.emitEvent({
          id: `${state.conversationId}-tc-${stepIdx}-${i}`,
          dedupeKey: `tx:${state.conversationId}:${stepIdx}:tc:${i}:${toolName}`,
          type: 'tool.started',
          timestamp: ts,
          source: 'transcript',
          isDemo: false,
          conversationId: state.conversationId,
          modelRaw: rec.model ?? null,
          toolName,
          toolCallId: `${state.conversationId}-${stepIdx}-${i}`,
          toolArgsSummary: argsSummary,
          modifiedFiles,
          stepProgress,
          isRunning,
          stepIndex: stepIdx,
        });

        if (modifiedFiles.length > 0) {
          this.emitEvent({
            id: `${state.conversationId}-file-${stepIdx}-${i}`,
            dedupeKey: `tx:${state.conversationId}:${stepIdx}:file:${i}`,
            type: 'file.modified',
            timestamp: ts,
            source: 'transcript',
            isDemo: false,
            conversationId: state.conversationId,
            modifiedFiles,
            isRunning,
            stepIndex: stepIdx,
          });
        }
      }
      return;
    }

    if (rec.type === 'GENERIC') {
      const content = rec.content ?? '';
      // Detect subagent spawn confirmation and link parent -> child
      if (content.includes('Created the following subagent:')) {
        const match = content.match(/"conversationId"\s*:\s*"([a-f0-9-]+)"/i);
        if (match) {
          const childId = match[1];
          const spawnMeta = state.pendingSpawns.shift() ?? {};
          const childFile = path.join(this.brainDir, childId, '.system_generated', 'logs', 'transcript.jsonl');
          const existingChild = this.watched.get(childId);
          if (existingChild) {
            existingChild.knownParentId = state.conversationId;
            existingChild.knownRoleHint = spawnMeta.roleHint ?? existingChild.knownRoleHint;
            existingChild.knownTypeNameHint = spawnMeta.typeNameHint ?? existingChild.knownTypeNameHint;
          } else {
            this.watched.set(childId, {
              conversationId: childId,
              filePath: childFile,
              offset: 0,
              leftover: '',
              pendingSpawns: [],
              knownParentId: state.conversationId,
              knownRoleHint: spawnMeta.roleHint ?? null,
              knownTypeNameHint: spawnMeta.typeNameHint ?? null,
              lastToolName: null,
              lastStepIndex: -1,
            });
          }

          this.emitEvent({
            id: `${state.conversationId}-spawn-${childId}`,
            dedupeKey: `tx:spawn:${state.conversationId}:${childId}`,
            type: 'agent.spawned',
            timestamp: ts,
            source: 'transcript',
            isDemo: false,
            conversationId: childId,
            rootConversationId: state.conversationId,
            parentConversationId: state.conversationId,
            roleHint: spawnMeta.roleHint ?? null,
            typeNameHint: spawnMeta.typeNameHint ?? null,
            modelRaw: spawnMeta.modelHint ?? null,
            taskSummary: spawnMeta.promptSummary ?? null,
            isRunning,
            stepIndex: stepIdx,
          });

          this.emitEvent({
            id: `${state.conversationId}-wait-${stepIdx}`,
            dedupeKey: `tx:${state.conversationId}:${stepIdx}:wait`,
            type: 'agent.waiting',
            timestamp: ts,
            source: 'transcript',
            isDemo: false,
            conversationId: state.conversationId,
            waitingReason: `等待子智能体 (${spawnMeta.roleHint || childId.slice(0, 6)}) 返回结果`,
            isRunning,
            stepIndex: stepIdx,
          });
        }
      }

      if (rec.status === 'CANCELED') {
        this.emitEvent({
          id: `${state.conversationId}-cancel-${stepIdx}`,
          dedupeKey: `tx:${state.conversationId}:${stepIdx}:cancel`,
          type: 'agent.cancelled',
          timestamp: ts,
          source: 'transcript',
          isDemo: false,
          conversationId: state.conversationId,
          isRunning: false,
          stepIndex: stepIdx,
        });
      } else if (rec.status === 'ERROR' || rec.error || (typeof rec.exit_code === 'number' && rec.exit_code !== 0)) {
        const errText = rec.error || (typeof rec.exit_code === 'number' ? `命令退出码 ${rec.exit_code}` : '工具执行出错');
        this.emitEvent({
          id: `${state.conversationId}-err-${stepIdx}`,
          dedupeKey: `tx:${state.conversationId}:${stepIdx}:err`,
          type: 'tool.completed',
          timestamp: ts,
          source: 'transcript',
          isDemo: false,
          conversationId: state.conversationId,
          toolName: state.lastToolName,
          toolError: redactText(errText, 240),
          isRunning,
          stepIndex: stepIdx,
        });
      } else if (rec.status === 'DONE') {
        this.emitEvent({
          id: `${state.conversationId}-ok-${stepIdx}`,
          dedupeKey: `tx:${state.conversationId}:${stepIdx}:ok`,
          type: 'tool.completed',
          timestamp: ts,
          source: 'transcript',
          isDemo: false,
          conversationId: state.conversationId,
          toolName: state.lastToolName,
          isRunning,
          stepIndex: stepIdx,
        });
      }
    }
  }

  private extractUserTaskSummary(content: string): string {
    const reqMatch = content.match(/<USER_REQUEST>\s*([\s\S]*?)\s*<\/USER_REQUEST>/i);
    const raw = reqMatch ? reqMatch[1] : content;
    const firstLine = raw
      .split(/\r?\n/)
      .map((l) => l.trim())
      .find((l) => l.length > 0 && !l.startsWith('#'));
    return redactText(firstLine || raw.trim() || '用户任务', 140);
  }

  private extractWorkspacePathHint(content: string): string | null {
    const match = content.match(/(?:Active Workspaces|Command Working Directory)[\s\S]{0,120}?([A-Za-z]:\\[^\r\n<>"']+|\/[^\r\n<>"']+)/i);
    return match ? match[1].trim() : null;
  }

  private summarizeToolArgs(toolName: string, args: Record<string, unknown>): string {
    const pick = (...keys: string[]) => {
      for (const k of keys) {
        if (args[k] !== undefined) return unwrapArgValue(args[k]);
      }
      return '';
    };
    const val =
      pick('CommandLine', 'Path', 'focus', 'query', 'Role', 'toolSummary', 'Prompt', 'question') ||
      Object.values(args)
        .slice(0, 2)
        .map((v) => unwrapArgValue(v))
        .filter(Boolean)
        .join(' | ');
    return redactText(val || toolName, 140);
  }

  private extractModifiedFiles(toolName: string, args: Record<string, unknown>): string[] {
    const lower = toolName.toLowerCase();
    if (lower === 'write_file' || lower === 'edit_file') {
      const p = unwrapArgValue(args.Path);
      return p ? [p] : [];
    }
    if (lower.includes('apply_edits')) {
      const editsRaw = unwrapArgValue(args.edits);
      const matches = [...editsRaw.matchAll(/"path"\s*:\s*"([^"]+)"/g)].map((m) => m[1]);
      return matches.slice(0, 10);
    }
    return [];
  }

  private extractStepProgress(toolName: string, args: Record<string, unknown>): StepChecklistProgress | null {
    if (toolName !== 'update_steps' || !args.steps) return null;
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

  private emitEvent(event: StudioEvent): void {
    this.bus.publish(event);
  }
}
