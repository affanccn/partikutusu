'use client';

import type { WhoMostGamePrivateState, WhoMostGamePublicState } from '@parti/shared';
import { ArrowRight, Award, CheckCircle2, Clock, Crown } from 'lucide-react';
import { useEffect, useState } from 'react';
import { PlayerBadge } from '../PlayerBadge';
import { formatClock, PartyGameOverCard, useServerCountdown } from './partyGameUi';

interface WhoMostGameViewProps {
  publicState: WhoMostGamePublicState;
  privateState: WhoMostGamePrivateState | null;
  currentPlayerId: string;
  isHost: boolean;
  isActionPending: boolean;
  onAction: (action: unknown) => Promise<void>;
  onReturnToLobby: () => Promise<void>;
}

export function WhoMostGameView({
  publicState,
  privateState,
  currentPlayerId,
  isHost,
  isActionPending,
  onAction,
  onReturnToLobby,
}: WhoMostGameViewProps) {
  const [voteTargetId, setVoteTargetId] = useState<string>('');
  const [predictedWinnerId, setPredictedWinnerId] = useState<string>('');
  const remainingMs = useServerCountdown(publicState.serverNow, publicState.phaseEndsAt);

  useEffect(() => {
    setVoteTargetId('');
    setPredictedWinnerId('');
  }, [publicState.roundIndex]);

  useEffect(() => {
    if (privateState?.myVoteTargetId && !voteTargetId) {
      setVoteTargetId(privateState.myVoteTargetId);
    }
    if (privateState?.myPredictedWinnerId && !predictedWinnerId) {
      setPredictedWinnerId(privateState.myPredictedWinnerId);
    }
  }, [
    privateState?.myVoteTargetId,
    privateState?.myPredictedWinnerId,
    voteTargetId,
    predictedWinnerId,
  ]);

  const selectablePlayerIds = publicState.players
    .filter((p) => !p.isRemoved)
    .map((p) => p.id)
    .join(',');

  useEffect(() => {
    const allowed = new Set(selectablePlayerIds.split(',').filter(Boolean));
    if (voteTargetId && !allowed.has(voteTargetId)) {
      setVoteTargetId('');
    }
    if (predictedWinnerId && !allowed.has(predictedWinnerId)) {
      setPredictedWinnerId('');
    }
  }, [selectablePlayerIds, voteTargetId, predictedWinnerId]);

  if (publicState.phase === 'GAME_OVER') {
    return (
      <div className="flex flex-col gap-5 pb-8">
        <PartyGameOverCard
          title="Kim Daha? Bitti!"
          subtitle={publicState.statusMessage}
          players={publicState.players}
          currentPlayerId={currentPlayerId}
          isHost={isHost}
          isActionPending={isActionPending}
          onReturnToLobby={onReturnToLobby}
        />

        {publicState.awards.length > 0 ? (
          <section className="flex flex-col gap-2.5 rounded-2xl border border-indigo-400/20 bg-[#081E52]/95 p-4">
            <h3 className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-amber-300">
              <Award className="h-4 w-4" />
              Kazanılan Unvanlar
            </h3>
            <ul className="flex flex-col gap-2">
              {publicState.awards.map((award) => (
                <li
                  key={award.roundIndex}
                  className="flex items-center justify-between gap-2 rounded-xl bg-[#05143B]/85 px-3 py-2 text-xs"
                >
                  <span className="font-bold text-indigo-100">{award.title}</span>
                  <span className="rounded-md bg-amber-400/20 px-2 py-0.5 font-extrabold text-amber-200">
                    {award.winnerNicknames.join(', ')}
                  </span>
                </li>
              ))}
            </ul>
          </section>
        ) : null}
      </div>
    );
  }

  const selectablePlayers = publicState.players.filter((p) => !p.isRemoved);

  return (
    <div className="flex flex-col gap-4 pb-8">
      <section className="flex items-center justify-between gap-2 rounded-2xl border border-purple-500/25 bg-[#081E52]/95 p-3.5 shadow-lg">
        <div className="flex items-center gap-2">
          <span className="rounded-lg bg-purple-500/20 px-2.5 py-1 text-xs font-bold text-purple-200">
            Tur {publicState.roundIndex + 1}/{publicState.totalRounds}
          </span>
          <span className="rounded-lg bg-white/10 px-2.5 py-1 text-xs font-semibold text-amber-200">
            Unvan: {publicState.title}
          </span>
        </div>

        {remainingMs !== null ? (
          <div className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-400/25 bg-[#09071a] px-3 py-1 font-mono text-sm font-bold text-amber-300">
            <Clock className="h-3.5 w-3.5" />
            {formatClock(remainingMs)}
          </div>
        ) : null}
      </section>

      <section className="rounded-2xl border border-indigo-400/25 bg-[#081E52]/95 p-5 text-center shadow-xl">
        <p className="text-xl font-extrabold text-white">{publicState.question}</p>
        {publicState.phase === 'VOTING' ? (
          <p className="mt-1.5 text-xs text-indigo-200/75">
            {publicState.submittedCount}/{publicState.totalActiveCount} kişi oy verdi
          </p>
        ) : null}
      </section>

      {publicState.phase === 'VOTING' ? (
        <section className="flex flex-col gap-4 rounded-2xl border border-indigo-400/25 bg-[#081E52]/95 p-4">
          <div className="flex flex-col gap-2">
            <span className="text-xs font-bold text-purple-200">1. Kimi seçiyorsun? (Gizli)</span>
            <div className="grid grid-cols-2 gap-2">
              {selectablePlayers.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  disabled={isActionPending}
                  onClick={() => setVoteTargetId(p.id)}
                  className={`min-h-[44px] rounded-xl border px-3 py-2 text-left text-sm font-bold transition ${
                    voteTargetId === p.id
                      ? 'border-purple-400 bg-purple-500/25 text-white'
                      : 'border-indigo-400/20 bg-[#05143B] text-indigo-100 hover:border-purple-400/50'
                  }`}
                >
                  <PlayerBadge
                    playerId={p.id}
                    nickname={p.nickname}
                    isSelf={p.id === currentPlayerId}
                    size="xs"
                  />
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-col gap-2">
            <span className="text-xs font-bold text-amber-200">
              2. Çoğunluk kimi seçecek? (Doğru tahmin +1 puan)
            </span>
            <div className="grid grid-cols-2 gap-2">
              {selectablePlayers.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  disabled={isActionPending}
                  onClick={() => setPredictedWinnerId(p.id)}
                  className={`min-h-[44px] rounded-xl border px-3 py-2 text-left text-sm font-bold transition ${
                    predictedWinnerId === p.id
                      ? 'border-amber-400 bg-amber-500/25 text-white'
                      : 'border-indigo-400/20 bg-[#05143B] text-indigo-100 hover:border-amber-400/50'
                  }`}
                >
                  <PlayerBadge
                    playerId={p.id}
                    nickname={p.nickname}
                    isSelf={p.id === currentPlayerId}
                    size="xs"
                  />
                </button>
              ))}
            </div>
          </div>

          <button
            type="button"
            disabled={isActionPending || !voteTargetId || !predictedWinnerId}
            onClick={() => void onAction({ type: 'SUBMIT_VOTE', voteTargetId, predictedWinnerId })}
            className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-purple-500 to-amber-500 font-extrabold text-white transition hover:brightness-110 disabled:opacity-45"
          >
            <CheckCircle2 className="h-5 w-5" />
            {privateState?.hasSubmitted ? 'Seçimi Güncelle' : 'Onayla ve Gönder'}
          </button>
        </section>
      ) : null}

      {publicState.phase === 'REVEAL' && publicState.reveal ? (
        <section className="flex flex-col gap-3 rounded-2xl border border-indigo-400/25 bg-[#081E52]/95 p-4">
          <div className="rounded-xl border border-amber-400/45 bg-amber-500/15 p-3 text-center">
            <span className="inline-flex items-center gap-1 text-xs font-bold text-amber-200">
              <Crown className="h-4 w-4" />
              {publicState.reveal.title}
            </span>
            <p className="mt-0.5 text-xl font-black text-white">
              {publicState.reveal.winnerNicknames.join(', ') || 'Kimse'}
            </p>
          </div>

          <ul className="flex flex-col gap-2">
            {publicState.reveal.voteCounts.map((vc) => (
              <li
                key={vc.playerId}
                className="flex items-center justify-between rounded-xl bg-[#05143B]/80 px-3 py-2 text-xs"
              >
                <span className="font-bold text-white">{vc.nickname}</span>
                <span className="rounded-md bg-purple-500/20 px-2.5 py-0.5 font-extrabold text-purple-200">
                  {vc.count} oy
                </span>
              </li>
            ))}
          </ul>

          {publicState.reveal.correctPredictorNicknames.length > 0 ? (
            <p className="text-center text-xs font-bold text-emerald-300">
              Çoğunluğu doğru tahmin edenler (+1):{' '}
              {publicState.reveal.correctPredictorNicknames.join(', ')}
            </p>
          ) : null}

          {isHost ? (
            <button
              type="button"
              disabled={isActionPending}
              onClick={() => void onAction({ type: 'NEXT_ROUND' })}
              className="mt-1 inline-flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-purple-500 font-extrabold text-white transition hover:bg-purple-400 disabled:opacity-50"
            >
              {publicState.roundIndex + 1 >= publicState.totalRounds
                ? 'Final Sonuçları Gör'
                : 'Sonraki Tur'}
              <ArrowRight className="h-4 w-4" />
            </button>
          ) : null}
        </section>
      ) : null}
    </div>
  );
}
