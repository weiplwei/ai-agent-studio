import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { DEFAULT_MODEL_ROUTING_POLICY, type StudioCapabilities, type StudioSettings } from '@studio/shared';
import { JsonStore } from '../packages/server/src/storage/json-store.js';
import { StudioEventBus } from '../packages/server/src/core/event-bus.js';
import { StudioEngine } from '../packages/server/src/core/studio-engine.js';
import { normalizeHookPayload } from '../packages/server/src/adapters/hook-adapter.js';

const tempDirs: string[] = [];
afterEach(() => {
  for (const d of tempDirs.splice(0)) {
    fs.rmSync(d, { recursive: true, force: true });
  }
});

const DEFAULT_SETTINGS: StudioSettings = {
  maxConcurrency: 4,
  maxVisibleAgents: 18,
  avatarStyle: 'crosspet',
  officeTheme: 'warm_oak',
  dayNightMode: 'auto',
  weather: 'clear',
  lowPerformanceMode: false,
  reducedMotion: false,
  muted: true,
  showDecorProps: true,
  showPet: true,
};

const DUMMY_CAPS: StudioCapabilities = {
  transcriptWatcher: { available: true, reason: 'ok' },
  hookIngest: { available: true, reason: 'ok' },
  conversationApi: { available: false, reason: 'standalone' },
  taskDispatch: { available: false, reason: 'standalone' },
  taskCancel: { available: false, reason: 'unsupported' },
  approvalAction: { available: false, reason: 'never bypass' },
  gitInspection: { available: true, reason: 'ok' },
  mcpApp: { available: true, reason: 'ok' },
};

describe('StudioEngine & HookAdapter', () => {
  it('deduplicates hook events, tracks approval alerts, persists live data across restarts, and isolates Demo mode', () => {
    const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'studio-data-'));
    tempDirs.push(dataDir);

    const store = new JsonStore(dataDir);
    const bus = new StudioEventBus();
    const engine = new StudioEngine({
      store,
      defaultSettings: DEFAULT_SETTINGS,
      defaultRouting: DEFAULT_MODEL_ROUTING_POLICY,
      capabilities: DUMMY_CAPS,
    });
    bus.on('studio_event', (e) => engine.applyEvent(e));

    // Create a real project and task
    const proj = engine.createProject({ name: '真实项目 A', workspacePath: dataDir, description: 'test' });
    const t1 = engine.createTask({ projectId: proj.id, title: '第一步', prompt: 'design' });
    const t2 = engine.createTask({ projectId: proj.id, title: '第二步', prompt: 'build', dependencies: [t1.id] });
    expect(t2.status).toBe('blocked');
    engine.updateTask(t1.id, { status: 'completed' });
    expect(engine.getSnapshot('live').tasks.find((t) => t.id === t2.id)?.status).toBe('queued');

    // Ingest hook events + duplicate check
    const startEv = normalizeHookPayload({
      conversationId: 'conv-real-1',
      hookEventName: 'SessionStart',
      workspacePaths: [dataDir],
      modelName: 'gemini-4-neon-high',
      lastUserInput: 'Fix auth bug',
    });
    expect(startEv).not.toBeNull();
    expect(bus.publish(startEv!)).toBe(true);
    expect(bus.publish(startEv!)).toBe(false); // duplicate dropped

    const askEv = normalizeHookPayload({
      conversationId: 'conv-real-1',
      hookEventName: 'PreToolUse',
      stepIdx: 3,
      toolCall: { id: 'tc-ask', name: 'ask_question', args: { question: '是否允许写入配置文件？' } },
    });
    bus.publish(askEv!);

    let liveSnap = engine.getSnapshot('live');
    expect(liveSnap.approvals.filter((a) => !a.resolved)).toHaveLength(1);
    expect(liveSnap.agents[0].workState).toBe('awaiting_approval');

    // Switch to Demo mode and fire demo event — must NOT pollute live state or disk
    engine.setMode('demo');
    engine.applyEvent({
      id: 'demo-1',
      dedupeKey: 'demo-1',
      type: 'task.completed',
      timestamp: new Date().toISOString(),
      source: 'demo',
      isDemo: true,
      conversationId: 'demo-agent-1',
      deliverableSummary: 'DEMO ONLY DELIVERABLE',
      isRunning: false,
    });

    const demoSnap = engine.getSnapshot('demo');
    expect(demoSnap.isDemo).toBe(true);
    expect(demoSnap.agents.some((a) => a.conversationId === 'demo-agent-1')).toBe(true);

    liveSnap = engine.getSnapshot('live');
    expect(liveSnap.isDemo).toBe(false);
    expect(liveSnap.agents.some((a) => a.conversationId === 'demo-agent-1')).toBe(false);

    // Restart engine from disk and confirm projects, tasks, and history survived while demo data did not
    const store2 = new JsonStore(dataDir);
    const engine2 = new StudioEngine({
      store: store2,
      defaultSettings: DEFAULT_SETTINGS,
      defaultRouting: DEFAULT_MODEL_ROUTING_POLICY,
      capabilities: DUMMY_CAPS,
    });
    const restored = engine2.getSnapshot('live');
    expect(restored.projects.some((p) => p.name === '真实项目 A')).toBe(true);
    expect(restored.tasks.some((t) => t.id === t2.id)).toBe(true);
    expect(restored.timeline.some((entry) => entry.summary.includes('DEMO'))).toBe(false);
    expect(restored.roster.find((r) => r.id === 'emp-gm')?.appearance.crosspetId).toBe('gemini');
    expect(restored.roster.find((r) => r.id === 'emp-arch')?.name).toBe('GPT');
    expect(restored.roster.find((r) => r.id === 'emp-dev-1')?.name).toBe('Claude');
    expect(restored.roster.find((r) => r.id === 'emp-dev-2')?.name).toBe('DeepSeek');
    expect(restored.roster.find((r) => r.id === 'emp-hunyuan')?.name).toBe('混元');
    expect(restored.roster.find((r) => r.id === 'emp-hunyuan')?.appearance.crosspetId).toBe('hunyuan');

    // Legacy roster.json missing capabilityBasis / with old names / missing newly added permanent staff should migrate cleanly
    const legacyRoster = structuredClone(restored.roster.filter((r) => r.id !== 'emp-hunyuan'));
    legacyRoster[0].name = '小岚 (Lan)';
    delete legacyRoster[0].capabilityBasis;
    delete legacyRoster[0].appearance.crosspetId;
    legacyRoster[1].name = '墨白 (Mobai)';
    delete legacyRoster[1].capabilityBasis;
    store.saveRoster(legacyRoster);
    const store3 = new JsonStore(dataDir);
    const loaded3 = store3.loadAll(DEFAULT_SETTINGS, DEFAULT_MODEL_ROUTING_POLICY);
    expect(loaded3.roster[0].name).toBe('Gemini');
    expect(loaded3.roster[0].appearance.crosspetId).toBe('gemini');
    expect(loaded3.roster[0].rankBadge).toBe('👑 最高上级');
    expect(loaded3.roster[0].reportsTo).toBe('老板 (你)');
    expect(loaded3.roster[1].name).toBe('GPT');
    expect(loaded3.roster[1].appearance.crosspetId).toBe('gpt');
    expect(loaded3.roster[1].reportsTo).toBe('Gemini (反重力总指挥)');
    expect(loaded3.roster.find((r) => r.id === 'emp-hunyuan')?.name).toBe('混元');
    expect(loaded3.roster.find((r) => r.id === 'emp-hunyuan')?.appearance.crosspetId).toBe('hunyuan');
  });

  it('compacts oversized history.jsonl above 2 MB while preserving the latest entries', () => {
    const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'studio-hist-'));
    tempDirs.push(dataDir);

    const historyFile = path.join(dataDir, 'history.jsonl');
    const pad = 'x'.repeat(2500);
    const lines: string[] = [];
    for (let i = 1; i <= 1100; i += 1) {
      lines.push(
        JSON.stringify({
          id: `tl-${i}`,
          timestamp: new Date().toISOString(),
          type: 'tool.started',
          projectId: 'proj-default',
          agentName: 'Gemini',
          department: 'hq',
          summary: `entry-${i}-${pad}`,
          severity: 'info',
          isDemo: false,
        }),
      );
    }
    fs.writeFileSync(historyFile, `${lines.join('\n')}\n`, 'utf8');
    expect(fs.statSync(historyFile).size).toBeGreaterThan(2 * 1024 * 1024);

    const store = new JsonStore(dataDir);
    store.loadAll(DEFAULT_SETTINGS, DEFAULT_MODEL_ROUTING_POLICY);

    const compactedLines = fs.readFileSync(historyFile, 'utf8').trim().split('\n');
    expect(compactedLines.length).toBe(800);
    expect(JSON.parse(compactedLines[compactedLines.length - 1]).id).toBe('tl-1100');
  });

  it('re-binds the permanent roster employee across multi-turn idle/resume cycles without creating overflow clones', () => {
    const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'studio-rebind-'));
    tempDirs.push(dataDir);

    const store = new JsonStore(dataDir);
    const engine = new StudioEngine({
      store,
      defaultSettings: DEFAULT_SETTINGS,
      defaultRouting: DEFAULT_MODEL_ROUTING_POLICY,
      capabilities: DUMMY_CAPS,
    });

    const convId = 'conv-multiturn-gm';
    engine.applyEvent({
      id: 'ev-start',
      dedupeKey: 'ev-start',
      type: 'session.created',
      timestamp: new Date().toISOString(),
      source: 'transcript',
      isDemo: false,
      conversationId: convId,
      modelRaw: 'gemini-4-neon-high',
      isRunning: true,
    });

    let snap = engine.getSnapshot('live');
    expect(snap.roster.find((r) => r.id === 'emp-gm')?.boundAgentId).toBe(convId);

    // Finish turn -> employee unbinds and goes to rest
    engine.syncAgentLiveness(convId, { isRunning: false });
    snap = engine.getSnapshot('live');
    expect(snap.roster.find((r) => r.id === 'emp-gm')?.boundAgentId).toBeNull();

    // New user turn arrives -> syncAgentLiveness(true) must re-bind emp-gm immediately
    engine.syncAgentLiveness(convId, { isRunning: true });
    snap = engine.getSnapshot('live');
    expect(snap.roster.find((r) => r.id === 'emp-gm')?.boundAgentId).toBe(convId);
    expect(snap.agents.filter((a) => a.isLive && !a.rosterEmployeeId)).toHaveLength(0);

    // Stale sweep unbinds, then follow-up tool.started must re-bind emp-gm too
    engine.sweepStaleAgents(-1);
    snap = engine.getSnapshot('live');
    expect(snap.roster.find((r) => r.id === 'emp-gm')?.boundAgentId).toBeNull();

    engine.applyEvent({
      id: 'ev-tool-next',
      dedupeKey: 'ev-tool-next',
      type: 'tool.started',
      timestamp: new Date().toISOString(),
      source: 'hook',
      isDemo: false,
      conversationId: convId,
      toolName: 'edit_file',
      isRunning: true,
    });
    snap = engine.getSnapshot('live');
    expect(snap.roster.find((r) => r.id === 'emp-gm')?.boundAgentId).toBe(convId);
    expect(snap.agents.filter((a) => a.isLive && !a.rosterEmployeeId)).toHaveLength(0);
  });

  it('unbinds historical completed transcripts on boot and releases recently completed staff after staleWindowMs', () => {
    const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'studio-hist-complete-'));
    tempDirs.push(dataDir);

    const store = new JsonStore(dataDir);
    const engine = new StudioEngine({
      store,
      defaultSettings: DEFAULT_SETTINGS,
      defaultRouting: DEFAULT_MODEL_ROUTING_POLICY,
      capabilities: DUMMY_CAPS,
    });

    const oldTs = new Date(Date.now() - 120_000).toISOString();
    engine.applyEvent({
      id: 'ev-old-start',
      dedupeKey: 'ev-old-start',
      type: 'session.created',
      timestamp: oldTs,
      source: 'transcript',
      isDemo: false,
      conversationId: 'conv-old',
      isRunning: false,
    });
    engine.applyEvent({
      id: 'ev-old-done',
      dedupeKey: 'ev-old-done',
      type: 'task.completed',
      timestamp: oldTs,
      source: 'transcript',
      isDemo: false,
      conversationId: 'conv-old',
      isRunning: false,
    });
    expect(engine.getSnapshot('live').roster.every((r) => r.boundAgentId === null)).toBe(true);

    const liveId = 'conv-live-done';
    engine.applyEvent({
      id: 'ev-live-start',
      dedupeKey: 'ev-live-start',
      type: 'session.created',
      timestamp: new Date().toISOString(),
      source: 'hook',
      isDemo: false,
      conversationId: liveId,
      isRunning: true,
    });
    engine.applyEvent({
      id: 'ev-live-done',
      dedupeKey: 'ev-live-done',
      type: 'task.completed',
      timestamp: new Date().toISOString(),
      source: 'hook',
      isDemo: false,
      conversationId: liveId,
      isRunning: false,
    });
    // Freshly completed keeps celebratory seat briefly
    expect(engine.getSnapshot('live').roster.find((r) => r.id === 'emp-gm')?.boundAgentId).toBe(liveId);
    // Once staleWindowMs elapses, sweep releases the seat back to the lounge
    engine.sweepStaleAgents(-1);
    expect(engine.getSnapshot('live').roster.find((r) => r.id === 'emp-gm')?.boundAgentId).toBeNull();
  });

  it('does not inflate XP, completed count, celebration, or history.jsonl on historical replay, and keeps liveness/attention accurate', () => {
    const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'studio-replay-'));
    tempDirs.push(dataDir);

    const store = new JsonStore(dataDir);
    const engine = new StudioEngine({
      store,
      defaultSettings: DEFAULT_SETTINGS,
      defaultRouting: DEFAULT_MODEL_ROUTING_POLICY,
      capabilities: DUMMY_CAPS,
    });

    const oldTs = new Date(Date.now() - 300_000).toISOString();
    engine.applyEvent({
      id: 'hist-tool-1',
      dedupeKey: 'hist-tool-1',
      type: 'tool.started',
      timestamp: oldTs,
      source: 'transcript',
      isDemo: false,
      conversationId: 'conv-replay-1',
      toolName: 'edit_file',
      isRunning: false,
      isHistoricalReplay: true,
    });
    engine.applyEvent({
      id: 'hist-done-1',
      dedupeKey: 'hist-done-1',
      type: 'task.completed',
      timestamp: oldTs,
      source: 'transcript',
      isDemo: false,
      conversationId: 'conv-replay-1',
      isRunning: false,
      isHistoricalReplay: true,
    });

    let snap = engine.getSnapshot('live');
    expect(snap.celebrationTrigger).toBe(0);
    expect(snap.roster.every((r) => r.xp === 0 && r.completedTasksCount === 0 && r.boundAgentId === null)).toBe(true);
    expect(fs.existsSync(path.join(dataDir, 'history.jsonl'))).toBe(false);

    // syncAgentLiveness(true) must refresh updatedAt so long-running tasks don't flicker stale
    const activeId = 'conv-active-long';
    engine.applyEvent({
      id: 'act-start',
      dedupeKey: 'act-start',
      type: 'session.created',
      timestamp: new Date(Date.now() - 60_000).toISOString(),
      source: 'hook',
      isDemo: false,
      conversationId: activeId,
      isRunning: true,
    });
    engine.syncAgentLiveness(activeId, { isRunning: true });
    engine.sweepStaleAgents(20_000);
    expect(engine.getSnapshot('live').agents.find((a) => a.id === activeId)?.isLive).toBe(true);

    // approval.requested sets both alert & awaiting_approval — must count as 1, not 2
    engine.applyEvent({
      id: 'act-ask',
      dedupeKey: 'act-ask',
      type: 'approval.requested',
      timestamp: new Date().toISOString(),
      source: 'hook',
      isDemo: false,
      conversationId: activeId,
      waitingReason: 'Need permission',
      isRunning: true,
    });
    expect(engine.getSnapshot('live').metrics.attentionRequiredCount).toBe(1);

    // agent.cancelled must clear agent.rosterEmployeeId as well as emp.boundAgentId
    engine.applyEvent({
      id: 'act-cancel',
      dedupeKey: 'act-cancel',
      type: 'agent.cancelled',
      timestamp: new Date().toISOString(),
      source: 'hook',
      isDemo: false,
      conversationId: activeId,
      isRunning: false,
    });
    snap = engine.getSnapshot('live');
    expect(snap.agents.find((a) => a.id === activeId)?.rosterEmployeeId).toBeNull();
    expect(snap.roster.every((r) => r.boundAgentId === null)).toBe(true);

    // Partial/empty model routing update must deep-merge safely without crashing createTask
    engine.updateModelRouting({});
    const task = engine.createTask({ title: 'Safe routing', prompt: 'hello' });
    expect(task.recommendedModelAlias).toBeTruthy();
  });

  it('syncs dispatched task lifecycle, escalates on retry, unblocks deps, accumulates tokens, guards PostInvocation, and detects passive file conflicts', () => {
    const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'studio-lifecycle-'));
    tempDirs.push(dataDir);

    const store = new JsonStore(dataDir);
    const engine = new StudioEngine({
      store,
      defaultSettings: DEFAULT_SETTINGS,
      defaultRouting: DEFAULT_MODEL_ROUTING_POLICY,
      capabilities: DUMMY_CAPS,
    });

    const parent = engine.createTask({
      title: 'Docs task',
      prompt: 'write docs',
      complexity: 'simple',
      assignedDepartment: 'docs',
    });
    const child = engine.createTask({
      title: 'Follow-up task',
      prompt: 'review docs',
      dependencies: [parent.id],
    });
    expect(parent.recommendedTier).toBe('fast');
    expect(child.status).toBe('blocked');

    const convId = 'conv-task-sync';
    engine.updateTask(parent.id, { status: 'running', conversationId: convId });

    const now = new Date().toISOString();
    // 1. approval.requested -> awaiting_approval, PostInvocation must not clobber it
    engine.applyEvent({
      id: 'ts-ask',
      dedupeKey: 'ts-ask',
      type: 'approval.requested',
      timestamp: now,
      source: 'hook',
      isDemo: false,
      conversationId: convId,
      waitingReason: 'Confirm write?',
      isRunning: true,
    });
    engine.applyEvent({
      id: 'ts-postinv',
      dedupeKey: 'ts-postinv',
      type: 'state.unknown',
      timestamp: now,
      source: 'hook',
      isDemo: false,
      conversationId: convId,
      isRunning: true,
    });
    let snap = engine.getSnapshot('live');
    expect(snap.tasks.find((t) => t.id === parent.id)?.status).toBe('awaiting_approval');
    expect(snap.agents.find((a) => a.id === convId)?.workState).toBe('awaiting_approval');

    // 2. approval.resolved -> running
    engine.applyEvent({
      id: 'ts-res',
      dedupeKey: 'ts-res',
      type: 'approval.resolved',
      timestamp: now,
      source: 'hook',
      isDemo: false,
      conversationId: convId,
      isRunning: true,
    });
    expect(engine.getSnapshot('live').tasks.find((t) => t.id === parent.id)?.status).toBe('running');

    // 3. task.failed twice -> retryCount increments & escalates from fast to balanced
    engine.applyEvent({
      id: 'ts-fail-1',
      dedupeKey: 'ts-fail-1',
      type: 'task.failed',
      timestamp: now,
      source: 'hook',
      isDemo: false,
      conversationId: convId,
      toolError: 'First failure',
      isRunning: false,
    });
    expect(engine.getSnapshot('live').tasks.find((t) => t.id === parent.id)?.retryCount).toBe(1);
    engine.updateTask(parent.id, { status: 'running' });
    engine.applyEvent({
      id: 'ts-fail-2',
      dedupeKey: 'ts-fail-2',
      type: 'task.failed',
      timestamp: now,
      source: 'hook',
      isDemo: false,
      conversationId: convId,
      toolError: 'Second failure',
      isRunning: false,
    });
    const failedParent = engine.getSnapshot('live').tasks.find((t) => t.id === parent.id)!;
    expect(failedParent.status).toBe('failed');
    expect(failedParent.retryCount).toBe(2);
    expect(failedParent.escalated).toBe(true);
    expect(failedParent.recommendedTier).toBe('balanced');
    expect(failedParent.errorSummary).toBe('Second failure');

    // PostInvocation must not clobber error state
    engine.applyEvent({
      id: 'ts-postinv-err',
      dedupeKey: 'ts-postinv-err',
      type: 'state.unknown',
      timestamp: now,
      source: 'hook',
      isDemo: false,
      conversationId: convId,
      isRunning: true,
    });
    expect(engine.getSnapshot('live').agents.find((a) => a.id === convId)?.workState).toBe('error');

    // 4. Retry & complete -> unblocks dependent child task
    engine.updateTask(parent.id, { status: 'running' });
    engine.applyEvent({
      id: 'ts-done',
      dedupeKey: 'ts-done',
      type: 'task.completed',
      timestamp: now,
      source: 'hook',
      isDemo: false,
      conversationId: convId,
      deliverableSummary: 'Docs finished',
      isRunning: false,
    });
    snap = engine.getSnapshot('live');
    expect(snap.tasks.find((t) => t.id === parent.id)?.status).toBe('completed');
    expect(snap.tasks.find((t) => t.id === parent.id)?.resultSummary).toBe('Docs finished');
    expect(snap.tasks.find((t) => t.id === child.id)?.status).toBe('queued');

    // 5. Cumulative tokens deduped per stepIndex + latestContextTokens
    engine.applyEvent({
      id: 'tok-1',
      dedupeKey: 'tok-1',
      type: 'usage.updated',
      timestamp: now,
      source: 'transcript',
      isDemo: false,
      conversationId: convId,
      stepIndex: 1,
      tokenUsage: { available: true, inputTokens: 1000, cacheReadTokens: 200, outputTokens: 150 },
      isRunning: true,
    });
    engine.applyEvent({
      id: 'tok-1-dup',
      dedupeKey: 'tok-1-dup',
      type: 'usage.updated',
      timestamp: now,
      source: 'transcript',
      isDemo: false,
      conversationId: convId,
      stepIndex: 1,
      tokenUsage: { available: true, inputTokens: 1000, cacheReadTokens: 200, outputTokens: 150 },
      isRunning: true,
    });
    engine.applyEvent({
      id: 'tok-2',
      dedupeKey: 'tok-2',
      type: 'usage.updated',
      timestamp: now,
      source: 'transcript',
      isDemo: false,
      conversationId: convId,
      stepIndex: 2,
      tokenUsage: { available: true, inputTokens: 500, cacheReadTokens: 1100, outputTokens: 250 },
      isRunning: true,
    });
    const tokAgent = engine.getSnapshot('live').agents.find((a) => a.id === convId)!;
    expect(tokAgent.tokenUsage.inputTokens).toBe(1500);
    expect(tokAgent.tokenUsage.cacheReadTokens).toBe(1300);
    expect(tokAgent.tokenUsage.outputTokens).toBe(400);
    expect(tokAgent.tokenUsage.totalTokens).toBe(1900);
    expect(tokAgent.tokenUsage.latestContextTokens).toBe(1600);

    // 6. Subagent inherits parent projectId + customized employee preserves department
    const projB = engine.createProject({ name: 'Project B', workspacePath: dataDir, description: 'B' });
    engine.customizeRosterEmployee('emp-gm', { department: 'architecture' });
    engine.applyEvent({
      id: 'p-start',
      dedupeKey: 'p-start',
      type: 'session.created',
      timestamp: now,
      source: 'hook',
      isDemo: false,
      conversationId: 'parent-b',
      projectId: projB.id,
      isRunning: true,
    });
    engine.applyEvent({
      id: 'p-resume',
      dedupeKey: 'p-resume',
      type: 'agent.started',
      timestamp: now,
      source: 'hook',
      isDemo: false,
      conversationId: 'parent-b',
      isRunning: true,
    });
    engine.applyEvent({
      id: 'c-spawn',
      dedupeKey: 'c-spawn',
      type: 'agent.spawned',
      timestamp: now,
      source: 'transcript',
      isDemo: false,
      conversationId: 'child-b',
      parentConversationId: 'parent-b',
      isRunning: true,
    });
    snap = engine.getSnapshot('live');
    expect(snap.agents.find((a) => a.id === 'parent-b')?.department).toBe('architecture');
    expect(snap.agents.find((a) => a.id === 'child-b')?.projectId).toBe(projB.id);

    // 7. Passive-mode file conflict detection normalizes slashes/case & emits warning timeline entry
    engine.applyEvent({
      id: 'f-parent',
      dedupeKey: 'f-parent',
      type: 'file.modified',
      timestamp: now,
      source: 'transcript',
      isDemo: false,
      conversationId: 'parent-b',
      modifiedFiles: ['D:\\Repo\\Src\\Shared.ts'],
      isRunning: true,
    });
    engine.applyEvent({
      id: 'f-child',
      dedupeKey: 'f-child',
      type: 'file.modified',
      timestamp: now,
      source: 'transcript',
      isDemo: false,
      conversationId: 'child-b',
      modifiedFiles: ['d:/repo/src/shared.ts'],
      isRunning: true,
    });
    expect(
      engine
        .getSnapshot('live')
        .timeline.filter((e) => e.severity === 'warning' && e.summary.toLowerCase().includes('shared.ts')),
    ).toHaveLength(1);
  });

  it('persists fun-stats monotonically to disk, merges legacy stats, and isolates Demo mode', () => {
    const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'studio-fun-stats-'));
    tempDirs.push(dataDir);

    const store = new JsonStore(dataDir);
    const engine = new StudioEngine({
      store,
      defaultSettings: DEFAULT_SETTINGS,
      defaultRouting: DEFAULT_MODEL_ROUTING_POLICY,
      capabilities: DUMMY_CAPS,
    });

    engine.updateFunStats({ earnSouvenir: 'pet', recordLounge: 'bonk' }, 'live');
    engine.updateFunStats(
      {
        merge: {
          souvenirs: ['nap', 'party'],
          lounge: { caughtCount: 3, bonkCount: 0, whipCount: 2, coaxCount: 1, rallyCount: 4 },
        },
      },
      'live',
    );
    // Demo updates must NOT touch live fun-stats.json
    engine.updateFunStats({ earnSouvenir: 'cheer', recordLounge: 'whip' }, 'demo');

    const store2 = new JsonStore(dataDir);
    const engine2 = new StudioEngine({
      store: store2,
      defaultSettings: DEFAULT_SETTINGS,
      defaultRouting: DEFAULT_MODEL_ROUTING_POLICY,
      capabilities: DUMMY_CAPS,
    });
    const restored = engine2.getSnapshot('live').funStats!;
    expect(restored.souvenirs).toEqual(['pet', 'party', 'nap']);
    expect(restored.lounge).toEqual({
      caughtCount: 3,
      bonkCount: 1,
      whipCount: 2,
      coaxCount: 1,
      rallyCount: 4,
    });
    expect(engine.getSnapshot('demo').funStats?.souvenirs).toEqual(['cheer']);
    expect(engine.getSnapshot('demo').funStats?.lounge.whipCount).toBe(1);
  });

  it('prevents historical or swept non-live sessions from showing contradictory waiting/active workState and persists festivalMode', () => {
    const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'studio-state-consistency-'));
    tempDirs.push(dataDir);

    const store = new JsonStore(dataDir);
    const engine = new StudioEngine({
      store,
      defaultSettings: DEFAULT_SETTINGS,
      defaultRouting: DEFAULT_MODEL_ROUTING_POLICY,
      capabilities: DUMMY_CAPS,
    });

    // Historical waiting event must not leave agent stuck in waiting state
    engine.applyEvent({
      id: 'ev-hist-wait',
      dedupeKey: 'ev-hist-wait',
      type: 'agent.waiting',
      timestamp: new Date(Date.now() - 120_000).toISOString(),
      source: 'transcript',
      isDemo: false,
      conversationId: 'conv-hist-wait',
      isRunning: false,
      isHistoricalReplay: true,
    });
    const histAgent = engine.getSnapshot('live').agents.find((a) => a.conversationId === 'conv-hist-wait');
    expect(histAgent?.isLive).toBe(false);
    expect(histAgent?.workState).toBe('idle');
    expect(histAgent?.waitingReason).toBeNull();

    // Historical tool.started (non-live coding) is normalized to idle on sweep
    engine.applyEvent({
      id: 'ev-hist-tool',
      dedupeKey: 'ev-hist-tool',
      type: 'tool.started',
      timestamp: new Date(Date.now() - 120_000).toISOString(),
      source: 'transcript',
      isDemo: false,
      conversationId: 'conv-hist-tool',
      toolName: 'edit_file',
      isRunning: false,
      isHistoricalReplay: true,
    });
    engine.sweepStaleAgents(20_000);
    const sweptAgent = engine.getSnapshot('live').agents.find((a) => a.conversationId === 'conv-hist-tool');
    expect(sweptAgent?.isLive).toBe(false);
    expect(sweptAgent?.workState).toBe('idle');

    // festivalMode setting persists cleanly
    engine.updateSettings({ festivalMode: 'newyear' });
    const reloaded = new StudioEngine({
      store: new JsonStore(dataDir),
      defaultSettings: DEFAULT_SETTINGS,
      defaultRouting: DEFAULT_MODEL_ROUTING_POLICY,
      capabilities: DUMMY_CAPS,
    });
    expect(reloaded.getSnapshot('live').settings.festivalMode).toBe('newyear');
  });
});
