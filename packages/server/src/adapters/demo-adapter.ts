import type { StudioEvent } from '@studio/shared';
import type { StudioEngine } from '../core/studio-engine.js';

export class DemoAdapter {
  private readonly engine: StudioEngine;
  private timer: NodeJS.Timeout | null = null;
  private step = 0;

  constructor(engine: StudioEngine) {
    this.engine = engine;
  }

  isRunning(): boolean {
    return this.timer !== null;
  }

  start(): void {
    this.stop();
    this.engine.resetDemo();
    this.step = 0;
    this.runStep();
    this.timer = setInterval(() => {
      this.runStep();
    }, 2600);
  }

  stop(): void {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }

  triggerScenario(kind: 'approval' | 'error' | 'celebration'): void {
    const ts = new Date().toISOString();
    const id = `${Date.now()}`;
    if (kind === 'approval') {
      this.emit({
        id: `demo-appr-${id}`,
        dedupeKey: `demo:appr:${id}`,
        type: 'approval.requested',
        timestamp: ts,
        source: 'demo',
        isDemo: true,
        conversationId: 'demo-gm',
        waitingReason: '【演示授权】是否允许为天气小组件添加桌面通知权限？',
        isRunning: true,
      });
    } else if (kind === 'error') {
      this.emit({
        id: `demo-err-${id}`,
        dedupeKey: `demo:err:${id}`,
        type: 'task.failed',
        timestamp: ts,
        source: 'demo',
        isDemo: true,
        conversationId: 'demo-qa',
        toolError: '【演示错误】WeatherCard.test.tsx 断言失败：夜间模式色值不匹配',
        isRunning: false,
      });
    } else {
      this.emit({
        id: `demo-done-${id}`,
        dedupeKey: `demo:done:${id}`,
        type: 'task.completed',
        timestamp: ts,
        source: 'demo',
        isDemo: true,
        conversationId: 'demo-gm',
        deliverableSummary: '【演示交付】Cozy Weather Mini-App 全部功能已通过测试与审查！',
        isRunning: false,
      });
    }
  }

  private emit(ev: StudioEvent): void {
    this.engine.applyEvent(ev);
  }

  private runStep(): void {
    const ts = new Date().toISOString();
    const tick = this.step % 12;
    this.step += 1;

    switch (tick) {
      case 0:
        this.emit({
          id: `demo-s0-${this.step}`,
          dedupeKey: `demo:s0:${this.step}`,
          type: 'session.created',
          timestamp: ts,
          source: 'demo',
          isDemo: true,
          conversationId: 'demo-gm',
          projectId: 'demo-proj-1',
          roleHint: '总经理 Gemini',
          modelRaw: 'gemini-4-neon-high',
          taskSummary: '【演示】开发温馨天气桌面小组件（含昼夜配色与单测）',
          stepProgress: { completed: 0, total: 5, currentTitle: '拆解项目需求' },
          tokenUsage: { available: true, inputTokens: 12400, cacheReadTokens: 0, outputTokens: 640 },
          isRunning: true,
        });
        break;
      case 1:
        this.emit({
          id: `demo-s1-${this.step}`,
          dedupeKey: `demo:s1:${this.step}`,
          type: 'agent.spawned',
          timestamp: ts,
          source: 'demo',
          isDemo: true,
          conversationId: 'demo-arch',
          parentConversationId: 'demo-gm',
          projectId: 'demo-proj-1',
          roleHint: '架构师 GPT',
          typeNameHint: 'architect',
          modelRaw: 'gemini-4-neon-high',
          taskSummary: '设计天气模块状态流与主题配色架构',
          isRunning: true,
        });
        this.emit({
          id: `demo-s1b-${this.step}`,
          dedupeKey: `demo:s1b:${this.step}`,
          type: 'agent.spawned',
          timestamp: ts,
          source: 'demo',
          isDemo: true,
          conversationId: 'demo-res',
          parentConversationId: 'demo-gm',
          projectId: 'demo-proj-1',
          roleHint: '研究员 Grok',
          typeNameHint: 'research',
          modelRaw: 'gemini-4-hydrogen-high',
          taskSummary: '调研开放气象接口格式与图标规范',
          isRunning: true,
        });
        break;
      case 2:
        this.emit({
          id: `demo-s2-${this.step}`,
          dedupeKey: `demo:s2:${this.step}`,
          type: 'tool.started',
          timestamp: ts,
          source: 'demo',
          isDemo: true,
          conversationId: 'demo-arch',
          toolName: 'update_steps',
          toolArgsSummary: '在白板规划模块划分与接口协议',
          isRunning: true,
        });
        this.emit({
          id: `demo-s2b-${this.step}`,
          dedupeKey: `demo:s2b:${this.step}`,
          type: 'tool.started',
          timestamp: ts,
          source: 'demo',
          isDemo: true,
          conversationId: 'demo-res',
          toolName: 'search_web',
          toolArgsSummary: 'Open-Meteo JSON API schema',
          tokenUsage: { available: true, inputTokens: 4800, cacheReadTokens: 1200, outputTokens: 420 },
          isRunning: true,
        });
        break;
      case 3:
        this.emit({
          id: `demo-s3-${this.step}`,
          dedupeKey: `demo:s3:${this.step}`,
          type: 'agent.spawned',
          timestamp: ts,
          source: 'demo',
          isDemo: true,
          conversationId: 'demo-fe',
          parentConversationId: 'demo-gm',
          projectId: 'demo-proj-1',
          roleHint: '软件开发 Claude',
          typeNameHint: 'developer',
          modelRaw: 'gemini-4-carbon-high',
          taskSummary: '实现 Q版天气卡片组件与晴雨动效',
          isRunning: true,
        });
        this.emit({
          id: `demo-s3b-${this.step}`,
          dedupeKey: `demo:s3b:${this.step}`,
          type: 'agent.spawned',
          timestamp: ts,
          source: 'demo',
          isDemo: true,
          conversationId: 'demo-des',
          parentConversationId: 'demo-gm',
          projectId: 'demo-proj-1',
          roleHint: '设计师 豆包',
          typeNameHint: 'designer',
          modelRaw: 'gemini-4-carbon-high',
          taskSummary: '绘制暖色圆角图标与昼夜调色板',
          isRunning: true,
        });
        break;
      case 4:
        this.emit({
          id: `demo-s4-${this.step}`,
          dedupeKey: `demo:s4:${this.step}`,
          type: 'tool.started',
          timestamp: ts,
          source: 'demo',
          isDemo: true,
          conversationId: 'demo-fe',
          toolName: 'write_file',
          toolArgsSummary: 'src/components/WeatherWidget.tsx',
          modifiedFiles: ['src/components/WeatherWidget.tsx'],
          tokenUsage: { available: true, inputTokens: 9600, cacheReadTokens: 4000, outputTokens: 1380 },
          isRunning: true,
        });
        this.emit({
          id: `demo-s4b-${this.step}`,
          dedupeKey: `demo:s4b:${this.step}`,
          type: 'file.modified',
          timestamp: ts,
          source: 'demo',
          isDemo: true,
          conversationId: 'demo-fe',
          modifiedFiles: ['src/components/WeatherWidget.tsx'],
          isRunning: true,
        });
        break;
      case 5:
        this.emit({
          id: `demo-s5-${this.step}`,
          dedupeKey: `demo:s5:${this.step}`,
          type: 'agent.spawned',
          timestamp: ts,
          source: 'demo',
          isDemo: true,
          conversationId: 'demo-qa',
          parentConversationId: 'demo-gm',
          projectId: 'demo-proj-1',
          roleHint: 'QA 测试 千问',
          typeNameHint: 'qa',
          modelRaw: 'gemini-4-hydrogen-high',
          taskSummary: '运行天气卡片组件单元与交互测试',
          isRunning: true,
        });
        this.emit({
          id: `demo-s5b-${this.step}`,
          dedupeKey: `demo:s5b:${this.step}`,
          type: 'tool.started',
          timestamp: ts,
          source: 'demo',
          isDemo: true,
          conversationId: 'demo-qa',
          toolName: 'run_command',
          toolArgsSummary: 'npx vitest run WeatherWidget.test.tsx',
          isRunning: true,
        });
        break;
      case 6:
        this.emit({
          id: `demo-s6-${this.step}`,
          dedupeKey: `demo:s6:${this.step}`,
          type: 'approval.requested',
          timestamp: ts,
          source: 'demo',
          isDemo: true,
          conversationId: 'demo-gm',
          waitingReason: '【演示】是否允许在组件中接入本地城市定位缓存？',
          stepProgress: { completed: 3, total: 5, currentTitle: '等待老板确认权限范围' },
          isRunning: true,
        });
        break;
      case 7:
        this.emit({
          id: `demo-s7-${this.step}`,
          dedupeKey: `demo:s7:${this.step}`,
          type: 'approval.resolved',
          timestamp: ts,
          source: 'demo',
          isDemo: true,
          conversationId: 'demo-gm',
          isRunning: true,
        });
        this.emit({
          id: `demo-s7b-${this.step}`,
          dedupeKey: `demo:s7b:${this.step}`,
          type: 'agent.spawned',
          timestamp: ts,
          source: 'demo',
          isDemo: true,
          conversationId: 'demo-rev',
          parentConversationId: 'demo-gm',
          projectId: 'demo-proj-1',
          roleHint: '安全审查 GLM',
          typeNameHint: 'review',
          modelRaw: 'gemini-4-neon-high',
          taskSummary: '审查 XSS 风险与敏感配置脱敏',
          isRunning: true,
        });
        break;
      case 8:
        this.emit({
          id: `demo-s8-${this.step}`,
          dedupeKey: `demo:s8:${this.step}`,
          type: 'tool.started',
          timestamp: ts,
          source: 'demo',
          isDemo: true,
          conversationId: 'demo-rev',
          toolName: 'read_file',
          toolArgsSummary: 'src/components/WeatherWidget.tsx',
          isRunning: true,
        });
        this.emit({
          id: `demo-s8b-${this.step}`,
          dedupeKey: `demo:s8b:${this.step}`,
          type: 'task.completed',
          timestamp: ts,
          source: 'demo',
          isDemo: true,
          conversationId: 'demo-qa',
          deliverableSummary: '14/14 项天气组件测试通过',
          isRunning: false,
        });
        break;
      case 9:
        for (const id of ['demo-arch', 'demo-res', 'demo-fe', 'demo-des', 'demo-rev']) {
          this.emit({
            id: `demo-s9-${id}-${this.step}`,
            dedupeKey: `demo:s9:${id}:${this.step}`,
            type: 'task.completed',
            timestamp: ts,
            source: 'demo',
            isDemo: true,
            conversationId: id,
            deliverableSummary: '子任务验收完成',
            isRunning: false,
          });
        }
        break;
      case 10:
        this.emit({
          id: `demo-s10-${this.step}`,
          dedupeKey: `demo:s10:${this.step}`,
          type: 'task.completed',
          timestamp: ts,
          source: 'demo',
          isDemo: true,
          conversationId: 'demo-gm',
          stepProgress: { completed: 5, total: 5, currentTitle: '全部交付完成' },
          deliverableSummary: '【演示交付】Cozy Weather Mini-App 已完成设计、开发、测试与安全审查！',
          isRunning: false,
        });
        break;
      case 11:
        for (const id of ['demo-arch', 'demo-res', 'demo-fe', 'demo-des', 'demo-qa', 'demo-rev', 'demo-gm']) {
          this.emit({
            id: `demo-s11-${id}-${this.step}`,
            dedupeKey: `demo:s11:${id}:${this.step}`,
            type: 'agent.exited',
            timestamp: ts,
            source: 'demo',
            isDemo: true,
            conversationId: id,
            isRunning: false,
          });
        }
        this.engine.resetDemo();
        break;
    }
  }
}
