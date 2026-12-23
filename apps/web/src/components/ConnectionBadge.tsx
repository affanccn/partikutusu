'use client';

import { RefreshCw, Wifi, WifiOff } from 'lucide-react';
import { useConnectionState } from '../hooks/useRoom';

export function ConnectionBadge() {
  const { status, isWakingUp, configError } = useConnectionState();

  if (configError) {
    return (
      <span className="inline-flex min-h-[34px] items-center gap-1.5 rounded-full border border-rose-400/40 bg-[#081E52]/90 px-3 py-1 text-[11px] font-bold text-rose-200">
        <WifiOff className="h-3.5 w-3.5 text-rose-300" />
        Hata
      </span>
    );
  }

  if (status === 'connected') {
    return (
      <span className="inline-flex min-h-[34px] items-center gap-1.5 rounded-full border border-emerald-400/35 bg-[#081E52]/90 px-3 py-1 text-[11px] font-extrabold text-emerald-200">
        <span className="h-2 w-2 rounded-full bg-emerald-400" />
        <Wifi className="h-3.5 w-3.5 text-emerald-300" />
        Canlı
      </span>
    );
  }

  if (status === 'connecting' || status === 'reconnecting') {
    return (
      <span className="inline-flex min-h-[34px] items-center gap-1.5 rounded-full border border-[#FF9500]/45 bg-[#081E52]/90 px-3 py-1 text-[11px] font-bold text-[#FFD28A]">
        <RefreshCw className="h-3.5 w-3.5 animate-spin text-[#FF9500]" />
        {isWakingUp ? 'Uyanıyor...' : 'Bağlanıyor...'}
      </span>
    );
  }

  return (
    <span className="inline-flex min-h-[34px] items-center gap-1.5 rounded-full border border-rose-400/40 bg-[#081E52]/90 px-3 py-1 text-[11px] font-bold text-rose-200">
      <WifiOff className="h-3.5 w-3.5 text-rose-300" />
      Çevrimdışı
    </span>
  );
}
