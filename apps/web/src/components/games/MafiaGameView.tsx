'use client';

import type {
  MafiaGamePhase,
  MafiaGamePrivateState,
  MafiaGamePublicState,
  MafiaRole,
} from '@parti/shared';
import {
  Award,
  Clock,
  Eye,
  HeartPulse,
  Moon,
  RotateCcw,
  Search,
  ShieldAlert,
  Skull,
  Sun,
  Users,
  Vote,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { PlayerBadge } from '../PlayerBadge';

interface MafiaGameViewProps {
  publicState: MafiaGamePublicState;
  privateState: MafiaGamePrivateState | null;
  currentPlayerId: string;
  isHost: boolean;
  isActionPending: boolean;
  onAction: (action: unknown) => Promise<void>;
  onReturnToLobby: () => Promise<void>;
}

const PHASE_LABELS: Record<MafiaGamePhase, string> = {
  ROLE_REVEAL: 'Rol Kartı',
  NIGHT: 'Gece',
  MORNING: 'Sabah',
  DISCUSSION: 'Tartışma',
  VOTING: 'Oylama',
  DAY_RESULT: 'Gün Sonucu',
  GAME_OVER: 'Oyun Bitti',
};

const ROLE_TITLES: Record<MafiaRole, string> = {
  mafia: 'Mafya',
  doctor: 'Doktor',
  detective: 'Dedektif',
  villager: 'Kasaba Halkı',
};

const ROLE_DESCRIPTIONS: Record<MafiaRole, string> = {
  mafia: 'Geceleri diğer mafyalarla bir kurban seç, gündüzleri gizlen.',
  doctor: 'Geceleri bir kişiyi koru (art arda iki gece aynı kişiyi seçemezsin).',
  detective: 'Her gece bir oyuncuyu araştırarak Mafya olup olmadığını öğren.',
  villager: 'Tartışmalarda mafyayı tespit et ve oylamada kasabayı koru.',
};

const NIGHT_PROMPT_HEADERS: Record<MafiaRole, string> = {
  mafia: 'Gece Eylemi: Bir Hedef Seç',
  doctor: 'Gece Eylemi: Bir Kişi Koru',
  detective: 'Gece Eylemi: Bir Kişi İncele',
  villager: 'Gece Eylemi: Bir Şüpheli İşaretle',
};

function formatSeconds(ms: number): string {
  const totalSec = Math.max(0, Math.ceil(ms / 1000));
  const min = Math.floor(totalSec / 60);
  const sec = totalSec % 60;
  return `${min.toString().padStart(2, '0')}:${sec.toString().padStart(2, '0')}`;
}

export function MafiaGameView({
  publicState,
  privateState,
  currentPlayerId,
  isHost,
  isActionPending,
  onAction,
  onReturnToLobby,
}: MafiaGameViewProps) {
  const [isRoleHeld, setIsRoleHeld] = useState(false);
  const [selectedNightTarget, setSelectedNightTarget] = useState<string>('');
  const [localNowMs, setLocalNowMs] = useState<number>(() => Date.now());
  const serverOffsetRef = useRef<number>(publicState.serverNow - Date.now());

  useEffect(() => {
    serverOffsetRef.current = publicState.serverNow - Date.now();
    setLocalNowMs(Date.now());
  }, [publicState.serverNow]);

  useEffect(() => {
    if (publicState.phaseEndsAt === null) {
      return;
    }
    const interval = setInterval(() => {
      setLocalNowMs(Date.now());
    }, 250);
    return () => clearInterval(interval);
  }, [publicState.phaseEndsAt]);

  useEffect(() => {
    setSelectedNightTarget(privateState?.myNightTargetId ?? '');
  }, [publicState.phase, publicState.dayNumber, privateState?.myNightTargetId]);

  const effectiveNow = localNowMs + serverOffsetRef.current;
  const remainingMs =
    publicState.phaseEndsAt !== null ? Math.max(0, publicState.phaseEndsAt - effectiveNow) : null;

  const playerById = useMemo(
    () => new Map(publicState.players.map((p) => [p.id, p])),
    [publicState.players],
  );

  const me = playerById.get(currentPlayerId);
  const isAlive = Boolean(me?.isAlive && !me?.isRemoved);
  const alivePlayers = useMemo(
    () => publicState.players.filter((p) => p.isAlive),
    [publicState.players],
  );
  const role = privateState?.role ?? 'villager';

  const fellowMafiaNames = useMemo(() => {
    if (!privateState?.fellowMafiaIds.length) {
      return [];
    }
    return privateState.fellowMafiaIds
      .map((id) => playerById.get(id)?.nickname)
      .filter((name): name is string => Boolean(name));
  }, [playerById, privateState?.fellowMafiaIds]);

  const mafiaVoteTargetsCount = useMemo(() => {
    const counts = new Map<string, string[]>();
    if (!privateState?.mafiaVotesByPlayerId) {
      return counts;
    }
    for (const [mafiaId, targetId] of Object.entries(privateState.mafiaVotesByPlayerId)) {
      const mafiaName = playerById.get(mafiaId)?.nickname ?? 'Mafya';
      const arr = counts.get(targetId) ?? [];
      arr.push(mafiaName);
      counts.set(targetId, arr);
    }
    return counts;
  }, [playerById, privateState?.mafiaVotesByPlayerId]);

  const isNightTargetDisabled = (targetId: string): boolean => {
    if (role === 'mafia') {
      return (
        targetId === currentPlayerId || Boolean(privateState?.fellowMafiaIds.includes(targetId))
      );
    }
    if (role === 'doctor') {
      return privateState?.lastProtectedPlayerId === targetId;
    }
    if (role === 'detective') {
      return targetId === currentPlayerId || Boolean(privateState?.hasSubmittedNightAction);
    }
    return false;
  };

  const handleConfirmNightAction = () => {
    if (!selectedNightTarget || isActionPending) {
      return;
    }
    switch (role) {
      case 'mafia':
        void onAction({ type: 'NIGHT_KILL_VOTE', targetPlayerId: selectedNightTarget });
        break;
      case 'doctor':
        void onAction({ type: 'NIGHT_PROTECT', targetPlayerId: selectedNightTarget });
        break;
      case 'detective':
        void onAction({ type: 'NIGHT_INVESTIGATE', targetPlayerId: selectedNightTarget });
        break;
      case 'villager':
        void onAction({ type: 'NIGHT_SLEEP', targetPlayerId: selectedNightTarget });
        break;
    }
  };

  const isNight = publicState.phase === 'NIGHT';

  return (
    <div className="flex flex-col gap-4 pb-8">
      {/* Üst Bilgi Çubuğu */}
      <section
        className={`flex flex-col gap-2.5 rounded-2xl border p-4 shadow-lg ${
          isNight ? 'border-indigo-900/70 bg-slate-950/95' : 'border-zinc-800 bg-zinc-900/95'
        }`}
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="rounded-lg bg-violet-500/20 px-2.5 py-1 text-xs font-bold text-violet-300">
              Gün {publicState.dayNumber}
            </span>
            <span className="inline-flex items-center gap-1 rounded-lg bg-zinc-800 px-2.5 py-1 text-xs font-semibold text-zinc-200">
              {isNight ? (
                <Moon className="h-3.5 w-3.5 text-indigo-300" />
              ) : (
                <Sun className="h-3.5 w-3.5 text-amber-300" />
              )}
              {PHASE_LABELS[publicState.phase]}
            </span>
            {!isAlive && publicState.phase !== 'GAME_OVER' ? (
              <span className="inline-flex items-center gap-1 rounded-lg bg-rose-500/15 px-2 py-1 text-xs font-semibold text-rose-300">
                <Skull className="h-3 w-3" />
                Elendin
              </span>
            ) : null}
          </div>

          {remainingMs !== null ? (
            <div className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-1 font-mono text-sm font-bold text-amber-300">
              <Clock className="h-3.5 w-3.5" />
              {formatSeconds(remainingMs)}
            </div>
          ) : null}
        </div>

        {publicState.statusMessage ? (
          <p className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs font-medium text-amber-200">
            {publicState.statusMessage}
          </p>
        ) : null}
      </section>

      {/* Basılı Tutulabilen Rol Kartı (Oyun bitene kadar) */}
      {publicState.phase !== 'GAME_OVER' ? (
        <section>
          <button
            type="button"
            onPointerDown={(e) => {
              e.preventDefault();
              e.currentTarget.setPointerCapture?.(e.pointerId);
              setIsRoleHeld(true);
            }}
            onPointerUp={() => setIsRoleHeld(false)}
            onPointerLeave={() => setIsRoleHeld(false)}
            onPointerCancel={() => setIsRoleHeld(false)}
            onLostPointerCapture={() => setIsRoleHeld(false)}
            onContextMenu={(e) => e.preventDefault()}
            className={`flex min-h-[104px] w-full touch-none select-none flex-col items-center justify-center gap-1.5 rounded-2xl border p-4 text-center transition ${
              isRoleHeld && privateState
                ? privateState.role === 'mafia'
                  ? 'border-rose-500 bg-rose-500/20 text-rose-100'
                  : privateState.role === 'doctor'
                    ? 'border-emerald-500 bg-emerald-500/20 text-emerald-100'
                    : privateState.role === 'detective'
                      ? 'border-sky-500 bg-sky-500/20 text-sky-100'
                      : 'border-violet-500 bg-violet-500/20 text-violet-100'
                : 'border-zinc-700 bg-zinc-900 text-zinc-200 active:scale-[0.99]'
            }`}
          >
            {isRoleHeld && privateState ? (
              <>
                <div className="flex items-center gap-1.5 text-lg font-black">
                  {privateState.role === 'mafia' ? (
                    <ShieldAlert className="h-5 w-5 text-rose-400" />
                  ) : privateState.role === 'doctor' ? (
                    <HeartPulse className="h-5 w-5 text-emerald-400" />
                  ) : privateState.role === 'detective' ? (
                    <Search className="h-5 w-5 text-sky-400" />
                  ) : (
                    <Users className="h-5 w-5 text-violet-400" />
                  )}
                  {ROLE_TITLES[privateState.role]}
                </div>
                <p className="text-xs opacity-90">{ROLE_DESCRIPTIONS[privateState.role]}</p>
                {privateState.role === 'mafia' && fellowMafiaNames.length > 0 ? (
                  <span className="text-xs font-semibold text-rose-200">
                    Diğer Mafya(lar): {fellowMafiaNames.join(', ')}
                  </span>
                ) : null}
              </>
            ) : (
              <>
                <Eye className="h-6 w-6 text-violet-400" />
                <span className="text-sm font-bold">Rolünü Görmek İçin Basılı Tut</span>
                <span className="text-xs text-zinc-400">Parmağını çektiğinde gizlenir</span>
              </>
            )}
          </button>
        </section>
      ) : null}

      {/* ROLE_REVEAL */}
      {publicState.phase === 'ROLE_REVEAL' ? (
        <section className="rounded-2xl border border-zinc-800 bg-zinc-900 p-5 text-center">
          <p className="text-sm font-semibold text-white">Kasabada İlk Gece Yaklaşıyor</p>
          <p className="mt-1 text-xs text-zinc-400">
            Yukarıdaki karta basılı tutarak rolünü gizlice öğren. Süre dolunca gece başlayacak.
          </p>
        </section>
      ) : null}

      {/* NIGHT (Herkes için görsel olarak tek tip koyu "Kasaba uyuyor" düzeni) */}
      {publicState.phase === 'NIGHT' ? (
        <section className="flex flex-col gap-4 rounded-2xl border border-indigo-900/60 bg-slate-950 p-5 shadow-xl">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base font-bold text-indigo-100">
              {isAlive ? NIGHT_PROMPT_HEADERS[role] : 'Kasaba Uyuyor (İzleyici Modu)'}
            </h2>
            <span className="rounded-full bg-indigo-500/20 px-3 py-1 text-xs font-semibold text-indigo-200">
              {publicState.nightReadyCount}/{publicState.nightTotalCount} kişi hazır
            </span>
          </div>

          {!isAlive ? (
            <p className="rounded-xl border border-zinc-800 bg-zinc-950 p-4 text-center text-xs text-zinc-400">
              Hayatta olmadığın için gece eylemi yapamazsın; sabahı bekliyorsun.
            </p>
          ) : (
            <>
              <div className="flex flex-col gap-2">
                {alivePlayers.map((player) => {
                  const disabled = isActionPending || isNightTargetDisabled(player.id);
                  const isSelected = selectedNightTarget === player.id;
                  const mafiaSupporters = mafiaVoteTargetsCount.get(player.id);

                  return (
                    <button
                      key={player.id}
                      type="button"
                      disabled={disabled}
                      onClick={() => setSelectedNightTarget(player.id)}
                      className={`flex min-h-[52px] items-center justify-between gap-2 rounded-xl border px-4 py-3 text-left font-semibold transition ${
                        isSelected
                          ? 'border-indigo-400 bg-indigo-600/30 text-white'
                          : 'border-zinc-800 bg-zinc-950 text-zinc-200 hover:border-zinc-700'
                      } disabled:cursor-not-allowed disabled:opacity-40`}
                    >
                      <PlayerBadge
                        playerId={player.id}
                        nickname={player.nickname}
                        isSelf={player.id === currentPlayerId}
                        size="xs"
                        className="min-w-0 flex-1"
                      />
                      <div className="flex items-center gap-2">
                        {mafiaSupporters && mafiaSupporters.length > 0 ? (
                          <span className="rounded-md bg-rose-500/20 px-2 py-0.5 text-[11px] font-medium text-rose-200">
                            {mafiaSupporters.join(', ')}
                          </span>
                        ) : null}
                        {isSelected ? (
                          <span className="rounded-full bg-indigo-500 px-2.5 py-0.5 text-xs font-bold text-white">
                            Seçili
                          </span>
                        ) : null}
                      </div>
                    </button>
                  );
                })}
              </div>

              <button
                type="button"
                disabled={
                  isActionPending ||
                  !selectedNightTarget ||
                  (role === 'detective' && Boolean(privateState?.hasSubmittedNightAction))
                }
                onClick={handleConfirmNightAction}
                className="h-14 w-full rounded-xl bg-indigo-600 px-5 text-base font-bold text-white transition hover:bg-indigo-500 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-50"
              >
                {privateState?.hasSubmittedNightAction
                  ? role === 'mafia' || role === 'doctor' || role === 'villager'
                    ? 'Onaylandı (Değiştirmek İçin Güncelle)'
                    : 'Onaylandı'
                  : 'Onayla'}
              </button>
            </>
          )}

          {role === 'detective' && privateState && privateState.investigations.length > 0 ? (
            <div className="flex flex-col gap-1.5 rounded-xl border border-sky-500/30 bg-sky-500/10 p-3.5">
              <div className="text-xs font-bold uppercase tracking-wider text-sky-300">
                Araştırma Geçmişin (Sadece Sen Görürsün)
              </div>
              <ul className="flex flex-col gap-1 text-xs">
                {privateState.investigations.map((inv, idx) => (
                  <li
                    key={`${inv.nightNumber}-${idx}`}
                    className="flex justify-between text-sky-100"
                  >
                    <span>
                      Gece {inv.nightNumber}: <strong>{inv.targetNickname}</strong>
                    </span>
                    <strong
                      className={inv.result === 'mafia' ? 'text-rose-300' : 'text-emerald-300'}
                    >
                      {inv.result === 'mafia' ? 'Mafya' : 'Masum'}
                    </strong>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </section>
      ) : null}

      {/* MORNING */}
      {publicState.phase === 'MORNING' && publicState.morningSummary ? (
        <section className="flex flex-col gap-3 rounded-2xl border border-zinc-800 bg-zinc-900/95 p-5 text-center shadow-xl">
          <Sun className="mx-auto h-8 w-8 text-amber-400" />
          <h2 className="text-lg font-black text-white">Sabah Oldu</h2>
          <p className="rounded-xl border border-zinc-800 bg-zinc-950 px-4 py-3 text-sm font-semibold text-zinc-100">
            {publicState.morningSummary.message}
          </p>
        </section>
      ) : null}

      {/* DISCUSSION */}
      {publicState.phase === 'DISCUSSION' ? (
        <section className="flex flex-col gap-4 rounded-2xl border border-zinc-800 bg-zinc-900/90 p-5">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base font-bold text-white">Kasaba Tartışıyor</h2>
            <span className="text-xs text-zinc-400">
              Hayatta: {alivePlayers.length}/{publicState.players.length}
            </span>
          </div>

          <ul className="flex flex-col gap-2">
            {publicState.players.map((player) => (
              <li
                key={player.id}
                className={`flex items-center justify-between rounded-xl border px-3.5 py-2.5 text-sm ${
                  player.isAlive
                    ? 'border-zinc-800 bg-zinc-950 text-white'
                    : 'border-zinc-900 bg-zinc-950/40 text-zinc-500'
                }`}
              >
                <PlayerBadge
                  playerId={player.id}
                  nickname={player.nickname}
                  isSelf={player.id === currentPlayerId}
                  isEliminated={!player.isAlive}
                  size="sm"
                  className="min-w-0 flex-1"
                />
                <div className="flex items-center gap-2 text-xs">
                  {!player.isAlive ? (
                    <span className="rounded-md bg-zinc-800 px-2 py-0.5 text-zinc-400">
                      {player.revealedRole ? ROLE_TITLES[player.revealedRole] : 'Öldü'}
                    </span>
                  ) : (
                    <span className="rounded-md bg-emerald-500/15 px-2 py-0.5 text-emerald-300">
                      Hayatta
                    </span>
                  )}
                </div>
              </li>
            ))}
          </ul>

          {isAlive ? (
            <button
              type="button"
              disabled={isActionPending || Boolean(privateState?.hasRequestedSkipVote)}
              onClick={() => void onAction({ type: 'SKIP_TO_VOTE' })}
              className="inline-flex min-h-[52px] w-full items-center justify-center gap-2 rounded-xl border border-amber-500/40 bg-amber-500/15 px-4 text-sm font-bold text-amber-200 transition hover:bg-amber-500/25 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Vote className="h-4 w-4" />
              {privateState?.hasRequestedSkipVote
                ? `Oylamaya Geçiş İstendi (${publicState.skipVoteCount}/${publicState.skipVoteRequired})`
                : `Oylamaya Geç (${publicState.skipVoteCount}/${publicState.skipVoteRequired})`}
            </button>
          ) : null}
        </section>
      ) : null}

      {/* VOTING */}
      {publicState.phase === 'VOTING' ? (
        <section className="flex flex-col gap-4 rounded-2xl border border-zinc-800 bg-zinc-900/90 p-5">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base font-bold text-white">Şüpheliyi Oyla</h2>
            <span className="rounded-full bg-violet-500/20 px-3 py-1 text-xs font-semibold text-violet-300">
              {publicState.dayVotedCount}/{publicState.dayTotalVoters} oy verdi
            </span>
          </div>

          {!isAlive ? (
            <p className="text-xs text-zinc-400">Hayatta olmadığın için oy kullanamazsın.</p>
          ) : (
            <div className="flex flex-col gap-2">
              {alivePlayers
                .filter((p) => p.id !== currentPlayerId)
                .map((player) => {
                  const isMyVote = privateState?.myDayVoteTargetId === player.id;
                  return (
                    <button
                      key={player.id}
                      type="button"
                      disabled={isActionPending}
                      onClick={() =>
                        void onAction({ type: 'CAST_VOTE', targetPlayerId: player.id })
                      }
                      className={`flex min-h-[52px] items-center justify-between rounded-xl border px-4 py-3 text-left font-semibold transition ${
                        isMyVote
                          ? 'border-violet-500 bg-violet-600/25 text-white'
                          : 'border-zinc-800 bg-zinc-950 text-zinc-200 hover:border-zinc-700'
                      }`}
                    >
                      <PlayerBadge
                        playerId={player.id}
                        nickname={player.nickname}
                        isSelf={player.id === currentPlayerId}
                        size="xs"
                        className="min-w-0 flex-1"
                      />
                      {isMyVote ? (
                        <span className="rounded-full bg-violet-500 px-2.5 py-0.5 text-xs font-bold text-white">
                          Seçili Oyun
                        </span>
                      ) : null}
                    </button>
                  );
                })}
              <p className="text-center text-xs text-zinc-400">
                Süre bitene kadar oyunu değiştirebilirsin. Beraberlikte kimse elenmez.
              </p>
            </div>
          )}
        </section>
      ) : null}

      {/* DAY_RESULT */}
      {publicState.phase === 'DAY_RESULT' && publicState.dayResult ? (
        <section className="flex flex-col gap-4 rounded-2xl border border-zinc-800 bg-zinc-900/95 p-5 shadow-xl">
          <div className="rounded-xl border border-zinc-800 bg-zinc-950 p-4 text-center">
            <div className="text-xs font-bold uppercase tracking-widest text-zinc-400">
              Gündüz Oylama Sonucu
            </div>
            <div className="mt-1 text-base font-bold text-white">
              {publicState.dayResult.message}
            </div>
          </div>

          {publicState.dayResult.votes.length > 0 ? (
            <div className="flex flex-col gap-1.5">
              <h3 className="text-xs font-bold uppercase tracking-wider text-zinc-400">
                Kullanılan Oylar
              </h3>
              <ul className="flex flex-col gap-1.5 text-xs">
                {publicState.dayResult.votes.map((vote) => (
                  <li
                    key={vote.voterId}
                    className="flex items-center justify-between rounded-lg bg-zinc-950 px-3 py-2 text-zinc-300"
                  >
                    <span>{vote.voterNickname}</span>
                    <span className="text-zinc-500">→</span>
                    <strong className="text-white">{vote.targetNickname}</strong>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </section>
      ) : null}

      {/* GAME_OVER */}
      {publicState.phase === 'GAME_OVER' ? (
        <section className="flex flex-col gap-5 rounded-2xl border border-zinc-800 bg-zinc-900/95 p-5 shadow-xl">
          <div
            className={`rounded-xl border p-4 text-center ${
              publicState.winner === 'mafia'
                ? 'border-rose-500/40 bg-rose-500/15 text-rose-100'
                : 'border-emerald-500/40 bg-emerald-500/15 text-emerald-100'
            }`}
          >
            <Award className="mx-auto h-8 w-8" />
            <h2 className="mt-2 text-2xl font-black">
              {publicState.winner === 'mafia' ? 'Mafya Kazandı!' : 'Kasaba Kazandı!'}
            </h2>
            {publicState.statusMessage ? (
              <p className="mt-1 text-xs opacity-90">{publicState.statusMessage}</p>
            ) : null}
          </div>

          {publicState.allRolesByPlayerId ? (
            <div className="flex flex-col gap-2">
              <h3 className="text-xs font-bold uppercase tracking-wider text-zinc-400">
                Tüm Oyuncu Rolleri
              </h3>
              <ul className="flex flex-col gap-1.5">
                {publicState.players.map((player) => {
                  const pRole = publicState.allRolesByPlayerId?.[player.id] ?? 'villager';
                  return (
                    <li
                      key={player.id}
                      className="flex items-center justify-between rounded-xl border border-zinc-800 bg-zinc-950 px-3.5 py-2.5 text-sm"
                    >
                      <PlayerBadge
                        playerId={player.id}
                        nickname={player.nickname}
                        isSelf={player.id === currentPlayerId}
                        isEliminated={!player.isAlive}
                        size="sm"
                        className="min-w-0 flex-1"
                      />
                      <span
                        className={`rounded-md px-2.5 py-0.5 text-xs font-bold ${
                          pRole === 'mafia'
                            ? 'bg-rose-500/20 text-rose-300'
                            : pRole === 'doctor'
                              ? 'bg-emerald-500/20 text-emerald-300'
                              : pRole === 'detective'
                                ? 'bg-sky-500/20 text-sky-300'
                                : 'bg-zinc-800 text-zinc-300'
                        }`}
                      >
                        {ROLE_TITLES[pRole]}
                      </span>
                    </li>
                  );
                })}
              </ul>
            </div>
          ) : null}

          {publicState.eventLog.length > 0 ? (
            <div className="flex flex-col gap-2">
              <h3 className="text-xs font-bold uppercase tracking-wider text-zinc-400">
                Olay Günlüğü
              </h3>
              <ul className="flex flex-col gap-1 rounded-xl border border-zinc-800 bg-zinc-950 p-3 text-xs text-zinc-300">
                {publicState.eventLog.map((entry) => (
                  <li key={entry.id}>• {entry.text}</li>
                ))}
              </ul>
            </div>
          ) : null}

          {isHost ? (
            <button
              type="button"
              disabled={isActionPending}
              onClick={() => void onReturnToLobby()}
              className="inline-flex h-14 w-full items-center justify-center gap-2 rounded-xl bg-emerald-500 font-bold text-zinc-950 transition hover:bg-emerald-400 disabled:opacity-50"
            >
              <RotateCcw className="h-5 w-5" />
              Lobiye Dön
            </button>
          ) : null}
        </section>
      ) : null}
    </div>
  );
}
