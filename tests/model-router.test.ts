import { describe, expect, it } from 'vitest';
import { DEFAULT_MODEL_ROUTING_POLICY, recommendModelForTask } from '@studio/shared';

describe('model-router', () => {
  it('routes complex or architecture tasks to high tier and simple research to fast tier', () => {
    const arch = recommendModelForTask(
      { complexity: 'medium', highRisk: false, assignedDepartment: 'architecture', retryCount: 0, priority: 'normal' },
      DEFAULT_MODEL_ROUTING_POLICY,
    );
    expect(arch.tier).toBe('high');
    expect(arch.modelAlias).toBe('pro');

    const res = recommendModelForTask(
      { complexity: 'simple', highRisk: false, assignedDepartment: 'research', retryCount: 0, priority: 'normal' },
      DEFAULT_MODEL_ROUTING_POLICY,
    );
    expect(res.tier).toBe('fast');
    expect(res.modelAlias).toBe('flash_lite');
    expect(res.shouldParallelize).toBe(false);
  });

  it('escalates tier on highRisk or repeated retries', () => {
    const escalated = recommendModelForTask(
      { complexity: 'simple', highRisk: false, assignedDepartment: 'docs', retryCount: 2, priority: 'high' },
      DEFAULT_MODEL_ROUTING_POLICY,
    );
    expect(escalated.escalated).toBe(true);
    expect(escalated.tier).toBe('balanced');
  });
});
