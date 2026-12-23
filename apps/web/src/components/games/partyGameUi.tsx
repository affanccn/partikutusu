'use client';

import { Medal, RotateCcw, Trophy } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { PlayerBadge } from '../PlayerBadge';

export function useServerCountdown(serverNow: number, phaseEndsAt: number | null): number | null {
  const [localNowMs, setLocalNowMs] = useState<number>(() => Date.now());
  const offsetRef = useRef<number>(serverNow - Date.now());

  useEffect(() => {
    offsetRef.current = serverNow - Date.now();
    setLocalNowMs(Date.now());
  }, [serverNow]);

  useEffect(() => {
    if (phaseEndsAt === null) {
      return;
    }
    const timer = setInterval(() => {
      setLocalNowMs(Date.now());
    }, 250);
    return () => clearInterval(timer);
  }, [phaseEndsAt]);

  if (phaseEndsAt === null) {
    return null;
  }
  return Math.max(0, phaseEndsAt - (localNowMs + offsetRef.current));
}

export function formatClock(ms: number): string {
  const totalSec = Math.max(0, Math.ceil(ms / 1000));
  const min = Math.floor(totalSec / 60);
  const sec = totalSec % 60;
  return `${min.toString().padStart(2, '0')}:${sec.toString().padStart(2, '0')}`;
}

export function formatScore(score: number): string {
  return Number.isInteger(score) ? String(score) : score.toFixed(1).replace(/\.0$/, '');
}

export interface PartyScoreboardPlayer {
  id: string;
  nickname: string;
  score: number;
  isRemoved?: boolean;
}

interface PartyGameOverCardProps {
  title: string;
  subtitle?: string | null;
  players: PartyScoreboardPlayer[];
  currentPlayerId: string;
  isHost: boolean;
  isActionPending: boolean;
  winnerIds?: string[];
  isDraw?: boolean;
  onReturnToLobby: () => Promise<void>;
}

export function PartyGameOverCard({
  title,
  subtitle,
  players,
  currentPlayerId,
  isHost,
  isActionPending,
  winnerIds,
  isDraw = false,
  onReturnToLobby,
}: PartyGameOverCardProps) {
  const winnerSet = winnerIds && !isDraw ? new Set(winnerIds) : null;
  const sorted = [...players].sort((a, b) => {
    if (winnerSet) {
      const aWin = winnerSet.has(a.id) ? 1 : 0;
      const bWin = winnerSet.has(b.id) ? 1 : 0;
      if (bWin !== aWin) return bWin - aWin;
    }
    return b.score - a.score;
  });
  const topScore = sorted[0]?.score ?? 0;

  const winnerNames = isDraw
    ? ''
    : sorted
        .filter((p) => (winnerSet ? winnerSet.has(p.id) : p.score === topScore && topScore > 0))
        .map((p) => p.nickname)
        .join(', ');

  return (
    <div className="flex flex-col gap-5 pb-8">
      <div className="sr-only" role="status" aria-live="polite" aria-atomic="true">
        {title}
        {isDraw
          ? ' — Berabere!'
          : winnerNames
            ? ` — Kazanan: ${winnerNames} (${formatScore(topScore)} puan)`
            : ''}
        {subtitle ? ` — ${subtitle}` : ''}
      </div>
      <section className="veylo-card flex flex-col items-center gap-2 border-[#FF9500]/45 bg-gradient-to-b from-[#FF9500]/20 via-[#0B2A6F] to-[#05143B] p-6 text-center shadow-xl">
        <Trophy className="h-11 w-11 text-[#FF9500]" />
        <h2 className="font-display text-2xl font-black text-white">{title}</h2>
        {subtitle ? <p className="text-sm text-[#C2D4F4]">{subtitle}</p> : null}
      </section>

      <section className="veylo-card flex flex-col gap-2.5 p-4">
        <h3 className="text-xs font-extrabold uppercase tracking-wider text-[#9FB7E4]">
          Skor Tablosu
        </h3>
        <ul className="flex flex-col gap-2">
          {sorted.map((player, idx) => {
            const isWinner = isDraw
              ? false
              : winnerSet
                ? winnerSet.has(player.id)
                : player.score === topScore && topScore > 0;
            const isSelf = player.id === currentPlayerId;
            return (
              <li
                key={player.id}
                className={`flex items-center justify-between rounded-2xl border px-3.5 py-3 ${
                  isWinner
                    ? 'border-[#FF9500]/70 bg-[#FF9500]/18'
                    : isSelf
                      ? 'border-sky-400/45 bg-sky-500/12'
                      : 'border-white/12 bg-[#05143B]/85'
                }`}
              >
                <div className="flex min-w-0 flex-1 items-center gap-2.5">
                  <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-white/10 text-xs font-extrabold text-[#FFD28A]">
                    {idx === 0 ? <Medal className="h-4 w-4 text-[#FF9500]" /> : `${idx + 1}.`}
                  </span>
                  <PlayerBadge
                    playerId={player.id}
                    nickname={player.nickname}
                    size="xs"
                    isSelf={isSelf}
                    isEliminated={Boolean(player.isRemoved)}
                    className="min-w-0 flex-1"
                  />
                </div>
                <span className="shrink-0 font-mono text-base font-extrabold text-[#FF9500]">
                  {formatScore(player.score)} puan
                </span>
              </li>
            );
          })}
        </ul>
      </section>

      {isHost ? (
        <button
          type="button"
          disabled={isActionPending}
          onClick={() => void onReturnToLobby()}
          className="veylo-btn-primary party-btn-3d inline-flex min-h-[54px] w-full items-center justify-center gap-2 rounded-2xl text-base font-extrabold text-white transition hover:brightness-110 active:scale-[0.99] disabled:opacity-50"
        >
          <RotateCcw className="h-5 w-5" />
          Lobiye Dön
        </button>
      ) : (
        <p className="text-center text-xs text-[#9FB7E4]">
          Oda kurucusunun lobiye dönmesi bekleniyor...
        </p>
      )}
    </div>
  );
}
