'use client';

import type { SpyGamePhase, SpyGamePrivateState, SpyGamePublicState } from '@parti/shared';
import {
  Clock,
  Crosshair,
  Eye,
  HelpCircle,
  MapPin,
  RotateCcw,
  ShieldAlert,
  Trophy,
  Vote,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { PlayerBadge } from '../PlayerBadge';

interface SpyGameViewProps {
  publicState: SpyGamePublicState;
  privateState: SpyGamePrivateState | null;
  currentPlayerId: string;
  isHost: boolean;
  isActionPending: boolean;
  onAction: (action: unknown) => Promise<void>;
  onReturnToLobby: () => Promise<void>;
}

const PHASE_LABELS: Record<SpyGamePhase, string> = {
  ROLE_REVEAL: 'Rol Kartı',
  QUESTIONING: 'Soru Turu',
  VOTING: 'Oylama',
  GUESS: 'Son Tahmin',
  ROUND_RESULT: 'Tur Sonucu',
  GAME_OVER: 'Oyun Bitti',
};

function formatSeconds(ms: number): string {
  const totalSec = Math.max(0, Math.ceil(ms / 1000));
  const min = Math.floor(totalSec / 60);
  const sec = totalSec % 60;
  return `${min.toString().padStart(2, '0')}:${sec.toString().padStart(2, '0')}`;
}

export function SpyGameView({
  publicState,
  privateState,
  currentPlayerId,
  isHost,
  isActionPending,
  onAction,
  onReturnToLobby,
}: SpyGameViewProps) {
  const [isRoleHeld, setIsRoleHeld] = useState(false);
  const [selectedQuestionTarget, setSelectedQuestionTarget] = useState<string>('');
  const [showSpyGuessPanel, setShowSpyGuessPanel] = useState(false);
  const [selectedGuessLocation, setSelectedGuessLocation] = useState<string>('');
  const [crossedLocations, setCrossedLocations] = useState<Record<string, boolean>>({});
  const [localNowMs, setLocalNowMs] = useState<number>(() => Date.now());
  const serverOffsetRef = useRef<number>(publicState.serverNow - Date.now());

  useEffect(() => {
    serverOffsetRef.current = publicState.serverNow - Date.now();
    setLocalNowMs(Date.now());
  }, [publicState.serverNow]);

  useEffect(() => {
    if (publicState.phaseEndsAt === null && publicState.voteLockEndsAt === null) {
      return;
    }
    const interval = setInterval(() => {
      setLocalNowMs(Date.now());
    }, 250);
    return () => clearInterval(interval);
  }, [publicState.phaseEndsAt, publicState.voteLockEndsAt]);

  useEffect(() => {
    setCrossedLocations({});
    setSelectedQuestionTarget('');
    setShowSpyGuessPanel(false);
    setSelectedGuessLocation('');
    setIsRoleHeld(false);
  }, [publicState.currentRound]);

  useEffect(() => {
    setShowSpyGuessPanel(false);
    setSelectedGuessLocation('');
  }, [publicState.phase]);

  useEffect(() => {
    setSelectedQuestionTarget('');
  }, [publicState.currentQuestionerId]);

  const effectiveNow = localNowMs + serverOffsetRef.current;
  const remainingMs =
    publicState.phaseEndsAt !== null ? Math.max(0, publicState.phaseEndsAt - effectiveNow) : null;
  const voteLockRemainingMs =
    publicState.voteLockEndsAt !== null
      ? Math.max(0, publicState.voteLockEndsAt - effectiveNow)
      : 0;

  const playerById = useMemo(
    () => new Map(publicState.players.map((p) => [p.id, p])),
    [publicState.players],
  );

  const me = playerById.get(currentPlayerId);
  const isMeEliminatedOrRemoved = Boolean(me?.isEliminated || me?.isRemoved);
  const isQuestioner = publicState.currentQuestionerId === currentPlayerId;
  const questioner = publicState.currentQuestionerId
    ? playerById.get(publicState.currentQuestionerId)
    : null;
  const answerer = publicState.currentAnswererId
    ? playerById.get(publicState.currentAnswererId)
    : null;

  const activeQuestionTargets = useMemo(() => {
    const others = publicState.players.filter(
      (p) => p.id !== currentPlayerId && p.isConnected && !p.isEliminated && !p.isRemoved,
    );
    return others;
  }, [currentPlayerId, publicState.players]);

  const canBypassDisallowed = activeQuestionTargets.length <= 1;

  const fellowSpyNames = useMemo(() => {
    if (!privateState?.fellowSpyIds.length) {
      return [];
    }
    return privateState.fellowSpyIds
      .map((id) => playerById.get(id)?.nickname)
      .filter((name): name is string => Boolean(name));
  }, [playerById, privateState?.fellowSpyIds]);

  const sortedScoreboard = useMemo(
    () => [...publicState.players].sort((a, b) => b.score - a.score),
    [publicState.players],
  );

  const toggleCrossLocation = (loc: string) => {
    setCrossedLocations((prev) => ({
      ...prev,
      [loc]: !prev[loc],
    }));
  };

  return (
    <div className="flex flex-col gap-4 pb-10">
      {/* Üst Bilgi Çubuğu */}
      <section className="flex flex-col gap-3 rounded-2xl border border-zinc-800 bg-zinc-900/95 p-4 shadow-lg">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="rounded-lg bg-violet-500/20 px-2.5 py-1 text-xs font-bold text-violet-300">
              Tur {publicState.currentRound}/{publicState.totalRounds}
            </span>
            <span className="rounded-lg bg-zinc-800 px-2.5 py-1 text-xs font-semibold text-zinc-200">
              {PHASE_LABELS[publicState.phase]}
            </span>
          </div>

          {remainingMs !== null ? (
            <div className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-1 font-mono text-sm font-bold text-amber-300">
              <Clock className="h-3.5 w-3.5" />
              {formatSeconds(remainingMs)}
            </div>
          ) : null}
        </div>

        {(publicState.phase === 'QUESTIONING' || publicState.phase === 'ROLE_REVEAL') && (
          <div className="grid grid-cols-2 gap-2 text-xs">
            <div className="rounded-xl border border-zinc-800 bg-zinc-950/80 px-3 py-2">
              <span className="text-zinc-400">Soran:</span>{' '}
              <strong className="text-white">{questioner?.nickname ?? '—'}</strong>
            </div>
            <div className="rounded-xl border border-zinc-800 bg-zinc-950/80 px-3 py-2">
              <span className="text-zinc-400">Son Cevaplayan:</span>{' '}
              <strong className="text-white">{answerer?.nickname ?? '—'}</strong>
            </div>
          </div>
        )}

        {publicState.statusMessage ? (
          <p className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs font-medium text-amber-200">
            {publicState.statusMessage}
          </p>
        ) : null}
      </section>

      {/* Basılı Tutulabilen Rol Kartı (Oyun aktifken) */}
      {publicState.phase !== 'ROUND_RESULT' && publicState.phase !== 'GAME_OVER' ? (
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
            className={`flex min-h-[108px] w-full touch-none select-none flex-col items-center justify-center gap-1.5 rounded-2xl border p-4 text-center transition ${
              isRoleHeld
                ? privateState?.isSpy
                  ? 'border-rose-500 bg-rose-500/20 text-rose-100'
                  : 'border-emerald-500 bg-emerald-500/20 text-emerald-100'
                : 'border-zinc-700 bg-zinc-900 text-zinc-200 active:scale-[0.99]'
            }`}
          >
            {isRoleHeld && privateState ? (
              privateState.isSpy ? (
                <>
                  <ShieldAlert className="h-6 w-6 text-rose-400" />
                  <span className="text-xl font-black tracking-wide">SEN AJANSIN!</span>
                  {fellowSpyNames.length > 0 ? (
                    <span className="text-xs text-rose-200">
                      Diğer Ajan: {fellowSpyNames.join(', ')}
                    </span>
                  ) : (
                    <span className="text-xs text-rose-200">
                      Fark edilmeden mekanı bulmaya çalış.
                    </span>
                  )}
                </>
              ) : (
                <>
                  <MapPin className="h-6 w-6 text-emerald-400" />
                  <span className="text-xs uppercase tracking-widest text-emerald-300">Mekan</span>
                  <span className="text-2xl font-black text-white">{privateState.location}</span>
                </>
              )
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

      {/* ROLE_REVEAL Fazı */}
      {publicState.phase === 'ROLE_REVEAL' ? (
        <section className="rounded-2xl border border-zinc-800 bg-zinc-900 p-5 text-center">
          <p className="text-sm font-semibold text-white">Roller dağıtıldı!</p>
          <p className="mt-1 text-xs text-zinc-400">
            Yukarıdaki karta basılı tutarak rolünü veya mekanı gizlice kontrol et. Süre dolunca soru
            turu başlayacak.
          </p>
        </section>
      ) : null}

      {/* QUESTIONING Fazı */}
      {publicState.phase === 'QUESTIONING' ? (
        <section className="flex flex-col gap-4 rounded-2xl border border-zinc-800 bg-zinc-900/90 p-5">
          {isMeEliminatedOrRemoved ? (
            <p className="rounded-xl bg-zinc-950 p-3 text-center text-xs text-zinc-400">
              Bu turdan elendin; turun tamamlanmasını bekleyebilirsin.
            </p>
          ) : isQuestioner ? (
            <div className="flex flex-col gap-3">
              <div className="flex items-center gap-2 text-sm font-bold text-violet-300">
                <HelpCircle className="h-4 w-4" />
                Sıra Sende! Bir Oyuncu Seç ve Sorunu Sor
              </div>

              <div className="grid grid-cols-2 gap-2">
                {activeQuestionTargets.map((player) => {
                  const isDisallowed =
                    !canBypassDisallowed &&
                    publicState.disallowedTargetIdForQuestioner === player.id;
                  const isSelected = selectedQuestionTarget === player.id;
                  return (
                    <button
                      key={player.id}
                      type="button"
                      disabled={isDisallowed || isActionPending}
                      onClick={() => setSelectedQuestionTarget(player.id)}
                      className={`min-h-[48px] rounded-xl border px-3 py-2 text-sm font-semibold transition ${
                        isSelected
                          ? 'border-violet-500 bg-violet-600 text-white'
                          : 'border-zinc-700 bg-zinc-950 text-zinc-200 hover:border-zinc-600'
                      } disabled:cursor-not-allowed disabled:opacity-40`}
                    >
                      {player.nickname}
                      {isDisallowed ? ' (Az önce sordu)' : ''}
                    </button>
                  );
                })}
              </div>

              <button
                type="button"
                disabled={!selectedQuestionTarget || isActionPending}
                onClick={() =>
                  void onAction({ type: 'ASK_QUESTION', targetPlayerId: selectedQuestionTarget })
                }
                className="min-h-[52px] w-full rounded-xl bg-violet-600 px-4 text-base font-bold text-white transition hover:bg-violet-500 disabled:cursor-not-allowed disabled:opacity-50"
              >
                Soruyu Sor
              </button>
            </div>
          ) : (
            <div className="rounded-xl bg-zinc-950/80 p-4 text-center text-sm text-zinc-300">
              <strong className="text-white">{questioner?.nickname ?? 'Sıradaki oyuncu'}</strong>{' '}
              sorusunu yöneltiyor...
            </div>
          )}

          {/* Oylama Başlat & Ajan Tahmin Butonları */}
          {!isMeEliminatedOrRemoved ? (
            <div className="flex flex-col gap-2.5 pt-1">
              <button
                type="button"
                disabled={
                  isActionPending ||
                  voteLockRemainingMs > 0 ||
                  Boolean(privateState?.hasUsedVoteCall)
                }
                onClick={() => void onAction({ type: 'START_VOTE' })}
                className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-xl border border-amber-500/40 bg-amber-500/15 px-4 text-sm font-bold text-amber-200 transition hover:bg-amber-500/25 disabled:cursor-not-allowed disabled:opacity-45"
              >
                <Vote className="h-4 w-4" />
                {privateState?.hasUsedVoteCall
                  ? 'Bu Turdaki Oylama Hakkını Kullandın'
                  : voteLockRemainingMs > 0
                    ? `Oylama Başlat (${Math.ceil(voteLockRemainingMs / 1000)} sn sonra)`
                    : 'Oylama Başlat (Turda 1 Hak)'}
              </button>

              {privateState?.isSpy ? (
                <div className="flex flex-col gap-2">
                  <button
                    type="button"
                    disabled={isActionPending}
                    onClick={() => setShowSpyGuessPanel((prev) => !prev)}
                    className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-xl border border-rose-500/40 bg-rose-500/15 px-4 text-sm font-bold text-rose-200 transition hover:bg-rose-500/25"
                  >
                    <Crosshair className="h-4 w-4" />
                    {showSpyGuessPanel ? 'Tahmin Panelini Kapat' : 'Mekanı Tahmin Et (Ajan)'}
                  </button>

                  {showSpyGuessPanel ? (
                    <div className="flex flex-col gap-2 rounded-xl border border-rose-500/30 bg-zinc-950 p-3">
                      <p className="text-xs text-rose-200">
                        Doğru bilirsen +3 puan kazanırsın; yanlış bilirsen turu kaybedersin!
                      </p>
                      <div className="grid max-h-56 grid-cols-2 gap-1.5 overflow-y-auto pr-1">
                        {publicState.locations.map((loc) => (
                          <button
                            key={loc}
                            type="button"
                            onClick={() => setSelectedGuessLocation(loc)}
                            className={`rounded-lg border px-2.5 py-2 text-left text-xs font-medium ${
                              selectedGuessLocation === loc
                                ? 'border-rose-500 bg-rose-600 text-white'
                                : 'border-zinc-800 bg-zinc-900 text-zinc-200'
                            }`}
                          >
                            {loc}
                          </button>
                        ))}
                      </div>
                      <button
                        type="button"
                        disabled={!selectedGuessLocation || isActionPending}
                        onClick={() =>
                          void onAction({
                            type: 'SPY_GUESS_LOCATION',
                            location: selectedGuessLocation,
                          })
                        }
                        className="h-12 w-full rounded-xl bg-rose-600 text-sm font-bold text-white disabled:opacity-50"
                      >
                        Tahmini Gönder
                      </button>
                    </div>
                  ) : null}
                </div>
              ) : null}
            </div>
          ) : null}
        </section>
      ) : null}

      {/* VOTING Fazı */}
      {publicState.phase === 'VOTING' ? (
        <section className="flex flex-col gap-4 rounded-2xl border border-zinc-800 bg-zinc-900/90 p-5">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base font-bold text-white">Ajan Kim? Oyunu Ver</h2>
            <span className="rounded-full bg-violet-500/20 px-3 py-1 text-xs font-semibold text-violet-300">
              Oy verenler: {publicState.votedCount}/{publicState.totalEligibleVoters}
            </span>
          </div>

          {isMeEliminatedOrRemoved ? (
            <p className="text-xs text-zinc-400">Elendiğin için bu oylamaya katılamazsın.</p>
          ) : (
            <div className="flex flex-col gap-2">
              {publicState.players
                .filter((p) => p.id !== currentPlayerId && !p.isEliminated && !p.isRemoved)
                .map((player) => {
                  const isMyVote = privateState?.myVoteTargetId === player.id;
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
                Oylama bitene kadar oyunu değiştirebilirsin. Beraberlikte ajanlar kazanır.
              </p>
            </div>
          )}
        </section>
      ) : null}

      {/* GUESS Fazı */}
      {publicState.phase === 'GUESS' ? (
        <section className="flex flex-col gap-3 rounded-2xl border border-rose-500/40 bg-rose-500/10 p-5">
          {publicState.guessingSpyId === currentPlayerId ? (
            <>
              <h2 className="text-base font-bold text-rose-100">
                Yakalandın! Son Şans: Mekanı Tahmin Et
              </h2>
              <p className="text-xs text-rose-200/90">
                Doğru mekanı seçersen ajanlar +3 puanla kazanır!
              </p>
              <div className="grid max-h-60 grid-cols-2 gap-1.5 overflow-y-auto pr-1">
                {publicState.locations.map((loc) => (
                  <button
                    key={loc}
                    type="button"
                    onClick={() => setSelectedGuessLocation(loc)}
                    className={`rounded-lg border px-2.5 py-2 text-left text-xs font-medium ${
                      selectedGuessLocation === loc
                        ? 'border-rose-400 bg-rose-600 text-white'
                        : 'border-zinc-800 bg-zinc-950 text-zinc-200'
                    }`}
                  >
                    {loc}
                  </button>
                ))}
              </div>
              <button
                type="button"
                disabled={!selectedGuessLocation || isActionPending}
                onClick={() =>
                  void onAction({ type: 'SUBMIT_GUESS', location: selectedGuessLocation })
                }
                className="min-h-[52px] w-full rounded-xl bg-rose-600 font-bold text-white disabled:opacity-50"
              >
                Son Tahmini Gönder
              </button>
            </>
          ) : (
            <div className="text-center">
              <h2 className="text-base font-bold text-white">
                Yakalanan Ajan Mekanı Tahmin Ediyor
              </h2>
              <p className="mt-1 text-xs text-zinc-300">
                <strong>
                  {playerById.get(publicState.guessingSpyId ?? '')?.nickname ?? 'Ajan'}
                </strong>{' '}
                doğru mekanı bulmaya çalışıyor...
              </p>
            </div>
          )}
        </section>
      ) : null}

      {/* ROUND_RESULT veya GAME_OVER Fazı */}
      {(publicState.phase === 'ROUND_RESULT' || publicState.phase === 'GAME_OVER') &&
      publicState.roundResult ? (
        <section className="flex flex-col gap-4 rounded-2xl border border-zinc-800 bg-zinc-900/95 p-5 shadow-xl">
          <div
            className={`rounded-xl border p-4 text-center ${
              publicState.roundResult.winner === 'spies'
                ? 'border-rose-500/40 bg-rose-500/15 text-rose-100'
                : 'border-emerald-500/40 bg-emerald-500/15 text-emerald-100'
            }`}
          >
            <div className="text-xs font-bold uppercase tracking-widest">
              {publicState.phase === 'GAME_OVER' ? 'Oyun Sonucu' : 'Tur Sonucu'}
            </div>
            <div className="mt-1 text-xl font-black">
              {publicState.roundResult.winner === 'spies'
                ? 'Ajanlar Kazandı!'
                : 'Ajan Olmayanlar Kazandı!'}
            </div>
            <p className="mt-1 text-xs opacity-90">{publicState.roundResult.reason}</p>
          </div>

          <div className="grid grid-cols-2 gap-2 text-sm">
            <div className="rounded-xl border border-zinc-800 bg-zinc-950 p-3">
              <div className="text-xs text-zinc-400">Gerçek Mekan</div>
              <div className="mt-0.5 font-bold text-emerald-300">
                {publicState.roundResult.location}
              </div>
            </div>
            <div className="rounded-xl border border-zinc-800 bg-zinc-950 p-3">
              <div className="text-xs text-zinc-400">Ajan(lar)</div>
              <div className="mt-0.5 font-bold text-rose-300">
                {publicState.roundResult.spyIds
                  .map((id) => playerById.get(id)?.nickname ?? 'Bilinmeyen')
                  .join(', ')}
              </div>
            </div>
          </div>

          {publicState.roundResult.votes.length > 0 ? (
            <div className="flex flex-col gap-2">
              <h3 className="text-xs font-bold uppercase tracking-wider text-zinc-400">
                Kullanılan Oylar
              </h3>
              <ul className="flex flex-col gap-1.5 text-xs">
                {publicState.roundResult.votes.map((vote) => (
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

          <div className="flex flex-col gap-2">
            <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-zinc-400">
              <Trophy className="h-3.5 w-3.5 text-amber-400" />
              Puan Tablosu
            </div>
            <ul className="flex flex-col gap-1.5">
              {sortedScoreboard.map((player, index) => {
                const roundPts = publicState.roundResult?.roundPointsByPlayerId[player.id] ?? 0;
                return (
                  <li
                    key={player.id}
                    className="flex items-center justify-between rounded-xl border border-zinc-800 bg-zinc-950 px-3.5 py-2.5 text-sm"
                  >
                    <div className="flex min-w-0 flex-1 items-center gap-2">
                      <span className="shrink-0 font-mono text-xs text-zinc-500">#{index + 1}</span>
                      <PlayerBadge
                        playerId={player.id}
                        nickname={player.nickname}
                        isSelf={player.id === currentPlayerId}
                        isEliminated={player.isEliminated}
                        size="sm"
                        className="min-w-0 flex-1"
                      />
                    </div>
                    <div className="flex items-center gap-2">
                      {roundPts > 0 ? (
                        <span className="rounded-md bg-emerald-500/15 px-2 py-0.5 text-xs font-semibold text-emerald-300">
                          +{roundPts}
                        </span>
                      ) : null}
                      <span className="font-mono font-bold text-amber-300">{player.score} p</span>
                    </div>
                  </li>
                );
              })}
            </ul>
          </div>

          {isHost ? (
            <div className="flex flex-col gap-2 pt-1">
              {publicState.phase === 'ROUND_RESULT' ? (
                <button
                  type="button"
                  disabled={isActionPending}
                  onClick={() => void onAction({ type: 'NEXT_ROUND' })}
                  className="h-14 w-full rounded-xl bg-violet-600 font-bold text-white transition hover:bg-violet-500 disabled:opacity-50"
                >
                  {publicState.currentRound < publicState.totalRounds
                    ? 'Sonraki Tura Geç'
                    : 'Final Skorunu Göster'}
                </button>
              ) : null}

              <button
                type="button"
                disabled={isActionPending}
                onClick={() => void onReturnToLobby()}
                className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-xl border border-zinc-700 bg-zinc-800 font-semibold text-zinc-100 transition hover:bg-zinc-700 disabled:opacity-50"
              >
                <RotateCcw className="h-4 w-4" />
                Lobiye Dön
              </button>
            </div>
          ) : null}
        </section>
      ) : null}

      {/* Yerel Mekan Eleme Listesi (Sadece bu cihazda tutulur) */}
      <section className="flex flex-col gap-2.5 rounded-2xl border border-zinc-800 bg-zinc-900/80 p-4">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-sm font-bold text-white">Mekan Listesi</h3>
          <span className="text-[11px] text-zinc-400">Dokunarak üstünü çiz (yerel not)</span>
        </div>
        <div className="grid grid-cols-2 gap-1.5">
          {publicState.locations.map((loc) => {
            const isCrossed = Boolean(crossedLocations[loc]);
            return (
              <button
                key={loc}
                type="button"
                onClick={() => toggleCrossLocation(loc)}
                className={`min-h-[38px] rounded-lg border px-2.5 py-1.5 text-left text-xs font-medium transition ${
                  isCrossed
                    ? 'border-zinc-800 bg-zinc-950/40 text-zinc-500 line-through'
                    : 'border-zinc-800 bg-zinc-950 text-zinc-200 hover:border-zinc-700'
                }`}
              >
                {loc}
              </button>
            );
          })}
        </div>
      </section>
    </div>
  );
}
