'use client';

import type { BombGamePrivateState, BombGamePublicState } from '@parti/shared';
import { Flame, Heart, Send } from 'lucide-react';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { PlayerBadge } from '../PlayerBadge';
import { PartyGameOverCard } from './partyGameUi';

interface BombGameViewProps {
  publicState: BombGamePublicState;
  privateState: BombGamePrivateState | null;
  currentPlayerId: string;
  isHost: boolean;
  isActionPending: boolean;
  actionError?: string | null;
  onClearError?: () => void;
  onAction: (action: unknown) => Promise<void>;
  onReturnToLobby: () => Promise<void>;
}

export function BombGameView({
  publicState,
  privateState,
  currentPlayerId,
  isHost,
  isActionPending,
  actionError,
  onClearError,
  onAction,
  onReturnToLobby,
}: BombGameViewProps) {
  const [wordInput, setWordInput] = useState('');
  const inputRef = useRef<HTMLInputElement | null>(null);
  const isMyTurn = Boolean(privateState?.isMyTurn);

  useEffect(() => {
    if (isMyTurn) {
      setWordInput('');
      inputRef.current?.focus();
    }
  }, [isMyTurn, publicState.currentHolderId, publicState.currentSyllable]);

  if (publicState.phase === 'GAME_OVER') {
    return (
      <PartyGameOverCard
        title={
          publicState.winnerNickname
            ? `Bomba Kazananı: ${publicState.winnerNickname}!`
            : 'Bomba Oyunu Bitti!'
        }
        subtitle={publicState.statusMessage}
        players={publicState.players}
        currentPlayerId={currentPlayerId}
        isHost={isHost}
        isActionPending={isActionPending}
        onReturnToLobby={onReturnToLobby}
      />
    );
  }

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    if (!isMyTurn || wordInput.trim().length < 2) {
      return;
    }
    void onAction({ type: 'SUBMIT_WORD', word: wordInput });
    setWordInput('');
  };

  return (
    <div className="flex flex-col gap-4 pb-8">
      <section className="flex flex-col items-center gap-3 rounded-2xl border border-orange-500/40 bg-gradient-to-b from-orange-500/15 to-[#081E52] p-5 text-center shadow-xl">
        <div className="inline-flex items-center gap-2 rounded-full border border-orange-400/40 bg-orange-500/20 px-3 py-1 text-xs font-extrabold text-orange-200">
          <Flame className="h-4 w-4 animate-pulse text-amber-300" />
          Bomba: {publicState.currentHolderNickname ?? '—'}
        </div>

        <div className="flex flex-col items-center gap-1">
          <span className="text-[11px] font-bold uppercase tracking-wider text-indigo-200/75">
            İçermesi Gereken Hece
          </span>
          <div className="rounded-2xl border-2 border-amber-400 bg-[#09071a] px-7 py-3 font-display text-4xl font-black tracking-widest text-amber-300 shadow-lg">
            {publicState.currentSyllable}
          </div>
        </div>

        {publicState.statusMessage ? (
          <p className="text-xs font-semibold text-indigo-100/85">{publicState.statusMessage}</p>
        ) : null}
      </section>

      {isMyTurn ? (
        <form
          onSubmit={handleSubmit}
          className="flex flex-col gap-2.5 rounded-2xl border border-amber-400/60 bg-amber-500/10 p-4"
        >
          <span className="text-center text-xs font-extrabold text-amber-200">
            SIRA SENDE! “{publicState.currentSyllable}” hecesini içeren kelime yaz!
          </span>
          <input
            ref={inputRef}
            type="text"
            value={wordInput}
            maxLength={30}
            onChange={(e) => {
              setWordInput(e.target.value);
              onClearError?.();
            }}
            placeholder={`${publicState.currentSyllable} içeren kelime...`}
            className="h-12 w-full rounded-xl border border-amber-400/50 bg-[#09071a] px-4 text-base font-bold text-white outline-none focus:border-amber-300"
          />
          {actionError ? <p className="text-xs font-bold text-rose-300">{actionError}</p> : null}
          <button
            type="submit"
            disabled={isActionPending || wordInput.trim().length < 2}
            className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-amber-400 to-orange-500 font-extrabold text-slate-950 transition hover:brightness-110 disabled:opacity-45"
          >
            <Send className="h-4 w-4" />
            Bombayı At!
          </button>
        </form>
      ) : (
        <section className="rounded-2xl border border-indigo-400/20 bg-[#081E52]/90 p-4 text-center text-xs font-semibold text-indigo-200/80">
          {publicState.currentHolderNickname} kelime düşünüyor...
        </section>
      )}

      {/* Can Durumu */}
      <section className="grid grid-cols-2 gap-2">
        {publicState.players.map((p) => {
          const isHolder = p.id === publicState.currentHolderId;
          return (
            <div
              key={p.id}
              className={`flex items-center justify-between rounded-xl border px-3 py-2.5 ${
                !p.isAlive
                  ? 'border-rose-500/20 bg-zinc-950/60 opacity-50'
                  : isHolder
                    ? 'border-orange-400 bg-orange-500/15'
                    : 'border-indigo-400/15 bg-[#05143B]/80'
              }`}
            >
              <PlayerBadge
                playerId={p.id}
                nickname={p.nickname}
                isSelf={p.id === currentPlayerId}
                isEliminated={!p.isAlive}
                size="xs"
                className="min-w-0 flex-1"
              />
              <div className="flex shrink-0 items-center gap-0.5">
                {Array.from({ length: publicState.maxLives }).map((_, idx) => (
                  <Heart
                    key={idx}
                    className={`h-3.5 w-3.5 ${
                      idx < p.lives ? 'fill-rose-500 text-rose-500' : 'text-zinc-700'
                    }`}
                  />
                ))}
              </div>
            </div>
          );
        })}
      </section>

      {publicState.recentWords.length > 0 ? (
        <section className="flex flex-wrap gap-1.5 rounded-2xl border border-indigo-400/15 bg-[#05143B]/80 p-3">
          {publicState.recentWords.map((item, idx) => (
            <span
              key={`${item.word}-${idx}`}
              className="rounded-lg bg-white/10 px-2.5 py-1 text-[11px] font-semibold text-indigo-100"
            >
              {item.word} <span className="text-indigo-300/70">({item.nickname})</span>
            </span>
          ))}
        </section>
      ) : null}
    </div>
  );
}
