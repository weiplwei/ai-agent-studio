import type { ModelRoutingPolicy, ModelTierKey, StudioTask } from './types.js';

export const DEFAULT_MODEL_ROUTING_POLICY: ModelRoutingPolicy = {
  version: 1,
  tiers: {
    high: {
      label: '高能力模型 (旗舰推理)',
      modelAlias: 'pro',
      preferredModelNames: ['Gemini 4 Neon', 'Gemini 4 Carbon'],
      suitableFor: [
        'overall_planning',
        'architecture_design',
        'complex_reasoning',
        'hard_bug',
        'security_review',
        'high_risk_decision',
      ],
    },
    balanced: {
      label: '均衡模型 (主力开发)',
      modelAlias: 'flash',
      preferredModelNames: ['Gemini 4 Carbon', 'Gemini 4 Hydrogen'],
      suitableFor: ['feature_dev', 'medium_refactor', 'module_impl', 'devops_config'],
    },
    fast: {
      label: '快速/低成本模型 (高频辅助)',
      modelAlias: 'flash_lite',
      preferredModelNames: ['Gemini 4 Hydrogen'],
      suitableFor: [
        'web_research',
        'code_reading',
        'file_lookup',
        'log_analysis',
        'docs_update',
        'basic_tests',
        'small_edit',
      ],
    },
  },
  escalationPolicy: {
    retryThreshold: 2,
    escalateOnHighRisk: true,
    allowSimpleSingleAgent: true,
  },
};

export interface ModelRecommendation {
  tier: ModelTierKey;
  modelAlias: string;
  reason: string;
  shouldParallelize: boolean;
  escalated: boolean;
}

export function recommendModelForTask(
  input: Pick<StudioTask, 'complexity' | 'highRisk' | 'assignedDepartment' | 'retryCount' | 'priority'>,
  policy: ModelRoutingPolicy = DEFAULT_MODEL_ROUTING_POLICY,
): ModelRecommendation {
  let tier: ModelTierKey = 'balanced';
  const reasons: string[] = [];
  let escalated = false;

  if (input.complexity === 'complex' || input.assignedDepartment === 'architecture' || input.assignedDepartment === 'security_review') {
    tier = 'high';
    reasons.push('高复杂度/架构或安全审查任务优先高能力模型');
  } else if (
    input.complexity === 'simple' &&
    !input.highRisk &&
    (input.assignedDepartment === 'research' ||
      input.assignedDepartment === 'docs' ||
      input.assignedDepartment === 'qa')
  ) {
    tier = 'fast';
    reasons.push('检索/文档/基础检查类轻量任务使用低成本快速模型');
  } else {
    tier = 'balanced';
    reasons.push('常规研发与集成任务使用均衡模型');
  }

  if (input.highRisk && policy.escalationPolicy.escalateOnHighRisk && tier !== 'high') {
    tier = 'high';
    escalated = true;
    reasons.push('高风险标记触发能力升级');
  }

  if (input.retryCount >= policy.escalationPolicy.retryThreshold && tier !== 'high') {
    tier = tier === 'fast' ? 'balanced' : 'high';
    escalated = true;
    reasons.push(`失败重试达到 ${input.retryCount} 次，自动升级模型档位`);
  }

  const tierCfg = policy.tiers[tier];
  const shouldParallelize =
    input.complexity === 'complex' ||
    (!policy.escalationPolicy.allowSimpleSingleAgent && input.complexity === 'medium');

  return {
    tier,
    modelAlias: tierCfg.modelAlias,
    reason: reasons.join('；'),
    shouldParallelize,
    escalated,
  };
}
