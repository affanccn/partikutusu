'use client';

import {
  GAME_DURATION_LABELS,
  GAME_TAG_LABELS,
  type GameDurationFilter,
  type GameTag,
  type LobbyRandomPickPayload,
} from '@parti/shared';
import { Clock, Dices, Play, RefreshCw, Users, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { getGameVisualMeta } from '../lib/gameCatalog';
import { GameCoverImage } from './GameCoverImage';

interface RandomGameWheelModalProps {
  pick: LobbyRandomPickPayload;
  isHost: boolean;
  isActionPending: boolean;
  onStartPickedGame: (gameId: string) => Promise<void>;
  onSpinAgain: (filter: { duration: GameDurationFilter; tag: GameTag | 'any' }) => Promise<void>;
  onClose: () => void;
}

export function RandomGameWheelModal({
  pick,
  isHost,
  isActionPending,
  onStartPickedGame,
  onSpinAgain,
  onClose,
}: RandomGameWheelModalProps) {
  const [displayGameId, setDisplayGameId] = useState<string>(pick.pickedGameId);
  const [isSpinning, setIsSpinning] = useState<boolean>(true);

  useEffect(() => {
    const prefersReduced =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (prefersReduced || pick.candidates.length <= 1) {
      setDisplayGameId(pick.pickedGameId);
      setIsSpinning(false);
      return;
    }

    setIsSpinning(true);
    let cancelled = false;
    const totalSteps = 16;
    let step = 0;
    let timer: ReturnType<typeof setTimeout> | null = null;

    const runStep = () => {
      if (cancelled) return;
      step += 1;
      if (step >= totalSteps) {
        setDisplayGameId(pick.pickedGameId);
        setIsSpinning(false);
        return;
      }
      const nextId = pick.candidates[step % pick.candidates.length]!;
      setDisplayGameId(nextId);
      // Yavaşlayan slot ritmi (toplam ~2.0 saniye)
      const delayMs = 60 + Math.floor((step * step) * 0.9);
      timer = setTimeout(runStep, delayMs);
    };

    timer = setTimeout(runStep, 60);
    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
    };
  }, [pick]);

  const visual = getGameVisualMeta(displayGameId);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="random-pick-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4"
    >
      <div className="party-card relative flex w-full max-w-md flex-col gap-4 border-amber-400/40 bg-[#14102b] p-5 shadow-2xl">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-400/20 text-amber-300">
              <Dices className={`h-5 w-5 ${isSpinning ? 'animate-spin' : ''}`} aria-hidden="true" />
            </span>
            <div>
              <h2 id="random-pick-title" className="font-display text-lg font-black text-white">
                {isSpinning ? 'Çark Dönüyor...' : 'Rastgele Oyun Seçildi!'}
              </h2>
              <p className="text-[11px] font-semibold text-slate-300">
                {GAME_DURATION_LABELS[pick.filter.duration]} •{' '}
                {pick.filter.tag === 'any' ? 'Tüm Türler' : GAME_TAG_LABELS[pick.filter.tag]}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Pencereyi kapat"
            className="inline-flex h-11 w-11 items-center justify-center rounded-xl border border-white/15 bg-white/5 text-slate-200 hover:bg-white/15"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {/* Slot Kartı */}
        <div
          className={`overflow-hidden rounded-2xl border-2 transition-all duration-200 ${
            isSpinning
              ? 'border-violet-400/60 bg-[#0d0a1f]'
              : 'border-amber-300 bg-gradient-to-b from-amber-500/15 to-[#0d0a1f] shadow-lg shadow-amber-500/20'
          }`}
        >
          <div className="relative aspect-[4/3] w-full overflow-hidden bg-[#0b081b]">
            <GameCoverImage
              src={visual.coverImage}
              alt={`${visual.name} kapağı`}
              sizes="(max-width: 640px) 100vw, 400px"
            />
          </div>
          <div className="flex flex-col gap-1.5 p-4 text-center">
            <p className="font-display text-2xl font-black text-white">{visual.name}</p>
            <p className="text-xs leading-relaxed text-slate-200">{visual.tagline}</p>
            <div className="mt-1 flex items-center justify-center gap-3 text-xs font-bold text-amber-200">
              <span className="inline-flex items-center gap-1">
                <Users className="h-3.5 w-3.5" aria-hidden="true" />
                {visual.playersLabel}
              </span>
              <span>•</span>
              <span className="inline-flex items-center gap-1">
                <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                {visual.estimatedDuration}
              </span>
            </div>
          </div>
        </div>

        {/* Alt Aksiyonlar */}
        {isHost ? (
          <div className="flex flex-col gap-2 sm:flex-row">
            <button
              type="button"
              disabled={isSpinning || isActionPending}
              onClick={() => void onStartPickedGame(pick.pickedGameId)}
              className="inline-flex min-h-12 flex-1 items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-amber-300 to-orange-400 px-4 text-sm font-black text-slate-950 shadow-md transition hover:brightness-105 disabled:opacity-50"
            >
              <Play className="h-4 w-4 fill-current" aria-hidden="true" />
              Başlat
            </button>
            <button
              type="button"
              disabled={isSpinning || isActionPending}
              onClick={() => void onSpinAgain(pick.filter)}
              className="inline-flex min-h-12 items-center justify-center gap-1.5 rounded-xl border border-violet-300/40 bg-violet-500/20 px-4 text-xs font-extrabold text-violet-100 transition hover:bg-violet-500/35 disabled:opacity-50"
            >
              <RefreshCw className="h-4 w-4" aria-hidden="true" />
              Tekrar Çevir
            </button>
            <button
              type="button"
              disabled={isActionPending}
              onClick={onClose}
              className="inline-flex min-h-12 items-center justify-center rounded-xl border border-white/15 bg-white/5 px-4 text-xs font-extrabold text-slate-200 transition hover:bg-white/10"
            >
              Vazgeç
            </button>
          </div>
        ) : (
          <p className="text-center text-xs font-semibold text-slate-300">
            {isSpinning
              ? 'Oda kurucusu çarkı çevirdi...'
              : 'Oda kurucusunun oyunu başlatması bekleniyor.'}
          </p>
        )}
      </div>
    </div>
  );
}
