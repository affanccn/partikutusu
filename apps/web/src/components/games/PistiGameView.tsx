'use client';

import type { PistiCard, PistiPrivateState, PistiPublicState, PistiSuit } from '@parti/shared';
import { ArrowRight, Clock, Layers, Sparkles } from 'lucide-react';
import { PlayerBadge } from '../PlayerBadge';
import { formatClock, PartyGameOverCard, useServerCountdown } from './partyGameUi';

interface PistiGameViewProps {
  publicState: PistiPublicState;
  privateState: PistiPrivateState | null;
  currentPlayerId: string;
  isHost: boolean;
  isActionPending: boolean;
  onAction: (action: unknown) => Promise<void>;
  onReturnToLobby: () => Promise<void>;
}

const SUIT_SYMBOLS: Record<PistiSuit, { symbol: string; colorClass: string; label: string }> = {
  spades: { symbol: '♠', colorClass: 'text-slate-900', label: 'Maça' },
  clubs: { symbol: '♣', colorClass: 'text-slate-900', label: 'Sinek' },
  hearts: { symbol: '♥', colorClass: 'text-rose-600', label: 'Kupa' },
  diamonds: { symbol: '♦', colorClass: 'text-rose-600', label: 'Karo' },
};

function PlayingCardVisual({
  card,
  size = 'md',
}: {
  card: PistiCard;
  size?: 'sm' | 'md' | 'lg';
}) {
  const meta = SUIT_SYMBOLS[card.suit];
  const dims =
    size === 'sm'
      ? 'h-14 w-10 text-xs rounded-lg'
      : size === 'lg'
        ? 'h-32 w-24 text-2xl rounded-2xl'
        : 'h-24 w-16 sm:h-28 sm:w-20 text-lg rounded-xl';

  return (
    <div
      className={`flex flex-col items-center justify-between border-2 border-slate-200 bg-white p-1.5 font-black shadow-lg ${dims} ${meta.colorClass}`}
      aria-label={`${meta.label} ${card.rank}`}
    >
      <span className="self-start leading-none">{card.rank}</span>
      <span className={size === 'lg' ? 'text-4xl leading-none' : 'text-2xl leading-none'}>
        {meta.symbol}
      </span>
      <span className="self-end rotate-180 leading-none">{card.rank}</span>
    </div>
  );
}

export function PistiGameView({
  publicState,
  privateState,
  currentPlayerId,
  isHost,
  isActionPending,
  onAction,
  onReturnToLobby,
}: PistiGameViewProps) {
  const remainingMs = useServerCountdown(publicState.serverNow, publicState.phaseEndsAt);

  if (publicState.phase === 'GAME_OVER') {
    return (
      <PartyGameOverCard
        title="Pişti Tamamlandı!"
        subtitle={publicState.statusMessage}
        players={publicState.players}
        currentPlayerId={currentPlayerId}
        isHost={isHost}
        isActionPending={isActionPending}
        onReturnToLobby={onReturnToLobby}
      />
    );
  }

  const isMyTurn = Boolean(privateState?.isMyTurn) && publicState.phase === 'PLAYING';
  const showPistiBanner =
    publicState.lastEvent &&
    (publicState.lastEvent.kind === 'pisti' || publicState.lastEvent.kind === 'vale_pisti');

  return (
    <div className="flex flex-col gap-4 pb-8">
      {/* Üst Bilgi Çubuğu */}
      <section className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-emerald-400/25 bg-[#120e2e]/95 p-3.5 shadow-lg">
        <div className="flex flex-wrap items-center gap-2">
          <span className="rounded-lg bg-emerald-500/20 px-2.5 py-1 text-xs font-extrabold text-emerald-200">
            El {publicState.handIndex + 1}/{publicState.totalHands}
          </span>
          <span className="rounded-lg bg-white/10 px-2.5 py-1 text-xs font-bold text-slate-200">
            Deste: {publicState.deckRemaining} kart
          </span>
          <span className="rounded-lg bg-amber-400/15 px-2.5 py-1 text-xs font-extrabold text-amber-200">
            Sıra: {publicState.currentTurnNickname}
          </span>
        </div>

        {remainingMs !== null ? (
          <div className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-400/25 bg-[#09071a] px-3 py-1 font-mono text-sm font-bold text-amber-300">
            <Clock className="h-3.5 w-3.5" aria-hidden="true" />
            {formatClock(remainingMs)}
          </div>
        ) : null}
      </section>

      {/* Oyuncular & Alınan Kart Sayıları */}
      <section className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {publicState.players.map((p) => {
          const isTurn = p.id === publicState.currentTurnPlayerId && publicState.phase === 'PLAYING';
          return (
            <div
              key={p.id}
              className={`flex flex-col gap-1.5 rounded-xl border p-2.5 text-xs ${
                isTurn
                  ? 'border-amber-300 bg-amber-400/15'
                  : 'border-white/10 bg-[#0e0b22]/90'
              }`}
            >
              <PlayerBadge
                playerId={p.id}
                nickname={p.nickname}
                isSelf={p.id === currentPlayerId}
                isConnected={p.isConnected}
                size="xs"
                trailing={<span className="font-mono font-black text-amber-300">{p.score}p</span>}
              />
              <div className="flex items-center justify-between text-[11px] text-slate-300">
                <span className="inline-flex items-center gap-1">
                  <Layers className="h-3 w-3" aria-hidden="true" />
                  El: {p.handCount}
                </span>
                <span>Alınan: {p.capturedCount}</span>
              </div>
            </div>
          );
        })}
      </section>

      {/* El Sonucu */}
      {publicState.phase === 'HAND_RESULT' && publicState.handResult ? (
        <section className="flex flex-col gap-4 rounded-2xl border border-amber-400/40 bg-[#141030]/95 p-5 shadow-xl">
          <div className="text-center">
            <h2 className="font-display text-xl font-black text-amber-300">
              {publicState.handResult.handIndex + 1}. El Puan Özeti
            </h2>
            <p className="mt-1 text-xs text-slate-300">
              Masada kapalı başlayan 3 kart ve toplanan puanlar açıldı:
            </p>
          </div>

          {publicState.handResult.revealedHiddenCards.length > 0 ? (
            <div className="flex flex-wrap items-center justify-center gap-2 rounded-xl border border-white/10 bg-black/30 p-3">
              <span className="text-[11px] font-bold text-slate-300">Kapalı 3 Kart:</span>
              {publicState.handResult.revealedHiddenCards.map((card) => (
                <PlayingCardVisual key={card.id} card={card} size="sm" />
              ))}
            </div>
          ) : null}

          <ul className="flex flex-col gap-2">
            {publicState.handResult.breakdowns.map((row) => (
              <li
                key={row.playerId}
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/10 bg-[#0b0820]/90 px-3.5 py-2.5 text-xs"
              >
                <PlayerBadge
                  playerId={row.playerId}
                  nickname={row.nickname}
                  isSelf={row.playerId === currentPlayerId}
                  size="xs"
                  subtitle={`Kart: ${row.capturedCount} (${row.cardPoints}p) • Pişti: ${row.pistiPoints}p${row.majorityBonus > 0 ? ' • Çoğunluk: +3p' : ''}`}
                />
                <div className="text-right">
                  <span className="font-mono text-sm font-black text-emerald-300">
                    +{row.handTotal}p
                  </span>
                  <div className="text-[11px] text-slate-400">Toplam: {row.cumulativeScore}p</div>
                </div>
              </li>
            ))}
          </ul>

          {isHost ? (
            <button
              type="button"
              disabled={isActionPending}
              onClick={() => void onAction({ type: 'NEXT_HAND' })}
              className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-amber-400 font-extrabold text-slate-950 transition hover:bg-amber-300 disabled:opacity-50"
            >
              Sonraki Ele Geç
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </button>
          ) : null}
        </section>
      ) : (
        <>
          {/* Yeşil Masa Alanı */}
          <section className="relative flex flex-col items-center justify-center gap-3 rounded-3xl border border-emerald-400/35 bg-gradient-to-br from-emerald-950 via-[#0e2a24] to-[#0a1d1f] p-6 shadow-2xl">
            {showPistiBanner && publicState.lastEvent ? (
              <div
                role="status"
                className="inline-flex items-center gap-1.5 rounded-full border border-amber-300 bg-amber-400/25 px-4 py-1.5 text-sm font-black text-amber-200 shadow-lg motion-safe:animate-bounce"
              >
                <Sparkles className="h-4 w-4" aria-hidden="true" />
                {publicState.lastEvent.nickname}: {publicState.lastEvent.pointsBanner}
              </div>
            ) : null}

            <div className="flex items-center justify-center gap-5">
              <div className="relative flex items-center justify-center">
                {publicState.tableTopCard ? (
                  <PlayingCardVisual card={publicState.tableTopCard} size="lg" />
                ) : (
                  <div className="flex h-32 w-24 items-center justify-center rounded-2xl border-2 border-dashed border-emerald-400/40 bg-black/20 text-center text-xs font-bold text-emerald-200/70">
                    Masa Boş
                  </div>
                )}
              </div>

              <div className="flex flex-col gap-1 text-left text-xs">
                <span className="font-extrabold text-emerald-200">
                  Masadaki Yığın: {publicState.tablePileCount} kart
                </span>
                {publicState.hiddenBottomCount > 0 ? (
                  <span className="text-[11px] text-emerald-300/80">
                    Altta {publicState.hiddenBottomCount} kapalı kart var
                  </span>
                ) : null}
                {publicState.statusMessage ? (
                  <span className="mt-1 text-[11px] font-semibold text-slate-200">
                    {publicState.statusMessage}
                  </span>
                ) : null}
              </div>
            </div>
          </section>

          {/* Oyuncunun Eli */}
          <section className="flex flex-col gap-3 rounded-2xl border border-white/15 bg-[#120e2e]/95 p-4">
            <div className="flex items-center justify-between text-xs">
              <span className="font-extrabold text-white">
                {isMyTurn ? 'Sıra Sende! Bir Kart Seç' : 'Elin'}
              </span>
              <span className="text-slate-400">
                Aynı değer veya Vale (J) yığını alır
              </span>
            </div>

            <div className="flex flex-wrap items-center justify-center gap-2.5">
              {(privateState?.hand ?? []).map((card) => (
                <button
                  key={card.id}
                  type="button"
                  disabled={!isMyTurn || isActionPending}
                  onClick={() => void onAction({ type: 'PLAY_CARD', cardId: card.id })}
                  className={`rounded-xl p-1 transition focus:outline-none focus:ring-2 focus:ring-amber-300 ${
                    isMyTurn
                      ? 'cursor-pointer hover:-translate-y-2 active:scale-95'
                      : 'cursor-not-allowed opacity-70'
                  }`}
                >
                  <PlayingCardVisual card={card} size="md" />
                </button>
              ))}
              {privateState && privateState.hand.length === 0 ? (
                <p className="py-4 text-xs text-slate-400">Yeni kartlar dağıtılıyor…</p>
              ) : null}
            </div>
          </section>
        </>
      )}
    </div>
  );
}
