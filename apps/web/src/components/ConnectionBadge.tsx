'use client';

import { RefreshCw, Wifi, WifiOff } from 'lucide-react';
import { useConnectionState } from '../hooks/useRoom';

export function ConnectionBadge() {
  const { status, isWakingUp, configError } = useConnectionState();

  if (configError) {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full border border-rose-500/30 bg-rose-500/10 px-3 py-1 text-xs font-medium text-rose-300">
        <WifiOff className="h-3.5 w-3.5" />
        Yapılandırma Hatası
      </span>
    );
  }

  if (status === 'connected') {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1 text-xs font-medium text-emerald-300">
        <Wifi className="h-3.5 w-3.5" />
        Bağlı
      </span>
    );
  }

  if (status === 'reconnecting') {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-500/30 bg-amber-500/10 px-3 py-1 text-xs font-medium text-amber-300">
        <RefreshCw className="h-3.5 w-3.5 animate-spin" />
        {isWakingUp ? 'Sunucu uyanıyor...' : 'Yeniden bağlanıyor...'}
      </span>
    );
  }

  return (
    <span className="inline-flex items-center gap-1.5 rounded-full border border-rose-500/30 bg-rose-500/10 px-3 py-1 text-xs font-medium text-rose-300">
      <WifiOff className="h-3.5 w-3.5" />
      Bağlantı kesildi
    </span>
  );
}
