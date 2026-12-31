export const PRIVATE_REASONING_KEYS = new Set([
  'thinking',
  'reasoning',
  'reasoning_content',
  'chain_of_thought',
  'thought',
  'thoughts',
  'thinking_content',
  'thoughtsignature',
  'reasoning_details',
]);

export function isPrivateReasoningKey(key: string): boolean {
  return PRIVATE_REASONING_KEYS.has(key.toLowerCase());
}

const SENSITIVE_KEY_PATTERN = /(token|secret|password|passwd|api[_-]?key|csrf|authorization|cookie|credential|private[_-]?key(?:[_-]?id)?|client[_-]?secret)/i;

const SECRET_TEXT_PATTERNS: Array<[RegExp, string]> = [
  [/-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?-----END [A-Z ]*PRIVATE KEY-----/g, '[REDACTED_PRIVATE_KEY]'],
  [/\bBearer\s+[A-Za-z0-9\-._~+/]+=*/gi, 'Bearer [REDACTED]'],
  [/\bBasic\s+[A-Za-z0-9+/=]{12,}/gi, 'Basic [REDACTED]'],
  [/\b(?:sk|rk|pk)_(?:live|test)_[A-Za-z0-9]{16,}\b/g, '[REDACTED_STRIPE_KEY]'],
  [/\bsk-[A-Za-z0-9\-_]{16,}\b/g, 'sk-[REDACTED]'],
  [/\bAIza[0-9A-Za-z\-_]{20,}\b/g, 'AIza[REDACTED]'],
  [/\bgh[pousr]_[A-Za-z0-9]{20,}\b/g, 'gh_[REDACTED]'],
  [/\bgithub_pat_[A-Za-z0-9_]{20,}\b/g, 'github_pat_[REDACTED]'],
  [/\bxox[baprs]-[A-Za-z0-9-]{10,}\b/g, 'xox-[REDACTED]'],
  [/\bAKIA[0-9A-Z]{16}\b/g, 'AKIA[REDACTED]'],
  [/\b((?:postgres(?:ql)?|mysql|mariadb|mongodb(?:\+srv)?|redis|rediss|amqp|amqps|https?|ftp|sftp):\/\/[^:\s/@"']+:)(?:[^\s/@"']+)@/gi, '$1[REDACTED]@'],
  [/\beyJ[A-Za-z0-9_-]{10,}\.eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\b/g, '[REDACTED_JWT]'],
  [/\b(?:glpat|gsk|xai)-[A-Za-z0-9\-_]{16,}\b/g, '[REDACTED_TOKEN]'],
  [/\b(?:npm|hf)_[A-Za-z0-9]{16,}\b/g, '[REDACTED_TOKEN]'],
  [/(x-antigravity-csrf-token["']?\s*[:=]\s*["']?)([^\s"',}]+)/gi, '$1[REDACTED]'],
  [/(x-codeium-csrf-token["']?\s*[:=]\s*["']?)([^\s"',}]+)/gi, '$1[REDACTED]'],
  [/("?private_key_id"?\s*[:=]\s*"?)([A-Za-z0-9_-]{16,})("?)/gi, '$1[REDACTED]$3'],
  [/\b([A-Z][A-Z0-9_]{1,40}_(?:KEY|SECRET|TOKEN|PASSWORD|PASSWD|CREDENTIAL)\s*=\s*["']?)([^\s"'#]+)/g, '$1[REDACTED]'],
  [/((?:password|passwd|secret|api_key|apikey|access_token|auth_token|token)["']?\s*[:=]\s*["']?)([^\s"',}&]+)/gi, '$1[REDACTED]'],
];

export function redactText(input: string, maxLength = 800): string {
  if (!input) return '';
  let out = input;
  for (const [pattern, replacement] of SECRET_TEXT_PATTERNS) {
    out = out.replace(pattern, replacement);
  }
  if (out.length > maxLength) {
    return `${out.slice(0, maxLength)}…`;
  }
  return out;
}

/**
 * Strips private model reasoning fields (`thinking`, etc.) and redacts secrets recursively.
 */
export function sanitizeRecord<T>(value: T, depth = 0): T {
  if (value === null || value === undefined) return value;
  if (typeof value === 'string') {
    return redactText(value, 2000) as unknown as T;
  }
  if (typeof value !== 'object') {
    return value;
  }
  if (depth > 8) {
    return '[TRUNCATED]' as unknown as T;
  }
  if (Array.isArray(value)) {
    return value.map((item) => sanitizeRecord(item, depth + 1)) as unknown as T;
  }
  const result: Record<string, unknown> = {};
  for (const [key, val] of Object.entries(value as Record<string, unknown>)) {
    if (isPrivateReasoningKey(key)) {
      continue;
    }
    if (SENSITIVE_KEY_PATTERN.test(key)) {
      if (typeof val === 'string') {
        result[key] = '[REDACTED]';
        continue;
      }
      if (Array.isArray(val) && val.every((item) => typeof item === 'string')) {
        result[key] = val.map(() => '[REDACTED]');
        continue;
      }
    }
    result[key] = sanitizeRecord(val, depth + 1);
  }
  return result as T;
}

/**
 * Transcript tool_calls args often double-encode strings (e.g. "\"flash\"").
 */
export function unwrapArgValue(raw: unknown): string {
  if (raw === null || raw === undefined) return '';
  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    if (
      (trimmed.startsWith('"') && trimmed.endsWith('"')) ||
      (trimmed.startsWith('{') && trimmed.endsWith('}')) ||
      (trimmed.startsWith('[') && trimmed.endsWith(']'))
    ) {
      try {
        const parsed = JSON.parse(trimmed);
        if (typeof parsed === 'string') return redactText(parsed, 500);
        return redactText(JSON.stringify(sanitizeRecord(parsed)), 500);
      } catch {
        return redactText(trimmed, 500);
      }
    }
    return redactText(trimmed, 500);
  }
  return redactText(JSON.stringify(sanitizeRecord(raw)), 500);
}
