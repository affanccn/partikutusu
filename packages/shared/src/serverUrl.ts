export type ServerUrlResolution =
  | {
      ok: true;
      url: string;
      mixedContentWarning: string | null;
    }
  | {
      ok: false;
      error: string;
      mixedContentWarning: null;
    };

export interface ResolveServerUrlInput {
  envUrl: string | undefined;
  nodeEnv: string | undefined;
  hostname?: string;
  pageProtocol?: string;
  defaultDevPort?: string | number;
}

/**
 * Web istemcisi için Socket.io sunucu adresini ortam ve çalışma moduna göre çözümler.
 * - Üretimde NEXT_PUBLIC_SERVER_URL zorunludur; localhost'a düşmez.
 * - Üretimde https:// ile başlamıyorsa mixed content uyarısı döndürür.
 * - Geliştirmede değişken yoksa window.location.hostname + sunucu portundan türetir.
 */
export function resolveServerUrl(input: ResolveServerUrlInput): ServerUrlResolution {
  const isProduction = input.nodeEnv === 'production';
  const trimmedEnv = input.envUrl?.trim() ?? '';

  if (trimmedEnv.length > 0) {
    const normalized = trimmedEnv.replace(/\/+$/, '');
    let mixedContentWarning: string | null = null;
    if (isProduction && !normalized.startsWith('https://')) {
      mixedContentWarning =
        'Uyarı: Sunucu adresi https:// ile başlamıyor. HTTPS sayfasında güvenli WebSocket (wss://) bağlantısı engellenebilir.';
    }
    return {
      ok: true,
      url: normalized,
      mixedContentWarning,
    };
  }

  if (isProduction) {
    return {
      ok: false,
      error:
        'Sunucu adresi (NEXT_PUBLIC_SERVER_URL) yapılandırılmamış. Lütfen ortam değişkenini ayarlayın.',
      mixedContentWarning: null,
    };
  }

  const host = input.hostname?.trim() || 'localhost';
  const port = String(input.defaultDevPort ?? 4000).trim() || '4000';
  const protocol = input.pageProtocol === 'https:' ? 'https:' : 'http:';

  return {
    ok: true,
    url: `${protocol}//${host}:${port}`,
    mixedContentWarning: null,
  };
}
