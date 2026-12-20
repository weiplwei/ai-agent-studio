import { parseLoopbackAddress, type LoopbackTarget } from '../core/host-liveness.js';

export interface AntigravityConversationSummary {
  id: string;
  metadata?: {
    createTime?: string;
    projectId?: string;
    parentConversationId?: string;
    rootConversationId?: string;
    tags?: string[];
  };
  annotations?: {
    title?: string;
    archived?: boolean;
  };
  state?: {
    summary?: string;
    runState?: 'RUN_STATE_IDLE' | 'RUN_STATE_RUNNING' | 'RUN_STATE_CANCELLING';
    updateTime?: string;
  };
}

export class ConversationApiAdapter {
  private readonly rawLsAddress: string | undefined;
  private readonly lsTarget: LoopbackTarget | null;
  private readonly csrfToken: string | undefined;
  private readonly projectId: string | undefined;

  constructor(env: NodeJS.ProcessEnv = process.env) {
    this.rawLsAddress = env.ANTIGRAVITY_LS_ADDRESS?.trim() || undefined;
    this.lsTarget = parseLoopbackAddress(this.rawLsAddress);
    this.csrfToken = env.ANTIGRAVITY_CSRF_TOKEN?.trim() || undefined;
    this.projectId = env.ANTIGRAVITY_PROJECT_ID?.trim() || undefined;
  }

  getStatus(): { available: boolean; reason: string } {
    if (!this.rawLsAddress || !this.csrfToken) {
      return {
        available: false,
        reason: '当前进程未注入 ANTIGRAVITY_LS_ADDRESS / ANTIGRAVITY_CSRF_TOKEN（独立运行模式仅启用本地只读日志监听与 Hooks）。',
      };
    }
    if (!this.lsTarget) {
      return {
        available: false,
        reason: 'ANTIGRAVITY_LS_ADDRESS 不是合法的本地环回地址，已拒绝发送 CSRF 凭证（安全保护）。',
      };
    }
    return {
      available: true,
      reason: '已连接到 Antigravity 官方 ConversationService API。',
    };
  }

  private async callRpc<T>(method: string, body: Record<string, unknown>): Promise<T> {
    if (!this.lsTarget || !this.csrfToken) {
      throw new Error('ConversationService is unavailable in standalone mode.');
    }
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    try {
      const resp = await fetch(
        `http://${this.lsTarget.host}:${this.lsTarget.port}/product.v1.ConversationService/${method}`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Connect-Protocol-Version': '1',
            'x-antigravity-csrf-token': this.csrfToken,
          },
          body: JSON.stringify(body),
          signal: controller.signal,
        },
      );
      if (!resp.ok) {
        throw new Error(`ConversationService ${method} HTTP ${resp.status}`);
      }
      return (await resp.json()) as T;
    } finally {
      clearTimeout(timer);
    }
  }

  async listConversations(pageSize = 20): Promise<AntigravityConversationSummary[]> {
    const res = await this.callRpc<{ conversations?: AntigravityConversationSummary[] }>('ListConversations', {
      pageSize,
      includeArchived: false,
    });
    return res.conversations ?? [];
  }

  async createConversation(opts: {
    title?: string;
    modelAlias?: string;
    prompt: string;
    tags?: string[];
  }): Promise<AntigravityConversationSummary> {
    const payload: Record<string, unknown> = {
      title: opts.title,
      model: opts.modelAlias ?? 'flash',
      tags: opts.tags ?? ['ai-agent-studio'],
      prompt: [{ text: opts.prompt }],
    };
    if (this.projectId) {
      payload.projectId = this.projectId;
    }
    const res = await this.callRpc<{ conversation: AntigravityConversationSummary }>('CreateConversation', payload);
    return res.conversation;
  }
}
