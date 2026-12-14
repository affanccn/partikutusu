import type http from 'node:http';

export interface CorsConfig {
  allowedOrigins: readonly string[];
  allowVercelPreviews: boolean;
  vercelProjectPrefix: string;
  isProduction: boolean;
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function isOriginAllowed(origin: string | undefined, config: CorsConfig): boolean {
  if (!origin) {
    return true;
  }

  for (const allowed of config.allowedOrigins) {
    if (allowed === '*') {
      if (!config.isProduction) {
        return true;
      }
      continue;
    }
    if (allowed === origin) {
      return true;
    }
  }

  if (config.allowVercelPreviews) {
    const prefix = config.vercelProjectPrefix.trim();
    if (prefix.length > 0) {
      const pattern = new RegExp(
        `^https://${escapeRegExp(prefix)}-[a-z0-9-]+\\.vercel\\.app$`,
        'i',
      );
      if (pattern.test(origin)) {
        return true;
      }
    }
  }

  return false;
}

export function applyHttpCorsHeaders(
  req: http.IncomingMessage,
  res: http.ServerResponse,
  config: CorsConfig,
): boolean {
  const origin = typeof req.headers.origin === 'string' ? req.headers.origin : undefined;
  if (!origin) {
    return true;
  }

  if (!isOriginAllowed(origin, config)) {
    return false;
  }

  res.setHeader('Access-Control-Allow-Origin', origin);
  res.setHeader('Vary', 'Origin');
  res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  return true;
}
