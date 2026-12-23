'use client';

import { RefreshCw, WifiOff } from 'lucide-react';
import { useConnectionState } from '../hooks/useRoom';

export function ConnectionBadge() {
  const { status, isWakingUp, configError } = useConnectionState();

  // Bağlıyken üst çubuğu temiz tut; yalnızca bağlantı sorunu/bekleme varsa göster
  if (!configError && status === 'connected') {
    return null;
  }

  if (configError) {
    return (
      <span className="inline-flex min-h-[32px] items-center gap-1.5 rounded-full border border-rose-400/40 bg-[#081E52]/90 px-2.5 py-1 text-[11px] font-bold text-rose-200">
        <WifiOff className="h-3.5 w-3.5 text-rose-300" />
        Hata
      </span>
    );
  }

  if (status === 'connecting' || status === 'reconnecting') {
    return (
      <span className="inline-flex min-h-[32px] items-center gap-1.5 rounded-full border border-[#FF9500]/40 bg-[#081E52]/90 px-2.5 py-1 text-[11px] font-bold text-[#FFD28A]">
        <RefreshCw className="h-3.5 w-3.5 animate-spin text-[#FF9500]" />
        {isWakingUp ? 'Sunucu açılıyor...' : 'Bağlanıyor...'}
      </span>
    );
  }

  return (
    <span className="inline-flex min-h-[32px] items-center gap-1.5 rounded-full border border-rose-400/40 bg-[#081E52]/90 px-2.5 py-1 text-[11px] font-bold text-rose-200">
      <WifiOff className="h-3.5 w-3.5 text-rose-300" />
      Çevrimdışı
    </span>
  );
}
