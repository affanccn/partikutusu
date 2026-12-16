'use client';

import { RefreshCw, Wifi, WifiOff } from 'lucide-react';
import { useConnectionState } from '../hooks/useRoom';

export function ConnectionBadge() {
  const { status, isWakingUp, configError } = useConnectionState();

  if (configError) {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full border border-rose-300/60 bg-rose-500/25 px-3.5 py-1.5 text-xs font-bold text-white shadow-sm backdrop-blur-md">
        <WifiOff className="h-3.5 w-3.5 text-rose-200" />
        Yapılandırma Hatası
      </span>
    );
  }

  if (status === 'connected') {
    return (
      <span className="inline-flex items-center gap-2 rounded-full border border-emerald-300/60 bg-emerald-400/25 px-3.5 py-1.5 text-xs font-extrabold text-white shadow-sm backdrop-blur-md">
        <span className="relative flex h-2 w-2">
          <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-300 opacity-80" />
          <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-300" />
        </span>
        <Wifi className="h-3.5 w-3.5 text-emerald-200" />
        Bağlı
      </span>
    );
  }

  if (status === 'reconnecting') {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-300/60 bg-amber-400/25 px-3.5 py-1.5 text-xs font-bold text-white shadow-sm backdrop-blur-md">
        <RefreshCw className="h-3.5 w-3.5 animate-spin text-amber-200" />
        {isWakingUp ? 'Sunucu uyanıyor...' : 'Yeniden bağlanıyor...'}
      </span>
    );
  }

  return (
    <span className="inline-flex items-center gap-1.5 rounded-full border border-rose-300/60 bg-rose-500/25 px-3.5 py-1.5 text-xs font-bold text-white shadow-sm backdrop-blur-md">
      <WifiOff className="h-3.5 w-3.5 text-rose-200" />
      Bağlantı kesildi
    </span>
  );
}
