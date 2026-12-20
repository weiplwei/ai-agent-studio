import { describe, expect, it } from 'vitest';
import { isPrivateReasoningKey, redactText, sanitizeRecord, unwrapArgValue } from '@studio/shared';

describe('redactor & privacy boundary', () => {
  it('redacts bearer tokens, API keys, CSRF tokens, and private keys', () => {
    const raw = [
      'Authorization: Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.abc',
      'OPENAI_API_KEY=sk-1234567890abcdef123456',
      'GOOGLE_KEY=AIzaSyA1234567890abcdefghijklmno',
      'x-antigravity-csrf-token: secret-csrf-999',
      'password=mySuperSecret123',
      '-----BEGIN RSA PRIVATE KEY-----\nMIIEowIBAAK\n-----END RSA PRIVATE KEY-----',
    ].join('\n');

    const cleaned = redactText(raw, 5000);
    expect(cleaned).not.toContain('eyJhbGci');
    expect(cleaned).not.toContain('sk-1234567890');
    expect(cleaned).not.toContain('AIzaSyA123456');
    expect(cleaned).not.toContain('secret-csrf-999');
    expect(cleaned).not.toContain('mySuperSecret123');
    expect(cleaned).not.toContain('MIIEowIBAAK');
    expect(cleaned).toContain('[REDACTED]');
    expect(cleaned).toContain('[REDACTED_PRIVATE_KEY]');
  });

  it('strips private thinking fields recursively', () => {
    const input = {
      step_index: 1,
      thinking: 'PRIVATE CHAIN OF THOUGHT THAT MUST NEVER LEAK',
      nested: {
        reasoning: 'SECRET REASONING',
        apiKey: 'secret-val',
        safeField: 'visible-value',
      },
    };
    const sanitized = sanitizeRecord(input) as Record<string, unknown>;
    expect(sanitized.thinking).toBeUndefined();
    expect((sanitized.nested as Record<string, unknown>).reasoning).toBeUndefined();
    expect((sanitized.nested as Record<string, unknown>).apiKey).toBe('[REDACTED]');
    expect((sanitized.nested as Record<string, unknown>).safeField).toBe('visible-value');
  });

  it('unwraps double-encoded JSON strings from transcript tool args', () => {
    expect(unwrapArgValue('"flash"')).toBe('flash');
    expect(unwrapArgValue('"D:\\\\AI\\\\file.ts"')).toBe('D:\\AI\\file.ts');
  });

  it('redacts JSON-quoted secrets, truncates depth > 8, and catches all private reasoning keys', () => {
    const jsonText = '{"password": "myJsonPassword123", "api_key": "abc-xyz-secret", "token": "tok999"}';
    const cleaned = redactText(jsonText, 1000);
    expect(cleaned).not.toContain('myJsonPassword123');
    expect(cleaned).not.toContain('abc-xyz-secret');
    expect(cleaned).not.toContain('tok999');

    expect(isPrivateReasoningKey('thinking')).toBe(true);
    expect(isPrivateReasoningKey('reasoning')).toBe(true);
    expect(isPrivateReasoningKey('chain_of_thought')).toBe(true);
    expect(isPrivateReasoningKey('thought')).toBe(true);
    expect(isPrivateReasoningKey('thoughtSignature')).toBe(true);
    expect(isPrivateReasoningKey('summary')).toBe(false);

    // Depth > 8 must truncate instead of leaking raw secrets or thinking keys
    let deep: Record<string, unknown> = { thinking: 'LEAK_ME', secret: 'RAW_SECRET' };
    for (let i = 0; i < 12; i += 1) {
      deep = { child: deep };
    }
    const sanitizedDeep = JSON.stringify(sanitizeRecord(deep));
    expect(sanitizedDeep).not.toContain('LEAK_ME');
    expect(sanitizedDeep).not.toContain('RAW_SECRET');
    expect(sanitizedDeep).toContain('[TRUNCATED]');

    // Sensitive string arrays must be redacted element-wise
    const arrClean = sanitizeRecord({ tokens: ['secret-a', 'secret-b'] }) as { tokens: string[] };
    expect(arrClean.tokens).toEqual(['[REDACTED]', '[REDACTED]']);
  });
});
