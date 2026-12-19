// Pure, never-throwing decoders for MPP (HTTP 402) headers. Mirrors
// packages/mpp-core/src/index.ts without importing it.

export function decodeBase64Url(input: string): string | null {
  if (typeof input !== 'string' || !input) return null;
  try {
    const std = input.trim().replace(/-/g, '+').replace(/_/g, '/');
    if (!/^[A-Za-z0-9+/]*={0,2}$/.test(std)) return null;
    const unpadded = std.replace(/=+$/, '');
    if (unpadded.length % 4 === 1) return null;
    const bin = atob(unpadded + '='.repeat((4 - (unpadded.length % 4)) % 4));
    const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    return null;
  }
}

function decodeJson(encoded: string | undefined): Record<string, unknown> | null {
  if (!encoded) return null;
  const text = decodeBase64Url(encoded);
  if (text === null) return null;
  try {
    const value: unknown = JSON.parse(text);
    return value && typeof value === 'object' && !Array.isArray(value)
      ? (value as Record<string, unknown>)
      : null;
  } catch {
    return null;
  }
}

function parseParams(text: string): Record<string, string> {
  const params: Record<string, string> = {};
  const re = /([A-Za-z][\w-]*)="([^"]*)"/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text)) !== null) params[m[1]] = m[2];
  return params;
}

function stripPrefix(header: string, name: string): string {
  const t = header.trim();
  return t.toLowerCase().startsWith(`${name.toLowerCase()}:`) ? t.slice(name.length + 1).trim() : t;
}

export interface ParsedChallenge {
  params: Record<string, string>;
  request: Record<string, unknown> | null;
}

export function parseWwwAuthenticate(header: string): ParsedChallenge | null {
  if (typeof header !== 'string') return null;
  const t = stripPrefix(header, 'WWW-Authenticate');
  if (!t.startsWith('Payment ')) return null;
  const params = parseParams(t.slice('Payment '.length));
  return { params, request: decodeJson(params.request) };
}

export function decodeCredentialHeader(header: string): Record<string, unknown> | null {
  if (typeof header !== 'string') return null;
  const t = stripPrefix(header, 'Authorization');
  if (!t.startsWith('Payment ')) return null;
  return decodeJson(parseParams(t.slice('Payment '.length)).credential);
}

export function decodeReceiptHeader(header: string): Record<string, unknown> | null {
  if (typeof header !== 'string') return null;
  return decodeJson(parseParams(stripPrefix(header, 'Payment-Receipt')).receipt);
}
