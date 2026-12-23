'use client';

import type { MangalaPrivateState, MangalaPublicState } from '@parti/shared';
import { Clock, Sparkles } from 'lucide-react';
import { useEffect, useState } from 'react';
import { PlayerBadge } from '../PlayerBadge';
import { formatClock, PartyGameOverCard, useServerCountdown } from './partyGameUi';

interface MangalaGameViewProps {
  publicState: MangalaPublicState;
  privateState: MangalaPrivateState | null;
  currentPlayerId: string;
  isHost: boolean;
  isActionPending: boolean;
  onAction: (action: unknown) => Promise<void>;
  onReturnToLobby: () => Promise<void>;
}

function renderStoneDots(count: number) {
  const shown = Math.min(count, 12);
  return (
    <div
      className="hidden max-w-[42px] flex-wrap items-center justify-center gap-0.5 min-[380px]:flex"
      aria-hidden="true"
    >
      {Array.from({ length: shown }).map((_, idx) => (
        <span
          key={idx}
          className="h-1.5 w-1.5 rounded-full bg-gradient-to-br from-amber-200 to-amber-500 shadow-sm"
        />
      ))}
    </div>
  );
}

export function MangalaGameView({
  publicState,
  privateState,
  currentPlayerId,
  isHost,
  isActionPending,
  onAction,
  onReturnToLobby,
}: MangalaGameViewProps) {
  const remainingMs = useServerCountdown(publicState.serverNow, publicState.phaseEndsAt);
  const [highlightedCell, setHighlightedCell] = useState<number | null>(null);

  // Adım adım taş dağıtım animasyonu (prefers-reduced-motion ise anında son hücre)
  useEffect(() => {
    const move = publicState.lastMove;
    if (!move || move.steps.length === 0) {
      setHighlightedCell(null);
      return;
    }

    const reduced =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (reduced) {
      setHighlightedCell(move.steps[move.steps.length - 1] ?? null);
      const clearTimer = setTimeout(() => setHighlightedCell(null), 900);
      return () => clearTimeout(clearTimer);
    }

    const timers: Array<ReturnType<typeof setTimeout>> = [];
    const stepDelay = Math.max(70, Math.min(140, Math.floor(900 / move.steps.length)));
    move.steps.forEach((cellIdx, idx) => {
      timers.push(
        setTimeout(() => {
          setHighlightedCell(cellIdx);
        }, idx * stepDelay),
      );
    });
    timers.push(
      setTimeout(
        () => {
          setHighlightedCell(null);
        },
        move.steps.length * stepDelay + 550,
      ),
    );

    return () => {
      for (const t of timers) clearTimeout(t);
    };
  }, [publicState.lastMove]);

  if (publicState.phase === 'GAME_OVER') {
    return (
      <PartyGameOverCard
        title="Mangala Maçı Tamamlandı!"
        subtitle={publicState.statusMessage}
        players={publicState.players}
        currentPlayerId={currentPlayerId}
        isHost={isHost}
        isActionPending={isActionPending}
        winnerIds={publicState.winnerIds}
        isDraw={publicState.winnerIds.length > 1}
        onReturnToLobby={onReturnToLobby}
      />
    );
  }

  // Her oyuncu kendi tarafını altta görür (izleyici seat 0'ı altta görür)
  const bottomSeat: 0 | 1 = privateState?.mySeat === 1 ? 1 : 0;
  const topSeat: 0 | 1 = bottomSeat === 0 ? 1 : 0;

  const bottomPlayer =
    publicState.players.find((p) => p.seat === bottomSeat) ?? publicState.players[0]!;
  const topPlayer = publicState.players.find((p) => p.seat === topSeat) ?? publicState.players[1]!;

  // Üst sıra soldan sağa rakibin kuyuları (ters sırada: sağdan sola saat yönünün tersi akışı korur)
  const topBoardIndices = topSeat === 1 ? [12, 11, 10, 9, 8, 7] : [5, 4, 3, 2, 1, 0];
  const topStoreIndex = topSeat === 1 ? 13 : 6;

  // Alt sıra soldan sağa kendi kuyuların (0..5)
  const bottomBoardIndices = bottomSeat === 0 ? [0, 1, 2, 3, 4, 5] : [7, 8, 9, 10, 11, 12];
  const bottomStoreIndex = bottomSeat === 0 ? 6 : 13;

  const isMyTurn = Boolean(privateState?.isMyTurn);
  const legalSet = new Set(publicState.legalLocalPits);

  return (
    <div className="flex flex-col gap-4 pb-8">
      {/* Üst Bilgi Çubuğu */}
      <section className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-amber-400/30 bg-[#081E52]/95 p-3.5 shadow-lg">
        <div className="flex flex-wrap items-center gap-2">
          <span
            className={`rounded-lg px-2.5 py-1 text-xs font-extrabold ${
              isMyTurn ? 'bg-emerald-500/25 text-emerald-200' : 'bg-amber-400/15 text-amber-200'
            }`}
          >
            {isMyTurn ? 'Sıra Sende!' : `Sıra: ${publicState.currentTurnNickname}`}
          </span>
          {publicState.lastMove?.extraTurn ? (
            <span className="inline-flex items-center gap-1 rounded-lg bg-amber-300/20 px-2.5 py-1 text-xs font-extrabold text-amber-200">
              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
              Tekrar Hamle!
            </span>
          ) : null}
        </div>

        {remainingMs !== null ? (
          <div className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-400/25 bg-[#09071a] px-3 py-1 font-mono text-sm font-bold text-amber-300">
            <Clock className="h-3.5 w-3.5" aria-hidden="true" />
            {formatClock(remainingMs)}
          </div>
        ) : null}
      </section>

      {/* Rakip (Üst) Oyuncu */}
      <div className="rounded-2xl border border-white/10 bg-[#130f2b]/90 px-4 py-2.5">
        <PlayerBadge
          playerId={topPlayer.id}
          nickname={topPlayer.nickname}
          isSelf={topPlayer.id === currentPlayerId}
          isConnected={topPlayer.isConnected}
          size="sm"
          subtitle="Rakip Tarafı (Üst Sıra)"
          trailing={
            <span className="rounded-xl bg-amber-400/20 px-3 py-1 font-mono text-sm font-black text-amber-200">
              Hazine: {topPlayer.score}
            </span>
          }
        />
      </div>

      {/* Ahşap Mangala Tahtası */}
      <section
        aria-label="Türk Mangalası Tahtası"
        className="rounded-3xl border-2 border-amber-500/40 bg-gradient-to-b from-[#3c2415] via-[#2e1b0f] to-[#231309] p-2 shadow-2xl sm:p-5"
      >
        <div className="grid grid-cols-[40px_1fr_40px] items-stretch gap-1 sm:grid-cols-[72px_1fr_72px] sm:gap-3">
          {/* Sol: Rakip Hazinesi */}
          <div
            role="group"
            aria-label={`${topPlayer.nickname} hazinesi: ${publicState.board[topStoreIndex]} taş`}
            className={`flex flex-col items-center justify-center gap-1 rounded-xl border-2 px-0.5 py-2 transition sm:gap-1.5 sm:rounded-2xl sm:px-1 sm:py-3 ${
              highlightedCell === topStoreIndex
                ? 'border-amber-300 bg-amber-400/25 shadow-lg shadow-amber-400/30'
                : 'border-amber-700/60 bg-black/35'
            }`}
          >
            <span className="text-[9px] font-bold uppercase text-amber-200/75 sm:text-[10px]">
              Rakip
            </span>
            <span className="font-display text-lg font-black text-amber-200 sm:text-3xl">
              {publicState.board[topStoreIndex]}
            </span>
          </div>

          {/* Orta: 2 Sıra × 6 Kuyu */}
          <div className="flex min-w-0 flex-col gap-1.5 sm:gap-3">
            {/* Üst Sıra (Rakip Kuyuları — dokunulamaz) */}
            <div className="grid grid-cols-6 gap-1 sm:gap-2">
              {topBoardIndices.map((boardIdx, colIdx) => {
                const count = publicState.board[boardIdx] ?? 0;
                const isHighlighted = highlightedCell === boardIdx;
                return (
                  <div
                    key={boardIdx}
                    role="group"
                    aria-label={`Rakip kuyu ${colIdx + 1}: ${count} taş`}
                    className={`flex min-h-[56px] flex-col items-center justify-center gap-0.5 rounded-xl border px-0.5 py-1 transition sm:min-h-[76px] sm:gap-1 sm:rounded-2xl sm:px-1 sm:py-1.5 ${
                      isHighlighted
                        ? 'border-amber-300 bg-amber-400/30 scale-105'
                        : 'border-amber-800/70 bg-black/35'
                    }`}
                  >
                    <span className="font-mono text-sm font-black text-amber-100 sm:text-lg">
                      {count}
                    </span>
                    {renderStoneDots(count)}
                  </div>
                );
              })}
            </div>

            {/* Alt Sıra (Kendi Kuyuların — etkileşimli) */}
            <div className="grid grid-cols-6 gap-1 sm:gap-2">
              {bottomBoardIndices.map((boardIdx, localIdx) => {
                const count = publicState.board[boardIdx] ?? 0;
                const isPlayable = isMyTurn && legalSet.has(localIdx) && !isActionPending;
                const isHighlighted = highlightedCell === boardIdx;

                return (
                  <button
                    key={boardIdx}
                    type="button"
                    disabled={!isPlayable}
                    aria-label={`Kendi kuyu ${localIdx + 1}: ${count} taş`}
                    onClick={() => void onAction({ type: 'SOW', pitIndex: localIdx })}
                    className={`flex min-h-[60px] flex-col items-center justify-center gap-0.5 rounded-xl border-2 px-0.5 py-1 transition focus:outline-none focus:ring-2 focus:ring-amber-300 sm:min-h-[80px] sm:gap-1 sm:rounded-2xl sm:px-1 sm:py-1.5 ${
                      isHighlighted
                        ? 'border-amber-200 bg-amber-400/35 scale-105'
                        : isPlayable
                          ? 'cursor-pointer border-emerald-400/70 bg-emerald-950/50 hover:border-amber-300 hover:bg-amber-500/20 active:scale-95'
                          : 'cursor-not-allowed border-amber-900/60 bg-black/30 opacity-65'
                    }`}
                  >
                    <span className="font-mono text-sm font-black text-white sm:text-lg">
                      {count}
                    </span>
                    {renderStoneDots(count)}
                    <span className="text-[9px] font-bold text-amber-200/70">{localIdx + 1}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Sağ: Kendi Hazinen */}
          <div
            role="group"
            aria-label={`${bottomPlayer.nickname} hazinesi: ${publicState.board[bottomStoreIndex]} taş`}
            className={`flex flex-col items-center justify-center gap-1 rounded-xl border-2 px-0.5 py-2 transition sm:gap-1.5 sm:rounded-2xl sm:px-1 sm:py-3 ${
              highlightedCell === bottomStoreIndex
                ? 'border-emerald-300 bg-emerald-500/30 shadow-lg shadow-emerald-400/30'
                : 'border-emerald-500/50 bg-emerald-950/45'
            }`}
          >
            <span className="text-[9px] font-bold uppercase text-emerald-200 sm:text-[10px]">
              Hazine
            </span>
            <span className="font-display text-lg font-black text-emerald-200 sm:text-3xl">
              {publicState.board[bottomStoreIndex]}
            </span>
          </div>
        </div>
      </section>

      {/* Alt (Kendi) Oyuncu + Durum */}
      <div className="rounded-2xl border border-emerald-400/25 bg-[#130f2b]/90 px-4 py-2.5">
        <PlayerBadge
          playerId={bottomPlayer.id}
          nickname={bottomPlayer.nickname}
          isSelf={bottomPlayer.id === currentPlayerId}
          isConnected={bottomPlayer.isConnected}
          size="sm"
          subtitle={publicState.statusMessage ?? 'Senin Tarafın (Alt Sıra)'}
          trailing={
            <span className="rounded-xl bg-emerald-500/20 px-3 py-1 font-mono text-sm font-black text-emerald-200">
              Hazine: {bottomPlayer.score}
            </span>
          }
        />
      </div>
    </div>
  );
}
