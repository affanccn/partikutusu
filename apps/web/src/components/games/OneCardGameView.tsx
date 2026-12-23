'use client';

import {
  ONE_CARD_COLORS,
  type OneCard,
  type OneCardColor,
  type OneCardGamePrivateState,
  type OneCardGamePublicState,
  type OneCardSuit,
} from '@parti/shared';
import { AlertCircle, ArrowRight, Clock, Layers, Megaphone, Plus, SkipForward } from 'lucide-react';
import { useEffect, useState } from 'react';
import { PlayerBadge } from '../PlayerBadge';
import { formatClock, PartyGameOverCard, useServerCountdown } from './partyGameUi';

interface OneCardGameViewProps {
  publicState: OneCardGamePublicState;
  privateState: OneCardGamePrivateState | null;
  currentPlayerId: string;
  isHost: boolean;
  isActionPending: boolean;
  onAction: (action: unknown) => Promise<void>;
  onReturnToLobby: () => Promise<void>;
}

const SUIT_CLASSES: Record<OneCardSuit, string> = {
  red: 'border-rose-400 bg-rose-600 text-white',
  yellow: 'border-amber-300 bg-amber-400 text-slate-950',
  green: 'border-emerald-400 bg-emerald-600 text-white',
  blue: 'border-sky-400 bg-sky-600 text-white',
  wild: 'border-fuchsia-400 bg-gradient-to-br from-rose-500 via-amber-400 to-sky-500 text-slate-950',
};

const COLOR_LABELS: Record<OneCardColor, string> = {
  red: 'Kırmızı',
  yellow: 'Sarı',
  green: 'Yeşil',
  blue: 'Mavi',
};

function formatCardLabel(card: OneCard): string {
  switch (card.value) {
    case 'skip':
      return 'Atla';
    case 'reverse':
      return 'Yön';
    case 'draw2':
      return '+2';
    case 'wild':
      return 'Renk';
    case 'wild4':
      return '+4';
    default:
      return card.value;
  }
}

export function OneCardGameView({
  publicState,
  privateState,
  currentPlayerId,
  isHost,
  isActionPending,
  onAction,
  onReturnToLobby,
}: OneCardGameViewProps) {
  const [pendingWildCardId, setPendingWildCardId] = useState<string | null>(null);
  const remainingMs = useServerCountdown(publicState.serverNow, publicState.phaseEndsAt);

  useEffect(() => {
    setPendingWildCardId(null);
  }, [
    publicState.currentTurnPlayerId,
    publicState.phase,
    publicState.handIndex,
    privateState?.hasDrawnThisTurn,
  ]);

  if (publicState.phase === 'GAME_OVER') {
    return (
      <PartyGameOverCard
        title="Tek Kart Bitti!"
        subtitle={publicState.statusMessage}
        players={publicState.players}
        currentPlayerId={currentPlayerId}
        isHost={isHost}
        isActionPending={isActionPending}
        onReturnToLobby={onReturnToLobby}
      />
    );
  }

  const playableSet = new Set(privateState?.playableCardIds ?? []);
  const catchablePlayer = publicState.catchablePlayerId
    ? publicState.players.find((p) => p.id === publicState.catchablePlayerId)
    : null;

  const handleCardClick = (card: OneCard) => {
    if (!privateState?.isMyTurn || !playableSet.has(card.id) || isActionPending) {
      return;
    }
    if (card.color === 'wild') {
      setPendingWildCardId(card.id);
      return;
    }
    void onAction({ type: 'PLAY_CARD', cardId: card.id });
  };

  return (
    <div className="flex flex-col gap-4 pb-8">
      <section className="flex items-center justify-between gap-2 rounded-2xl border border-indigo-400/25 bg-[#081E52]/95 p-3.5 shadow-lg">
        <div className="flex items-center gap-2">
          <span className="rounded-lg bg-violet-500/20 px-2.5 py-1 text-xs font-bold text-violet-200">
            El {publicState.handIndex + 1}/{publicState.totalHands}
          </span>
          <span className="rounded-lg bg-white/10 px-2.5 py-1 text-xs font-semibold text-slate-200">
            Sıra: {publicState.currentTurnNickname}
          </span>
        </div>

        {remainingMs !== null ? (
          <div className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-400/25 bg-[#09071a] px-3 py-1 font-mono text-sm font-bold text-amber-300">
            <Clock className="h-3.5 w-3.5" />
            {formatClock(remainingMs)}
          </div>
        ) : null}
      </section>

      {/* Rakipler ve Kart Sayıları */}
      <section className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {publicState.players.map((p) => {
          const isTurn =
            p.id === publicState.currentTurnPlayerId && publicState.phase === 'PLAYING';
          return (
            <div
              key={p.id}
              className={`flex flex-col gap-1 rounded-xl border p-2.5 text-xs ${
                isTurn ? 'border-amber-400 bg-amber-500/15' : 'border-indigo-400/15 bg-[#05143B]/85'
              }`}
            >
              <PlayerBadge
                playerId={p.id}
                nickname={p.nickname}
                isSelf={p.id === currentPlayerId}
                size="xs"
                trailing={
                  <span className="font-mono font-extrabold text-amber-300">{p.score}p</span>
                }
              />
              <div className="flex items-center justify-between text-[11px] text-indigo-200/80">
                <span className="inline-flex items-center gap-1">
                  <Layers className="h-3 w-3" />
                  {p.handCount} kart
                </span>
                {p.hasCalledOneCard ? (
                  <span className="rounded bg-emerald-500/20 px-1.5 py-0.5 text-[10px] font-bold text-emerald-300">
                    Tek Kart!
                  </span>
                ) : null}
              </div>
            </div>
          );
        })}
      </section>

      {publicState.phase === 'HAND_RESULT' && publicState.handResult ? (
        <section className="flex flex-col gap-3 rounded-2xl border border-amber-400/40 bg-[#081E52]/95 p-5 text-center">
          <h2 className="text-lg font-black text-amber-300">
            {publicState.handResult.winnerNickname} eli kazandı (+
            {publicState.handResult.pointsEarned} puan)!
          </h2>
          <p className="text-xs text-indigo-200/80">
            Diğer oyuncuların elinde kalan kartların toplamı kazananın hanesine eklendi.
          </p>
          {isHost ? (
            <button
              type="button"
              disabled={isActionPending}
              onClick={() => void onAction({ type: 'NEXT_HAND' })}
              className="mt-1 inline-flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-amber-400 font-extrabold text-slate-950 transition hover:bg-amber-300 disabled:opacity-50"
            >
              Sonraki Ele Geç
              <ArrowRight className="h-4 w-4" />
            </button>
          ) : null}
        </section>
      ) : null}

      {publicState.phase === 'PLAYING' ? (
        <>
          {/* Yakalama Uyarı Butonu */}
          {catchablePlayer && catchablePlayer.id !== currentPlayerId ? (
            <button
              type="button"
              disabled={isActionPending}
              onClick={() =>
                void onAction({ type: 'CATCH_ONE_CARD', targetPlayerId: catchablePlayer.id })
              }
              className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-rose-500 font-extrabold text-white shadow-lg transition hover:bg-rose-400"
            >
              <AlertCircle className="h-5 w-5" />
              {catchablePlayer.nickname} “Tek Kart” Demedi! Yakala (+2 Ceza)
            </button>
          ) : null}

          {/* Masa Ortası */}
          <section className="flex items-center justify-center gap-6 rounded-2xl border border-indigo-400/25 bg-[#081E52]/95 p-5 shadow-xl">
            <div className="flex flex-col items-center gap-1.5">
              <div
                className={`flex h-28 w-20 items-center justify-center rounded-2xl border-4 text-2xl font-black shadow-lg ${SUIT_CLASSES[publicState.topCard.color]}`}
              >
                {formatCardLabel(publicState.topCard)}
              </div>
              <span className="text-[11px] font-bold text-indigo-200">
                Aktif Renk: <strong>{COLOR_LABELS[publicState.activeColor]}</strong>
              </span>
            </div>

            <div className="flex flex-col gap-2">
              <button
                type="button"
                disabled={
                  !privateState?.isMyTurn || privateState.hasDrawnThisTurn || isActionPending
                }
                onClick={() => void onAction({ type: 'DRAW_CARD' })}
                className="inline-flex h-12 items-center justify-center gap-2 rounded-xl border border-indigo-400/35 bg-[#05143B] px-4 text-xs font-extrabold text-white transition hover:border-amber-400 disabled:opacity-40"
              >
                <Plus className="h-4 w-4 text-amber-300" />
                Kart Çek ({publicState.drawPileCount})
              </button>

              {privateState?.isMyTurn && privateState.hasDrawnThisTurn ? (
                <button
                  type="button"
                  disabled={isActionPending}
                  onClick={() => void onAction({ type: 'PASS_TURN' })}
                  className="inline-flex h-11 items-center justify-center gap-2 rounded-xl border border-amber-400/40 bg-amber-500/20 px-4 text-xs font-extrabold text-amber-200"
                >
                  <SkipForward className="h-4 w-4" />
                  Pas Geç
                </button>
              ) : null}

              {privateState?.canCallOneCard ? (
                <button
                  type="button"
                  disabled={isActionPending}
                  onClick={() => void onAction({ type: 'CALL_ONE_CARD' })}
                  className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-emerald-500 px-4 text-xs font-black text-slate-950 shadow-lg"
                >
                  <Megaphone className="h-4 w-4" />
                  Tek Kart!
                </button>
              ) : null}
            </div>
          </section>

          {/* Renk Seçici (Joker oynandıysa) */}
          {pendingWildCardId ? (
            <section className="flex flex-col gap-2 rounded-2xl border border-amber-400/50 bg-[#1a1342] p-4">
              <span className="text-center text-xs font-extrabold text-amber-200">
                Joker için renk seç:
              </span>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                {ONE_CARD_COLORS.map((c) => (
                  <button
                    key={c}
                    type="button"
                    disabled={isActionPending || !privateState?.isMyTurn}
                    onClick={() => {
                      const cardId = pendingWildCardId;
                      setPendingWildCardId(null);
                      void onAction({ type: 'PLAY_CARD', cardId, chosenColor: c });
                    }}
                    className={`h-12 rounded-xl border-2 text-xs font-black disabled:opacity-45 ${SUIT_CLASSES[c]}`}
                  >
                    {COLOR_LABELS[c]}
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={() => setPendingWildCardId(null)}
                className="h-11 text-xs font-semibold text-indigo-200/75 underline"
              >
                Vazgeç
              </button>
            </section>
          ) : null}

          {/* Oyuncunun Kendi Eli */}
          <section className="flex flex-col gap-2 rounded-2xl border border-indigo-400/25 bg-[#081E52]/95 p-4">
            <span className="text-xs font-bold text-indigo-200">
              Senin Elin ({privateState?.hand.length ?? 0} kart)
              {privateState?.isMyTurn ? ' — Sıra sende, oynanabilir kartlar parlak!' : ''}
            </span>
            <div className="flex snap-x gap-2.5 overflow-x-auto pb-2 pt-1 sm:flex-wrap sm:overflow-visible">
              {(privateState?.hand ?? []).map((card) => {
                const isPlayable = Boolean(privateState?.isMyTurn && playableSet.has(card.id));
                return (
                  <button
                    key={card.id}
                    type="button"
                    disabled={!isPlayable || isActionPending}
                    onClick={() => handleCardClick(card)}
                    className={`flex h-24 w-16 shrink-0 snap-start items-center justify-center rounded-xl border-2 text-base font-black transition ${
                      SUIT_CLASSES[card.color]
                    } ${
                      isPlayable
                        ? '-translate-y-1 ring-2 ring-white shadow-lg hover:scale-105'
                        : 'opacity-45'
                    }`}
                  >
                    {formatCardLabel(card)}
                  </button>
                );
              })}
            </div>
          </section>
        </>
      ) : null}
    </div>
  );
}
