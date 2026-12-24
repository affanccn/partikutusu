'use client';

import { RefreshCw, WifiOff } from 'lucide-react';
import { useConnectionState } from '../hooks/useRoom';

export function ConnectionBadge() {
  const { status, isWakingUp, configError } = useConnectionState();

  // Bağlıyken üst çubuğu tamamen temiz tut
  if (!configError && status === 'connected') {
    return null;
  }

  if (configError) {
    return (
      <span
        className="inline-flex min-h-[32px] items-center gap-1.5 rounded-full border border-rose-400/40 bg-[#081E52]/90 px-2.5 py-1 text-[11px] font-bold text-rose-200"
        title="Bağlantı yapılandırma hatası"
      >
        <WifiOff className="h-3.5 w-3.5 text-rose-300" />
        Hata
      </span>
    );
  }

  if (status === 'connecting' || status === 'reconnecting') {
    // Yalnızca sunucu uyandırılıyorsa kısa metin göster; normal bağlantıda küçük nokta yeterli
    if (isWakingUp) {
      return (
        <span
          className="inline-flex min-h-[32px] items-center gap-1.5 rounded-full border border-[#FF9500]/40 bg-[#081E52]/90 px-2.5 py-1 text-[11px] font-bold text-[#FFD28A]"
          title="Oyun sunucusu hazırlanıyor"
        >
          <RefreshCw className="h-3.5 w-3.5 animate-spin text-[#FF9500]" />
          Hazırlanıyor
        </span>
      );
    }
    return (
      <span
        role="status"
        aria-label="Sunucuya bağlanıyor"
        title="Sunucuya bağlanıyor"
        className="inline-flex h-6 w-6 items-center justify-center rounded-full border border-white/10 bg-[#081E52]/80"
      >
        <span className="h-2 w-2 animate-pulse rounded-full bg-[#FF9500]" />
      </span>
    );
  }

  return (
    <span
      className="inline-flex min-h-[32px] items-center gap-1.5 rounded-full border border-rose-400/40 bg-[#081E52]/90 px-2.5 py-1 text-[11px] font-bold text-rose-200"
      title="Sunucu bağlantısı kesildi"
    >
      <WifiOff className="h-3.5 w-3.5 text-rose-300" />
      Çevrimdışı
    </span>
  );
}
