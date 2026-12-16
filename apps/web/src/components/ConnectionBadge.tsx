'use client';

import { RefreshCw, Wifi, WifiOff } from 'lucide-react';
import { useConnectionState } from '../hooks/useRoom';

export function ConnectionBadge() {
  const { status, isWakingUp, configError } = useConnectionState();

  if (configError) {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full border border-rose-400/40 bg-[#141126]/95 px-3.5 py-1.5 text-xs font-bold text-rose-200 shadow-sm">
        <WifiOff className="h-3.5 w-3.5 text-rose-300" />
        Yapılandırma Hatası
      </span>
    );
  }

  if (status === 'connected') {
    return (
      <span className="inline-flex items-center gap-2 rounded-full border border-emerald-400/40 bg-[#141126]/95 px-3.5 py-1.5 text-xs font-extrabold text-emerald-200 shadow-sm">
        <span className="relative flex h-2 w-2">
          <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-400" />
        </span>
        <Wifi className="h-3.5 w-3.5 text-emerald-300" />
        Bağlı
      </span>
    );
  }

  if (status === 'connecting' || status === 'reconnecting') {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-400/40 bg-[#141126]/95 px-3.5 py-1.5 text-xs font-bold text-amber-200 shadow-sm">
        <RefreshCw className="h-3.5 w-3.5 animate-spin text-amber-300" />
        {isWakingUp
          ? 'Sunucu uyanıyor...'
          : status === 'connecting'
            ? 'Bağlanılıyor...'
            : 'Yeniden bağlanıyor...'}
      </span>
    );
  }

  return (
    <span className="inline-flex items-center gap-1.5 rounded-full border border-rose-400/40 bg-[#141126]/95 px-3.5 py-1.5 text-xs font-bold text-rose-200 shadow-sm">
      <WifiOff className="h-3.5 w-3.5 text-rose-300" />
      Bağlantı kesildi
    </span>
  );
}
