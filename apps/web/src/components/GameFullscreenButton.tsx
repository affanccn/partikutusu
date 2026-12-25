'use client';

import { Maximize2, Minimize2 } from 'lucide-react';

interface GameFullscreenButtonProps {
  isFullscreen: boolean;
  onToggle: () => void | Promise<void>;
  compact?: boolean;
  className?: string;
}

export function GameFullscreenButton({
  isFullscreen,
  onToggle,
  compact = false,
  className = '',
}: GameFullscreenButtonProps) {
  return (
    <button
      type="button"
      onClick={() => void onToggle()}
      aria-pressed={isFullscreen}
      aria-label={isFullscreen ? 'Tam ekrandan çık' : 'Tam ekran yap'}
      title={isFullscreen ? 'Tam Ekrandan Çık' : 'Tam Ekran'}
      className={`inline-flex h-11 min-w-11 shrink-0 items-center justify-center gap-1.5 rounded-xl border px-2.5 text-xs font-extrabold transition active:scale-95 ${
        isFullscreen
          ? 'border-[#FF9500]/75 bg-[#FF9500]/25 text-[#FFE0A6] hover:bg-[#FF9500]/35'
          : 'border-white/15 bg-[#05143B] text-white hover:border-[#FF9500]/55 hover:bg-[#0B2A6F]'
      } ${className}`}
    >
      {isFullscreen ? (
        <Minimize2 className="h-4 w-4 text-[#FF9500]" aria-hidden="true" />
      ) : (
        <Maximize2 className="h-4 w-4 text-[#FF9500]" aria-hidden="true" />
      )}
      {!compact ? (
        <span className="hidden sm:inline">{isFullscreen ? 'Çıkış' : 'Tam Ekran'}</span>
      ) : null}
    </button>
  );
}
