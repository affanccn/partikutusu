export interface ExtractClientIpInput {
  forwardedFor?: string | string[];
  remoteAddress?: string;
  trustProxyHops: number;
}

function normalizeIp(raw: string | undefined): string {
  if (!raw) {
    return 'unknown';
  }
  const trimmed = raw.trim();
  if (!trimmed) {
    return 'unknown';
  }
  return trimmed.startsWith('::ffff:') ? trimmed.slice(7) : trimmed;
}

/**
 * Proxy arkasında güvenli istemci IP çıkarımı.
 * Sağdan trustProxyHops kadar proxy adresi atlanarak istemci IP'si alınır.
 */
export function extractClientIp(input: ExtractClientIpInput): string {
  const hops = Math.max(0, Math.floor(input.trustProxyHops));
  if (hops > 0 && input.forwardedFor) {
    const rawHeader = Array.isArray(input.forwardedFor)
      ? input.forwardedFor.join(',')
      : input.forwardedFor;
    const parts = rawHeader
      .split(',')
      .map((entry) => normalizeIp(entry))
      .filter((entry) => entry !== 'unknown');

    if (parts.length > 0) {
      const targetIndex = Math.max(0, parts.length - hops);
      return parts[targetIndex] ?? 'unknown';
    }
  }

  return normalizeIp(input.remoteAddress);
}
