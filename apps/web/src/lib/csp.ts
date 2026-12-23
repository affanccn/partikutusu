export function buildContentSecurityPolicy(
  rawServerUrl: string | undefined = process.env.NEXT_PUBLIC_SERVER_URL,
  isProd: boolean = process.env.NODE_ENV === 'production',
): string {
  const connectSources = new Set<string>(["'self'", 'blob:', 'data:']);
  const trimmed = rawServerUrl?.trim();
  let hasExplicitServerUrl = false;

  if (trimmed) {
    try {
      const parsed = new URL(trimmed);
      if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
        connectSources.add(parsed.origin);
        const wsProtocol = parsed.protocol === 'https:' ? 'wss:' : 'ws:';
        connectSources.add(`${wsProtocol}//${parsed.host}`);
        hasExplicitServerUrl = true;
      }
    } catch {
      // Geçersiz URL halinde aşağıdaki varsayılan kurallar kullanılır
    }
  }

  if (!isProd || !hasExplicitServerUrl) {
    connectSources.add('https:');
    connectSources.add('wss:');
  }

  if (!isProd) {
    connectSources.add('http://localhost:*');
    connectSources.add('ws://localhost:*');
    connectSources.add('http://127.0.0.1:*');
    connectSources.add('ws://127.0.0.1:*');
    connectSources.add('http:');
    connectSources.add('ws:');
  }

  const scriptSrc = isProd
    ? "script-src 'self' 'unsafe-inline'"
    : "script-src 'self' 'unsafe-inline' 'unsafe-eval'";

  return [
    "default-src 'self'",
    scriptSrc,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob:",
    "media-src 'self' data: blob:",
    "font-src 'self' data:",
    `connect-src ${Array.from(connectSources).join(' ')}`,
    "frame-ancestors 'none'",
    "base-uri 'self'",
    "form-action 'self'",
  ].join('; ');
}
