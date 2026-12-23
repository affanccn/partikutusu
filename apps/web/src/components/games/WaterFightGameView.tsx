'use client';

import {
  WATER_FIGHT_GRID_SIZE,
  type WaterFightDirection,
  type WaterFightGamePrivateState,
  type WaterFightGamePublicState,
  type WaterFightMove,
} from '@parti/shared';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  CheckCircle2,
  Clock,
  Crosshair,
  Droplets,
  Shield,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { PlayerBadge } from '../PlayerBadge';
import { formatClock, PartyGameOverCard, useServerCountdown } from './partyGameUi';

interface WaterFightGameViewProps {
  publicState: WaterFightGamePublicState;
  privateState: WaterFightGamePrivateState | null;
  currentPlayerId: string;
  isHost: boolean;
  isActionPending: boolean;
  onAction: (action: unknown) => Promise<void>;
  onReturnToLobby: () => Promise<void>;
}

const DIR_LABELS: Record<WaterFightDirection, string> = {
  UP: 'Yukarı',
  DOWN: 'Aşağı',
  LEFT: 'Sol',
  RIGHT: 'Sağ',
};

export function WaterFightGameView({
  publicState,
  privateState,
  currentPlayerId,
  isHost,
  isActionPending,
  onAction,
  onReturnToLobby,
}: WaterFightGameViewProps) {
  const [selectedMove, setSelectedMove] = useState<WaterFightMove>('STAY');
  const [selectedDir, setSelectedDir] = useState<WaterFightDirection>('RIGHT');
  const remainingMs = useServerCountdown(publicState.serverNow, publicState.phaseEndsAt);

  useEffect(() => {
    setSelectedMove('STAY');
  }, [publicState.turnNumber]);

  useEffect(() => {
    if (privateState?.myMove) {
      setSelectedMove(privateState.myMove);
    }
    if (privateState?.myShootDir) {
      setSelectedDir(privateState.myShootDir);
    }
  }, [privateState?.myMove, privateState?.myShootDir]);

  if (publicState.phase === 'GAME_OVER') {
    return (
      <PartyGameOverCard
        title="Su Savaşı Bitti!"
        subtitle={publicState.statusMessage}
        players={publicState.players}
        currentPlayerId={currentPlayerId}
        isHost={isHost}
        isActionPending={isActionPending}
        onReturnToLobby={onReturnToLobby}
      />
    );
  }

  const me = publicState.players.find((p) => p.id === currentPlayerId);
  const isAlive = Boolean(me?.isAlive);

  return (
    <div className="flex flex-col gap-4 pb-8">
      <section className="flex items-center justify-between gap-2 rounded-2xl border border-cyan-500/25 bg-[#081E52]/95 p-3.5 shadow-lg">
        <div className="flex items-center gap-2">
          <span className="rounded-lg bg-cyan-500/20 px-2.5 py-1 text-xs font-bold text-cyan-300">
            Tur {publicState.turnNumber}
          </span>
          <span className="rounded-lg bg-white/10 px-2.5 py-1 text-xs font-semibold text-slate-200">
            {publicState.nextShrinkInTurns > 0
              ? `Kapanmaya ${publicState.nextShrinkInTurns} tur`
              : 'Son Alan!'}
          </span>
        </div>

        {remainingMs !== null ? (
          <div className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-400/25 bg-[#09071a] px-3 py-1 font-mono text-sm font-bold text-amber-300">
            <Clock className="h-3.5 w-3.5" />
            {formatClock(remainingMs)}
          </div>
        ) : null}
      </section>

      {/* 5x5 Bahçe Izgarası */}
      <section className="flex flex-col items-center gap-3 rounded-2xl border border-indigo-400/25 bg-[#081E52]/95 p-4 shadow-xl">
        <div className="grid grid-cols-5 gap-1.5">
          {Array.from({ length: WATER_FIGHT_GRID_SIZE * WATER_FIGHT_GRID_SIZE }).map((_, idx) => {
            const x = idx % WATER_FIGHT_GRID_SIZE;
            const y = Math.floor(idx / WATER_FIGHT_GRID_SIZE);
            const margin = publicState.safeMargin;
            const isClosedZone =
              x < margin ||
              x > WATER_FIGHT_GRID_SIZE - 1 - margin ||
              y < margin ||
              y > WATER_FIGHT_GRID_SIZE - 1 - margin;
            const playersHere = publicState.players.filter(
              (p) => p.isAlive && p.x === x && p.y === y,
            );

            return (
              <div
                key={`${x}-${y}`}
                className={`flex h-12 w-12 flex-col items-center justify-center rounded-xl border text-[10px] font-bold sm:h-14 sm:w-14 ${
                  isClosedZone
                    ? 'border-rose-500/40 bg-rose-950/50 text-rose-300'
                    : playersHere.some((p) => p.id === currentPlayerId)
                      ? 'border-amber-400 bg-amber-500/20 text-white'
                      : 'border-emerald-400/25 bg-emerald-950/35 text-emerald-100'
                }`}
              >
                {playersHere.map((p) => (
                  <span key={p.id} className="max-w-full truncate px-1 text-[10px] font-extrabold">
                    {p.nickname.slice(0, 4)}
                  </span>
                ))}
                {playersHere.length === 0 && isClosedZone ? (
                  <span className="opacity-50">X</span>
                ) : null}
              </div>
            );
          })}
        </div>

        <div className="flex flex-wrap justify-center gap-2">
          {publicState.players.map((p) => (
            <div
              key={p.id}
              className={`flex items-center gap-1.5 rounded-xl border px-2.5 py-1 text-xs ${
                !p.isAlive
                  ? 'border-rose-500/25 bg-zinc-950/60 opacity-50'
                  : 'border-indigo-400/20 bg-[#05143B]'
              }`}
            >
              <PlayerBadge
                playerId={p.id}
                nickname={p.nickname}
                isSelf={p.id === currentPlayerId}
                isEliminated={!p.isAlive}
                size="xs"
              />
              <span className="inline-flex items-center gap-0.5 text-sky-300">
                <Droplets className="h-3 w-3" />
                {p.wetCount}/{publicState.maxWet}
              </span>
            </div>
          ))}
        </div>
      </section>

      {publicState.phase === 'PLANNING' ? (
        isAlive ? (
          <section className="flex flex-col gap-3 rounded-2xl border border-indigo-400/25 bg-[#081E52]/95 p-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="flex flex-col items-center gap-2">
                <span className="inline-flex items-center gap-1 text-xs font-bold text-emerald-300">
                  <Shield className="h-3.5 w-3.5" />
                  1. Hareket Seç
                </span>
                <div className="grid grid-cols-3 gap-1.5">
                  <div />
                  <button
                    type="button"
                    aria-label="Yukarı hareket et"
                    onClick={() => setSelectedMove('UP')}
                    className={`flex h-11 w-11 items-center justify-center rounded-xl border ${
                      selectedMove === 'UP'
                        ? 'border-emerald-400 bg-emerald-500/25 text-white'
                        : 'border-indigo-400/20 bg-[#05143B] text-indigo-200'
                    }`}
                  >
                    <ArrowUp className="h-4 w-4" />
                  </button>
                  <div />
                  <button
                    type="button"
                    aria-label="Sola hareket et"
                    onClick={() => setSelectedMove('LEFT')}
                    className={`flex h-11 w-11 items-center justify-center rounded-xl border ${
                      selectedMove === 'LEFT'
                        ? 'border-emerald-400 bg-emerald-500/25 text-white'
                        : 'border-indigo-400/20 bg-[#05143B] text-indigo-200'
                    }`}
                  >
                    <ArrowLeft className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    aria-label="Yerinde kal"
                    onClick={() => setSelectedMove('STAY')}
                    className={`flex h-11 w-11 items-center justify-center rounded-xl border text-[11px] font-bold ${
                      selectedMove === 'STAY'
                        ? 'border-emerald-400 bg-emerald-500/25 text-white'
                        : 'border-indigo-400/20 bg-[#05143B] text-indigo-200'
                    }`}
                  >
                    Kal
                  </button>
                  <button
                    type="button"
                    aria-label="Sağa hareket et"
                    onClick={() => setSelectedMove('RIGHT')}
                    className={`flex h-11 w-11 items-center justify-center rounded-xl border ${
                      selectedMove === 'RIGHT'
                        ? 'border-emerald-400 bg-emerald-500/25 text-white'
                        : 'border-indigo-400/20 bg-[#05143B] text-indigo-200'
                    }`}
                  >
                    <ArrowRight className="h-4 w-4" />
                  </button>
                  <div />
                  <button
                    type="button"
                    aria-label="Aşağı hareket et"
                    onClick={() => setSelectedMove('DOWN')}
                    className={`flex h-11 w-11 items-center justify-center rounded-xl border ${
                      selectedMove === 'DOWN'
                        ? 'border-emerald-400 bg-emerald-500/25 text-white'
                        : 'border-indigo-400/20 bg-[#05143B] text-indigo-200'
                    }`}
                  >
                    <ArrowDown className="h-4 w-4" />
                  </button>
                  <div />
                </div>
              </div>

              <div className="flex flex-col items-center gap-2">
                <span className="inline-flex items-center gap-1 text-xs font-bold text-sky-300">
                  <Crosshair className="h-3.5 w-3.5" />
                  2. Su Tabancası Yönü
                </span>
                <div className="grid w-full grid-cols-2 gap-1.5">
                  {(['UP', 'DOWN', 'LEFT', 'RIGHT'] as const).map((dir) => (
                    <button
                      key={dir}
                      type="button"
                      onClick={() => setSelectedDir(dir)}
                      className={`h-11 rounded-xl border text-xs font-bold transition ${
                        selectedDir === dir
                          ? 'border-sky-400 bg-sky-500/25 text-white'
                          : 'border-indigo-400/20 bg-[#05143B] text-indigo-200'
                      }`}
                    >
                      {DIR_LABELS[dir]}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <button
              type="button"
              disabled={isActionPending}
              onClick={() =>
                void onAction({
                  type: 'SUBMIT_MOVE',
                  move: selectedMove,
                  shootDir: selectedDir,
                })
              }
              className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-cyan-400 to-emerald-400 font-extrabold text-slate-950 transition hover:brightness-110 disabled:opacity-50"
            >
              <CheckCircle2 className="h-5 w-5" />
              {privateState?.hasSubmitted ? 'Hamleyi Güncelle' : 'Hamleyi Kilitle'} (
              {publicState.submittedCount}/{publicState.aliveCount})
            </button>
          </section>
        ) : (
          <section className="rounded-2xl border border-rose-500/35 bg-rose-500/10 p-4 text-center text-sm font-bold text-rose-200">
            {publicState.maxWet} kez ıslandığın için elendin! Oyunu izliyorsun.
          </section>
        )
      ) : null}

      {publicState.phase === 'TURN_RESULT' && publicState.turnSummary ? (
        <section className="flex flex-col gap-2.5 rounded-2xl border border-indigo-400/25 bg-[#081E52]/95 p-4">
          {publicState.statusMessage ? (
            <p className="text-center text-sm font-extrabold text-cyan-300">
              {publicState.statusMessage}
            </p>
          ) : null}

          {publicState.turnSummary.zoneSoakedNicknames.length > 0 ? (
            <p className="rounded-lg bg-rose-500/15 px-3 py-2 text-xs font-bold text-rose-200">
              Dış alanda kalanlar: {publicState.turnSummary.zoneSoakedNicknames.join(', ')}
            </p>
          ) : null}

          <ul className="flex flex-col gap-1.5 text-xs">
            {publicState.turnSummary.shots.map((shot) => (
              <li
                key={shot.shooterId}
                className="flex items-center justify-between rounded-xl bg-[#05143B]/85 px-3 py-2"
              >
                <span className="font-bold text-white">
                  {shot.shooterNickname} ({DIR_LABELS[shot.dir]})
                </span>
                <span
                  className={
                    shot.hitNicknames.length > 0 ? 'font-bold text-sky-300' : 'text-indigo-200/60'
                  }
                >
                  {shot.hitNicknames.length > 0
                    ? `Islattı: ${shot.hitNicknames.join(', ')}`
                    : 'İsabet yok'}
                </span>
              </li>
            ))}
          </ul>

          {isHost ? (
            <button
              type="button"
              disabled={isActionPending}
              onClick={() => void onAction({ type: 'NEXT_TURN' })}
              className="mt-1 inline-flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-cyan-400 font-extrabold text-slate-950 transition hover:bg-cyan-300 disabled:opacity-50"
            >
              Sonraki Tur
              <ArrowRight className="h-4 w-4" />
            </button>
          ) : null}
        </section>
      ) : null}
    </div>
  );
}
