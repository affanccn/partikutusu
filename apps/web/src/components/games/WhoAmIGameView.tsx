'use client';

import type { WhoAmIGamePrivateState, WhoAmIGamePublicState } from '@parti/shared';
import { Check, Clock, EyeOff, HelpCircle, Send, SkipForward, Skull, Sparkles } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { PlayerBadge } from '../PlayerBadge';
import { formatClock, formatScore, PartyGameOverCard, useServerCountdown } from './partyGameUi';

interface WhoAmIGameViewProps {
  publicState: WhoAmIGamePublicState;
  privateState: WhoAmIGamePrivateState | null;
  currentPlayerId: string;
  isHost: boolean;
  isActionPending: boolean;
  onAction: (action: unknown) => Promise<void>;
  onReturnToLobby: () => Promise<void>;
}

export function WhoAmIGameView({
  publicState,
  privateState,
  currentPlayerId,
  isHost,
  isActionPending,
  onAction,
  onReturnToLobby,
}: WhoAmIGameViewProps) {
  const [guessInput, setGuessInput] = useState('');
  const remainingMs = useServerCountdown(publicState.serverNow, publicState.phaseEndsAt);

  useEffect(() => {
    setGuessInput('');
  }, [publicState.currentTurnPlayerId]);

  if (publicState.phase === 'GAME_OVER') {
    return (
      <div className="flex flex-col gap-4 pb-8">
        <PartyGameOverCard
          title="Kimim Ben? Bitti!"
          subtitle={publicState.statusMessage}
          players={publicState.players}
          currentPlayerId={currentPlayerId}
          isHost={isHost}
          isActionPending={isActionPending}
          onReturnToLobby={onReturnToLobby}
        />

        <section className="flex flex-col gap-2 rounded-2xl border border-indigo-400/25 bg-[#120e2e]/95 p-4">
          <h3 className="text-xs font-extrabold uppercase tracking-wider text-amber-300">
            Herkesin Karakteri
          </h3>
          <div className="grid gap-2 sm:grid-cols-2">
            {publicState.players.map((p) => (
              <div
                key={p.id}
                className="flex items-center justify-between rounded-xl border border-indigo-400/15 bg-[#0b0820]/85 px-3 py-2 text-xs"
              >
                <PlayerBadge
                  playerId={p.id}
                  nickname={p.nickname}
                  isSelf={p.id === currentPlayerId}
                  size="xs"
                  className="min-w-0 flex-1"
                />
                <span className="font-extrabold text-amber-200">{p.revealedCharacter ?? '—'}</span>
              </div>
            ))}
          </div>
        </section>
      </div>
    );
  }

  const isMyTurn = publicState.currentTurnPlayerId === currentPlayerId;
  const activePlayer = publicState.players.find((p) => p.id === publicState.currentTurnPlayerId);
  const mySolved = privateState?.solvedRank !== null && privateState?.solvedRank !== undefined;
  const myEliminated = Boolean(privateState?.isEliminated);

  const handleSubmitGuess = (event: FormEvent) => {
    event.preventDefault();
    if (!guessInput.trim() || !isMyTurn) return;
    void onAction({ type: 'SUBMIT_GUESS', text: guessInput.trim() });
    setGuessInput('');
  };

  return (
    <div className="flex flex-col gap-4 pb-8">
      {/* Üst Bilgi Çubuğu */}
      <section className="flex items-center justify-between gap-2 rounded-2xl border border-amber-400/25 bg-[#120e2e]/95 p-3.5 shadow-lg">
        <div className="flex items-center gap-2">
          <span className="rounded-lg bg-amber-500/20 px-2.5 py-1 text-xs font-bold text-amber-200">
            Sıra: {activePlayer?.nickname ?? '—'}
          </span>
          {privateState ? (
            <span className="rounded-lg bg-white/10 px-2.5 py-1 text-xs font-semibold text-indigo-100">
              Yanlış: {privateState.wrongGuesses}/{publicState.maxWrongGuesses}
            </span>
          ) : null}
        </div>

        {remainingMs !== null ? (
          <div className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-400/25 bg-[#09071a] px-3 py-1 font-mono text-sm font-bold text-amber-300">
            <Clock className="h-3.5 w-3.5" />
            {formatClock(remainingMs)}
          </div>
        ) : null}
      </section>

      {/* Kendi Alnındaki Kart */}
      <section
        className={`flex flex-col items-center gap-1.5 rounded-2xl border p-5 text-center shadow-xl ${
          mySolved
            ? 'border-emerald-400/50 bg-emerald-500/15'
            : myEliminated
              ? 'border-rose-400/50 bg-rose-500/15'
              : 'border-amber-400/40 bg-gradient-to-br from-amber-500/15 via-[#17123c] to-[#120e2e]'
        }`}
      >
        <div className="flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-amber-300">
          {mySolved ? (
            <>
              <Sparkles className="h-4 w-4 text-emerald-300" />
              <span>Karakterini Buldun! (#{privateState?.solvedRank})</span>
            </>
          ) : myEliminated ? (
            <>
              <Skull className="h-4 w-4 text-rose-300" />
              <span>Tahmin Hakkın Doldu</span>
            </>
          ) : (
            <>
              <EyeOff className="h-4 w-4 text-amber-300" />
              <span>Alnındaki Gizli Kart</span>
            </>
          )}
        </div>

        <p className="font-display text-3xl font-black text-white">
          {privateState?.myRevealedCharacter ?? '???'}
        </p>
        <span className="rounded-full bg-black/30 px-3 py-0.5 text-xs font-bold text-indigo-200">
          Kategori: {privateState?.myCategory ?? '—'}
        </span>
      </section>

      {/* Diğer Oyuncuların Alın Kartları */}
      <section className="flex flex-col gap-2.5">
        <h3 className="flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-indigo-200/80">
          <HelpCircle className="h-3.5 w-3.5 text-amber-300" />
          Diğer Oyuncuların Kartları (Evet / Hayır Sorularını Bunlara Göre Yanıtla)
        </h3>
        <div className="grid gap-2.5 sm:grid-cols-2">
          {publicState.players
            .filter((p) => p.id !== currentPlayerId)
            .map((p) => {
              const otherCard = privateState?.otherCharactersByPlayerId[p.id];
              const isTurn = publicState.currentTurnPlayerId === p.id;
              return (
                <div
                  key={p.id}
                  className={`flex flex-col gap-1 rounded-2xl border p-3.5 transition ${
                    isTurn
                      ? 'border-amber-400/70 bg-amber-500/10 shadow-md shadow-amber-500/15'
                      : 'border-indigo-400/20 bg-[#120e2e]/95'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-bold text-indigo-200">
                      {p.nickname} {isTurn ? '• Sırada' : ''}
                    </span>
                    <span className="font-mono font-bold text-emerald-300">
                      {formatScore(p.score)}p
                    </span>
                  </div>
                  <p className="font-display text-lg font-black text-white">
                    {otherCard?.name ?? p.revealedCharacter ?? 'Gizli'}
                  </p>
                  <span className="text-[11px] font-semibold text-indigo-300/75">
                    {otherCard?.category ?? p.category}
                  </span>
                </div>
              );
            })}
        </div>
      </section>

      {/* Sıradaki Oyuncunun Tahmin Formu */}
      {isMyTurn ? (
        <section className="flex flex-col gap-2.5 rounded-2xl border border-amber-400/35 bg-[#16123b] p-4">
          <p className="text-xs font-bold text-amber-200">
            Sesli olarak &ldquo;Evet / Hayır&rdquo; soruları sor! Hazır olduğunda karakterini tahmin
            et veya sıranı geçir.
          </p>
          <form onSubmit={handleSubmitGuess} className="flex gap-2">
            <input
              type="text"
              enterKeyHint="send"
              value={guessInput}
              maxLength={50}
              disabled={isActionPending}
              onChange={(e) => setGuessInput(e.target.value)}
              placeholder="Ben kimim? (ör. Atatürk)"
              className="h-12 min-w-0 flex-1 rounded-xl border border-amber-400/35 bg-[#09071a] px-3.5 text-base font-bold text-white outline-none focus:border-amber-400"
            />
            <button
              type="submit"
              disabled={isActionPending || !guessInput.trim()}
              className="inline-flex h-12 shrink-0 items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-amber-400 to-orange-500 px-4 text-sm font-extrabold text-slate-950 disabled:opacity-45"
            >
              <Send className="h-4 w-4" />
              Tahmin Et
            </button>
          </form>
          <button
            type="button"
            disabled={isActionPending}
            onClick={() => void onAction({ type: 'END_TURN' })}
            className="inline-flex min-h-11 w-full items-center justify-center gap-1.5 rounded-xl border border-indigo-300/25 bg-white/5 text-xs font-bold text-indigo-100 hover:bg-white/10 disabled:opacity-45"
          >
            <SkipForward className="h-3.5 w-3.5" />
            Sırayı Sonraki Oyuncuya Geç
          </button>
        </section>
      ) : null}

      {/* Host Sözlü Onay Düğmesi */}
      {isHost && publicState.currentTurnPlayerId ? (
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            disabled={isActionPending}
            onClick={() => void onAction({ type: 'HOST_APPROVE_GUESS' })}
            className="inline-flex h-11 flex-1 items-center justify-center gap-1.5 rounded-xl border border-emerald-400/45 bg-emerald-500/15 px-4 text-xs font-extrabold text-emerald-200 hover:bg-emerald-500/25 disabled:opacity-45"
          >
            <Check className="h-4 w-4" />
            Host: {activePlayer?.nickname} Sözlü Bildi (Onayla)
          </button>
          {!isMyTurn ? (
            <button
              type="button"
              disabled={isActionPending}
              onClick={() => void onAction({ type: 'END_TURN' })}
              className="inline-flex h-11 items-center justify-center gap-1.5 rounded-xl border border-indigo-300/25 bg-white/5 px-4 text-xs font-bold text-indigo-100 hover:bg-white/10 disabled:opacity-45"
            >
              <SkipForward className="h-3.5 w-3.5" />
              Sırayı Geç
            </button>
          ) : null}
        </div>
      ) : null}

      {/* Olay Günlüğü */}
      {publicState.recentLog.length > 0 ? (
        <section className="flex flex-col gap-1.5 rounded-2xl border border-indigo-400/15 bg-[#0e0a26]/90 p-3.5">
          <span className="text-[11px] font-bold uppercase tracking-wider text-indigo-200/70">
            Son Hamleler
          </span>
          <ul className="flex flex-col gap-1 text-xs text-indigo-100/85">
            {publicState.recentLog
              .slice(-4)
              .reverse()
              .map((entry) => (
                <li key={entry.id}>• {entry.text}</li>
              ))}
          </ul>
        </section>
      ) : null}
    </div>
  );
}
