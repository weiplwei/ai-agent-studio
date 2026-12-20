import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { StudioEvent } from '@studio/shared';
import { StudioEventBus } from '../packages/server/src/core/event-bus.js';
import { TranscriptAdapter } from '../packages/server/src/adapters/transcript-adapter.js';

const tempDirs: string[] = [];

function makeTempBrain(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'studio-brain-'));
  tempDirs.push(dir);
  return dir;
}

afterEach(() => {
  for (const d of tempDirs.splice(0)) {
    fs.rmSync(d, { recursive: true, force: true });
  }
});

describe('TranscriptAdapter', () => {
  it('incrementally parses transcript.jsonl, links subagents, tolerates partial lines, and strips thinking', () => {
    const brainDir = makeTempBrain();
    const convId = '11111111-1111-1111-1111-111111111111';
    const childId = '22222222-2222-2222-2222-222222222222';
    const logsDir = path.join(brainDir, convId, '.system_generated', 'logs');
    fs.mkdirSync(logsDir, { recursive: true });
    const txFile = path.join(logsDir, 'transcript.jsonl');

    const line0 = JSON.stringify({
      step_index: 0,
      source: 'USER_EXPLICIT',
      type: 'USER_INPUT',
      status: 'DONE',
      created_at: '2026-12-16T10:00:00Z',
      content: '<USER_REQUEST>\n构建测试项目\n</USER_REQUEST>\nActive Workspaces:\n- d:\\Demo\\App',
    });
    const line1 = JSON.stringify({
      step_index: 1,
      source: 'MODEL',
      type: 'PLANNER_RESPONSE',
      status: 'DONE',
      created_at: '2026-12-16T10:00:02Z',
      model: 'gemini-4-neon-high',
      input_tokens: 1200,
      cache_read_tokens: 300,
      output_tokens: 95,
      thinking: 'TOP_SECRET_INTERNAL_THINKING_DO_NOT_EXPOSE',
      tool_calls: [
        {
          name: 'invoke_subagent',
          args: {
            Role: '"Codebase Researcher"',
            TypeName: '"research"',
            Model: '"flash"',
            Prompt: '"Inspect repo with Bearer sk-secretkey1234567890123456"',
          },
        },
      ],
    });
    const line2 = JSON.stringify({
      step_index: 2,
      source: 'MODEL',
      type: 'GENERIC',
      status: 'DONE',
      created_at: '2026-12-16T10:00:04Z',
      content: `Created the following subagent:\n{\n  "conversationId": "${childId}"\n}`,
    });

    // Write lines + an incomplete partial line (no trailing newline)
    fs.writeFileSync(txFile, `${line0}\n${line1}\n${line2}\n{"step_index":3,"type":"GENER`, 'utf8');

    const bus = new StudioEventBus();
    const events: StudioEvent[] = [];
    bus.on('studio_event', (ev: StudioEvent) => events.push(ev));

    const adapter = new TranscriptAdapter({ brainDir, bus, pollIntervalMs: 10000 });
    adapter.scanRecentTranscripts();

    expect(events.some((e) => e.type === 'session.created' && e.taskSummary?.includes('构建测试项目'))).toBe(true);
    expect(events.some((e) => e.type === 'usage.updated' && e.tokenUsage?.inputTokens === 1200)).toBe(true);
    const spawnEv = events.find((e) => e.type === 'agent.spawned');
    expect(spawnEv).toBeDefined();
    expect(spawnEv?.conversationId).toBe(childId);
    expect(spawnEv?.parentConversationId).toBe(convId);
    expect(spawnEv?.roleHint).toBe('Codebase Researcher');

    // Ensure thinking & secrets never appear anywhere in emitted events
    const serialized = JSON.stringify(events);
    expect(serialized).not.toContain('TOP_SECRET_INTERNAL_THINKING_DO_NOT_EXPOSE');
    expect(serialized).not.toContain('sk-secretkey123456');

    // Finish the partial line with an error and verify incremental tailing catches it
    fs.appendFileSync(
      txFile,
      `IC","status":"ERROR","created_at":"2026-12-16T10:00:06Z","error":"Command failed"}\n`,
      'utf8',
    );
    adapter.scanRecentTranscripts();

    expect(events.some((e) => e.type === 'tool.completed' && e.toolError === 'Command failed')).toBe(true);
  });

  it('preserves split multi-byte UTF-8 Chinese text, strips all reasoning keys, extracts >500-char apply_edits paths, and flags historical replay', () => {
    const brainDir = makeTempBrain();
    const convId = '33333333-3333-3333-3333-333333333333';
    const logsDir = path.join(brainDir, convId, '.system_generated', 'logs');
    fs.mkdirSync(logsDir, { recursive: true });
    const txFile = path.join(logsDir, 'transcript.jsonl');

    const pad = 'x'.repeat(600);
    const rec = JSON.stringify({
      step_index: 0,
      source: 'MODEL',
      type: 'PLANNER_RESPONSE',
      status: 'DONE',
      created_at: '2026-01-01T00:00:00Z',
      reasoning: 'PRIVATE_REASONING_KEY',
      thought: 'PRIVATE_THOUGHT_KEY',
      chain_of_thought: 'PRIVATE_COT_KEY',
      tool_calls: [
        {
          name: 'mcp_ink-q--agy-fast_fast_apply_edits',
          args: {
            edits: [
              { path: 'src/first.ts', hunks: [{ target: pad, replacement: 'ok' }] },
              { path: 'src/second-after-500.ts', hunks: [{ target: 'a', replacement: 'b' }] },
            ],
            focus: '中文多字节测试完成',
          },
        },
      ],
    });
    const fullBuf = Buffer.from(`${rec}\n`, 'utf8');
    // Split right in the middle of a 3-byte Chinese UTF-8 character
    const zhIndex = fullBuf.indexOf(Buffer.from('中', 'utf8'));
    expect(zhIndex).toBeGreaterThan(0);
    fs.writeFileSync(txFile, fullBuf.subarray(0, zhIndex + 1));
    // Backdate mtime so initial scan is classified as historical replay
    const oldDate = new Date(Date.now() - 120_000);
    fs.utimesSync(txFile, oldDate, oldDate);

    const bus = new StudioEventBus();
    const events: StudioEvent[] = [];
    bus.on('studio_event', (ev: StudioEvent) => events.push(ev));

    const adapter = new TranscriptAdapter({ brainDir, bus, pollIntervalMs: 10000 });
    adapter.scanRecentTranscripts();
    fs.appendFileSync(txFile, fullBuf.subarray(zhIndex + 1));
    fs.utimesSync(txFile, oldDate, oldDate);
    adapter.scanRecentTranscripts();

    const serialized = JSON.stringify(events);
    expect(serialized).not.toContain('PRIVATE_REASONING_KEY');
    expect(serialized).not.toContain('PRIVATE_THOUGHT_KEY');
    expect(serialized).not.toContain('PRIVATE_COT_KEY');
    expect(serialized).toContain('中文多字节测试完成');
    expect(serialized).not.toContain('\uFFFD');

    const fileEv = events.find((e) => e.type === 'file.modified');
    expect(fileEv?.modifiedFiles).toEqual(['src/first.ts', 'src/second-after-500.ts']);
    expect(events.some((e) => e.isHistoricalReplay === true)).toBe(true);
  });
});
