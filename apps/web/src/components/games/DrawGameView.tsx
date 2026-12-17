'use client';

import {
  DRAW_GAME_ID,
  DRAW_MAX_GUESS_LENGTH,
  DRAW_MIN_GUESS_LENGTH,
  type DrawCanvasSnapshot,
  type DrawGamePhase,
  type DrawGamePrivateState,
  type DrawGamePublicState,
  type DrawStreamEvent,
  type GameStreamPayload,
  type GameStreamSnapshotPayload,
} from '@parti/shared';
import {
  Award,
  CheckCircle2,
  Clock,
  Medal,
  Paintbrush,
  RotateCcw,
  Send,
  Trophy,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { PlayerBadge } from '../PlayerBadge';
import { DrawingCanvas, type CanvasStrokePayload } from './DrawingCanvas';

interface DrawGameViewProps {
  publicState: DrawGamePublicState;
  privateState: DrawGamePrivateState | null;
  streamSnapshot: GameStreamSnapshotPayload | null;
  currentPlayerId: string;
  isHost: boolean;
  isActionPending: boolean;
  onAction: (action: unknown) => Promise<void>;
  onSendStream: (payload: unknown) => void;
  onSubscribeStream: (listener: (payload: GameStreamPayload) => void) => () => void;
  onReturnToLobby: () => Promise<void>;
}

const PHASE_LABELS: Record<DrawGamePhase, string> = {
  WORD_PICK: 'Kelime Seçimi',
  DRAWING: 'Çizim',
  TURN_RESULT: 'Tur Sonucu',
  GAME_OVER: 'Oyun Bitti',
};

function formatSeconds(ms: number): string {
  const totalSec = Math.max(0, Math.ceil(ms / 1000));
  const min = Math.floor(totalSec / 60);
  const sec = totalSec % 60;
  return `${min.toString().padStart(2, '0')}:${sec.toString().padStart(2, '0')}`;
}

export function DrawGameView({
  publicState,
  privateState,
  streamSnapshot,
  currentPlayerId,
  isHost,
  isActionPending,
  onAction,
  onSendStream,
  onSubscribeStream,
  onReturnToLobby,
}: DrawGameViewProps) {
  const [guessInput, setGuessInput] = useState('');
  const [localNowMs, setLocalNowMs] = useState<number>(() => Date.now());

  const serverOffsetRef = useRef<number>(publicState.serverNow - Date.now());
  const turnIdRef = useRef<number>(publicState.turnId);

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
    turnIdRef.current = publicState.turnId;
    setGuessInput('');
  }, [publicState.turnId]);

  const snapshotStrokes = useMemo(() => {
    if (!streamSnapshot || streamSnapshot.gameId !== DRAW_GAME_ID) {
      return null;
    }
    const snap = streamSnapshot.snapshot as DrawCanvasSnapshot | null;
    if (!snap || snap.turnId !== publicState.turnId) {
      return null;
    }
    return snap.strokes;
  }, [streamSnapshot, publicState.turnId]);

  const handleEmitStrokeEvent = useCallback(
    (ev: CanvasStrokePayload) => {
      onSendStream({
        ...ev,
        turnId: turnIdRef.current,
      });
    },
    [onSendStream],
  );

  const subscribeCanvasEvents = useCallback(
    (listener: (event: CanvasStrokePayload) => void) =>
      onSubscribeStream((message) => {
        if (message.gameId !== DRAW_GAME_ID) {
          return;
        }
        const ev = message.payload as DrawStreamEvent;
        if (!ev || ev.turnId !== turnIdRef.current) {
          return;
        }
        listener(ev);
      }),
    [onSubscribeStream],
  );

  const isDrawer = Boolean(privateState?.isDrawer);

  const handleSubmitGuess = (event: FormEvent) => {
    event.preventDefault();
    const trimmed = guessInput.trim();
    if (trimmed.length < DRAW_MIN_GUESS_LENGTH || trimmed.length > DRAW_MAX_GUESS_LENGTH) {
      return;
    }
    setGuessInput('');
    void onAction({ type: 'SUBMIT_GUESS', text: trimmed });
  };

  const effectiveNow = localNowMs + serverOffsetRef.current;
  const remainingMs =
    publicState.phaseEndsAt !== null ? Math.max(0, publicState.phaseEndsAt - effectiveNow) : null;

  const currentDrawer = publicState.players.find((p) => p.id === publicState.currentDrawerId);
  const me = publicState.players.find((p) => p.id === currentPlayerId);
  const isMeRemoved = Boolean(me?.isRemoved);

  const sortedScoreboard = useMemo(
    () => [...publicState.players].sort((a, b) => b.score - a.score),
    [publicState.players],
  );
  const topScore = sortedScoreboard[0]?.score ?? 0;
  const reversedGuesses = useMemo(() => [...publicState.guesses].reverse(), [publicState.guesses]);

  return (
    <div className="flex flex-col gap-3 pb-6">
      {/* Üst Bilgi Çubuğu */}
      <section className="flex flex-col gap-2 rounded-2xl border border-zinc-800 bg-zinc-900/95 p-3.5 shadow-lg">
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

        {publicState.phase === 'DRAWING' ? (
          <div className="flex items-center justify-between gap-2 rounded-xl border border-zinc-800 bg-zinc-950/90 px-3.5 py-2">
            {isDrawer ? (
              <>
                <span className="text-xs text-zinc-400">Çizeceğin kelime:</span>
                <strong className="text-base font-black tracking-wide text-emerald-300">
                  {privateState?.chosenWord ?? '...'}
                </strong>
              </>
            ) : (
              <>
                <span className="rounded-md bg-zinc-800 px-2 py-0.5 text-[11px] font-medium text-zinc-300">
                  {publicState.wordCategory ?? 'İpucu'}
                </span>
                <span className="font-mono text-sm font-bold tracking-wider text-white">
                  {publicState.wordMask ?? ''}
                </span>
              </>
            )}
          </div>
        ) : null}

        {publicState.statusMessage ? (
          <p className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs font-medium text-amber-200">
            {publicState.statusMessage}
          </p>
        ) : null}
      </section>

      {/* WORD_PICK */}
      {publicState.phase === 'WORD_PICK' ? (
        <section className="flex flex-col gap-3 rounded-2xl border border-zinc-800 bg-zinc-900 p-5 text-center">
          {isDrawer ? (
            <>
              <h2 className="text-base font-bold text-white">Çizmek İçin Bir Kelime Seç</h2>
              <p className="text-xs text-zinc-400">
                10 saniye içinde seçmezsen otomatik bir kelime seçilir.
              </p>
              <div className="flex flex-col gap-2.5 pt-1">
                {(privateState?.wordChoices ?? []).map((word) => (
                  <button
                    key={word}
                    type="button"
                    disabled={isActionPending}
                    onClick={() => void onAction({ type: 'PICK_WORD', word })}
                    className="h-14 w-full rounded-xl border border-violet-500/40 bg-violet-600/20 text-base font-bold text-white transition hover:bg-violet-600/35 active:scale-[0.99] disabled:opacity-50"
                  >
                    {word}
                  </button>
                ))}
              </div>
            </>
          ) : (
            <>
              <Paintbrush className="mx-auto h-7 w-7 text-violet-400" />
              <p className="text-base font-bold text-white">
                {currentDrawer?.nickname ?? 'Çizen'} kelime seçiyor...
              </p>
              <p className="text-xs text-zinc-400">Az sonra çizim başlayacak!</p>
            </>
          )}
        </section>
      ) : null}

      {/* DRAWING Fazı: Ortak 4:3 Tuval + Çizen Araçları / Tahmin Akışı */}
      {publicState.phase === 'DRAWING' ? (
        <>
          <DrawingCanvas
            readOnly={!isDrawer}
            resetKey={publicState.turnId}
            snapshotStrokes={snapshotStrokes}
            onEmitStrokeEvent={handleEmitStrokeEvent}
            subscribeExternalEvents={subscribeCanvasEvents}
          />

          {!isDrawer ? (
            <section className="flex flex-col gap-2.5 rounded-2xl border border-zinc-800 bg-zinc-900/95 p-3.5">
              {privateState?.closeGuessMessage ? (
                <div className="rounded-lg border border-amber-500/40 bg-amber-500/15 px-3 py-1.5 text-center text-xs font-bold text-amber-200">
                  {privateState.closeGuessMessage}
                </div>
              ) : null}

              {privateState?.hasGuessed ? (
                <div className="flex items-center justify-center gap-2 rounded-xl border border-emerald-500/40 bg-emerald-500/15 px-3 py-2.5 text-sm font-bold text-emerald-200">
                  <CheckCircle2 className="h-4 w-4" />
                  Doğru bildin! Diğer oyuncular bekleniyor...
                </div>
              ) : !isMeRemoved ? (
                <form onSubmit={handleSubmitGuess} className="flex gap-2">
                  <input
                    type="text"
                    enterKeyHint="send"
                    maxLength={DRAW_MAX_GUESS_LENGTH}
                    value={guessInput}
                    onChange={(e) => setGuessInput(e.target.value)}
                    placeholder="Tahminini yaz..."
                    className="h-12 min-w-0 flex-1 rounded-xl border border-zinc-700 bg-zinc-950 px-3.5 text-base text-white placeholder:text-zinc-500 focus:border-violet-500 focus:outline-none"
                  />
                  <button
                    type="submit"
                    disabled={isActionPending || guessInput.trim().length < DRAW_MIN_GUESS_LENGTH}
                    className="inline-flex h-12 shrink-0 items-center justify-center gap-1.5 rounded-xl bg-violet-600 px-4 text-sm font-bold text-white transition hover:bg-violet-500 disabled:opacity-50"
                  >
                    <Send className="h-4 w-4" />
                    Gönder
                  </button>
                </form>
              ) : null}

              {/* Akan Tahmin Listesi (Düz metin) */}
              <div className="max-h-32 overflow-y-auto rounded-xl border border-zinc-800 bg-zinc-950/80 p-2.5">
                {reversedGuesses.length === 0 ? (
                  <p className="text-center text-xs text-zinc-500">Henüz tahmin yok.</p>
                ) : (
                  <ul className="flex flex-col gap-1 text-xs">
                    {reversedGuesses.map((g) => (
                      <li
                        key={g.id}
                        className={
                          g.kind === 'correct'
                            ? 'rounded-md bg-emerald-500/15 px-2 py-1 font-bold text-emerald-300'
                            : 'px-2 py-0.5 text-zinc-300'
                        }
                      >
                        {g.kind === 'correct' ? (
                          <span>{g.nickname} bildi!</span>
                        ) : (
                          <span>
                            <strong className="text-white">{g.nickname}:</strong> {g.text}
                          </span>
                        )}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </section>
          ) : null}
        </>
      ) : null}

      {/* TURN_RESULT */}
      {publicState.phase === 'TURN_RESULT' && publicState.turnResult ? (
        <section className="flex flex-col gap-4 rounded-2xl border border-zinc-800 bg-zinc-900/95 p-5 shadow-xl">
          <div className="rounded-xl border border-emerald-500/40 bg-emerald-500/15 p-4 text-center">
            <div className="text-xs font-bold uppercase tracking-widest text-emerald-300">
              Tur Kelimesi
            </div>
            <div className="mt-1 text-2xl font-black text-white">{publicState.turnResult.word}</div>
            <p className="mt-1 text-xs text-emerald-100/80">{publicState.turnResult.reason}</p>
          </div>

          {publicState.turnResult.correctGuessers.length > 0 ? (
            <div className="flex flex-col gap-1.5">
              <h3 className="text-xs font-bold uppercase tracking-wider text-zinc-400">
                Doğru Bilenler
              </h3>
              <ul className="flex flex-col gap-1.5 text-xs">
                {publicState.turnResult.correctGuessers.map((g) => (
                  <li
                    key={g.playerId}
                    className="flex items-center justify-between rounded-lg bg-zinc-950 px-3 py-2 text-zinc-200"
                  >
                    <span>
                      #{g.order} <strong>{g.nickname}</strong>
                    </span>
                    <span className="font-mono font-bold text-emerald-300">+{g.points} p</span>
                  </li>
                ))}
              </ul>
            </div>
          ) : (
            <p className="text-center text-xs text-zinc-400">Bu turda kimse kelimeyi bilemedi.</p>
          )}

          <div className="flex flex-col gap-1.5">
            <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-zinc-400">
              <Trophy className="h-3.5 w-3.5 text-amber-400" />
              Skorlar
            </div>
            <ul className="flex flex-col gap-1.5">
              {sortedScoreboard.map((player, index) => {
                const turnPts = publicState.turnResult?.turnPointsByPlayerId[player.id] ?? 0;
                return (
                  <li
                    key={player.id}
                    className="flex items-center justify-between gap-2 rounded-xl border border-zinc-800 bg-zinc-950 px-3.5 py-2 text-sm"
                  >
                    <div className="flex min-w-0 flex-1 items-center gap-2">
                      <span className="shrink-0 font-mono text-xs text-zinc-500">#{index + 1}</span>
                      <PlayerBadge
                        playerId={player.id}
                        nickname={player.nickname}
                        isSelf={player.id === currentPlayerId}
                        size="xs"
                        className="min-w-0 flex-1"
                      />
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      {turnPts > 0 ? (
                        <span className="rounded-md bg-emerald-500/15 px-2 py-0.5 text-xs font-semibold text-emerald-300">
                          +{turnPts}
                        </span>
                      ) : null}
                      <span className="font-mono font-bold text-amber-300">{player.score} p</span>
                    </div>
                  </li>
                );
              })}
            </ul>
          </div>
        </section>
      ) : null}

      {/* GAME_OVER */}
      {publicState.phase === 'GAME_OVER' ? (
        <section className="flex flex-col gap-5 rounded-2xl border border-zinc-800 bg-zinc-900/95 p-5 shadow-xl">
          <div className="text-center">
            <Award className="mx-auto h-8 w-8 text-amber-400" />
            <h2 className="mt-2 text-2xl font-black text-white">Oyun Sona Erdi!</h2>
            <p className="mt-1 text-xs text-zinc-400">
              {sortedScoreboard
                .filter((p) => p.score === topScore)
                .map((p) => p.nickname)
                .join(', ')}{' '}
              ({topScore} puan) birinci oldu!
            </p>
          </div>

          <div className="grid grid-cols-3 gap-2">
            {sortedScoreboard.slice(0, 3).map((player, idx) => (
              <div
                key={player.id}
                className={`flex flex-col items-center rounded-xl border p-3 text-center ${
                  idx === 0 ? 'border-amber-500/50 bg-amber-500/15' : 'border-zinc-800 bg-zinc-950'
                }`}
              >
                <Medal
                  className={`h-5 w-5 ${
                    idx === 0 ? 'text-amber-400' : idx === 1 ? 'text-zinc-300' : 'text-amber-700'
                  }`}
                />
                <span className="mt-1 w-full truncate text-xs font-bold text-white">
                  {player.nickname}
                </span>
                <span className="mt-0.5 font-mono text-sm font-black text-amber-300">
                  {player.score} p
                </span>
              </div>
            ))}
          </div>

          <ul className="flex flex-col gap-1.5">
            {sortedScoreboard.map((player, index) => (
              <li
                key={player.id}
                className={`flex items-center justify-between rounded-xl border px-3.5 py-2.5 text-sm ${
                  player.score === topScore
                    ? 'border-amber-500/40 bg-amber-500/10'
                    : 'border-zinc-800 bg-zinc-950'
                }`}
              >
                <div className="flex min-w-0 flex-1 items-center gap-2">
                  <span className="shrink-0 font-mono text-xs text-zinc-500">#{index + 1}</span>
                  <PlayerBadge
                    playerId={player.id}
                    nickname={player.nickname}
                    isSelf={player.id === currentPlayerId}
                    size="sm"
                    className="min-w-0 flex-1"
                  />
                </div>
                <span className="font-mono font-bold text-amber-300">{player.score} p</span>
              </li>
            ))}
          </ul>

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
