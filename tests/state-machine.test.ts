import { describe, expect, it } from 'vitest';
import { inferDepartmentFromContext, mapToolToWorkState, parseModelInfo } from '@studio/shared';

describe('state-machine & model parser', () => {
  it('maps real Antigravity tools accurately and falls back to processing on unknown tools', () => {
    expect(mapToolToWorkState('read_file')).toBe('reading');
    expect(mapToolToWorkState('edit_file')).toBe('coding');
    expect(mapToolToWorkState('mcp_ink-q--agy-fast_fast_apply_edits')).toBe('coding');
    expect(mapToolToWorkState('search_web')).toBe('researching');
    expect(mapToolToWorkState('webview_browser')).toBe('researching');
    expect(mapToolToWorkState('run_command', 'npm test')).toBe('testing');
    expect(mapToolToWorkState('run_command', 'npx vitest run')).toBe('testing');
    expect(mapToolToWorkState('run_command', 'dir C:\\temp')).toBe('running_command');
    expect(mapToolToWorkState('ask_question')).toBe('awaiting_approval');
    expect(mapToolToWorkState('update_steps')).toBe('planning');
    expect(mapToolToWorkState('completely_unknown_future_tool')).toBe('processing');
  });

  it('parses Antigravity model strings and reasoning tiers cleanly', () => {
    expect(parseModelInfo('gemini-4-neon-high')).toEqual({
      modelDisplay: 'Gemini 4 Neon',
      reasoningTier: 'High',
    });
    expect(parseModelInfo('gemini-4-hydrogen-tiered-xhigh')).toEqual({
      modelDisplay: 'Gemini 4 Hydrogen',
      reasoningTier: 'Extra High',
    });
    expect(parseModelInfo(null)).toEqual({
      modelDisplay: '未知模型',
      reasoningTier: '未知',
    });
  });

  it('infers department from subagent Role/TypeName hints', () => {
    expect(inferDepartmentFromContext({ roleHint: 'Security Reviewer', typeNameHint: 'research' }).department).toBe('security_review');
    expect(inferDepartmentFromContext({ roleHint: 'ChatGPT Share Reader', typeNameHint: 'browser' }).department).toBe('research');
    expect(inferDepartmentFromContext({ isRoot: true }).department).toBe('hq');
  });

  it('uses word-boundary matching and maps MCP-prefixed search/read tools', () => {
    expect(mapToolToWorkState('mcp_ink-q--agy-fast_fast_batch_search')).toBe('researching');
    expect(mapToolToWorkState('mcp_agy-dart_fast_read_slices')).toBe('reading');
    expect(mapToolToWorkState('mcp_ink-q--agy-fast_fast_quick_outline')).toBe('reading');
    expect(mapToolToWorkState('mcp_gemini-api_gemini-api-docs_gemini_get_doc')).toBe('researching');

    // "build"/"guide" must not route to design; "docker" must route to devops, not docs
    expect(inferDepartmentFromContext({ roleHint: 'Build Specialist' }).department).toBe('hq');
    expect(inferDepartmentFromContext({ roleHint: 'Guide Author' }).department).toBe('hq');
    expect(inferDepartmentFromContext({ roleHint: 'Docker Maintainer' }).department).toBe('devops');
    expect(inferDepartmentFromContext({ roleHint: 'UI Designer' }).department).toBe('design');
  });
});
