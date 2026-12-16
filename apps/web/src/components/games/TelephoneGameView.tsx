'use client';

import {
  TELEPHONE_GAME_ID,
  TELEPHONE_MAX_POINTS_ACTIVE,
  TELEPHONE_MAX_TEXT_LENGTH,
  TELEPHONE_MIN_TEXT_LENGTH,
  TELEPHONE_PROMPTS,
  type GameStreamSnapshotPayload,
  type TelephoneGamePhase,
  type TelephoneGamePrivateState,
  type TelephoneGamePublicState,
  type TelephoneStreamSnapshot,
} from '@parti/shared';
import {
  CheckCircle2,
  ChevronRight,
  Clock,
  Dices,
  Loader2,
  Pencil,
  RotateCcw,
  Sparkles,
  Type,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { PlayerBadge } from '../PlayerBadge';
import { DrawingCanvas, type CanvasStrokePayload } from './DrawingCanvas';

interface TelephoneGameViewProps {
  publicState: TelephoneGamePublicState;
  privateState: TelephoneGamePrivateState | null;
  streamSnapshot: GameStreamSnapshotPayload | null;
  isHost: boolean;
  isActionPending: boolean;
  actionError?: string | null;
  onClearError?: () => void;
  onAction: (action: unknown) => Promise<void>;
  onSendStream: (payload: unknown) => void;
  onReturnToLobby: () => Promise<void>;
}

const PHASE_LABELS: Record<TelephoneGamePhase, string> = {
  WRITE_FIRST: 'İlk Cümle',
  DRAW: 'Çizim',
  GUESS: 'Tahmin',
  REVEAL: 'Zincir Gösterimi',
  GAME_OVER: 'Oyun Bitti',
};

function formatSeconds(ms: number): string {
  const totalSec = Math.max(0, Math.ceil(ms / 1000));
  const min = Math.floor(totalSec / 60);
  const sec = totalSec % 60;
  return `${min.toString().padStart(2, '0')}:${sec.toString().padStart(2, '0')}`;
}

export function TelephoneGameView({
  publicState,
  privateState,
  streamSnapshot,
  isHost,
  isActionPending,
  actionError,
  onClearError,
  onAction,
  onSendStream,
  onReturnToLobby,
}: TelephoneGameViewProps) {
  const [textInput, setTextInput] = useState('');
  const [localNowMs, setLocalNowMs] = useState<number>(() => Date.now());
  const [snapshotsByKey, setSnapshotsByKey] = useState<Record<string, TelephoneStreamSnapshot>>({});
  const serverOffsetRef = useRef<number>(publicState.serverNow - Date.now());
  const stepIdRef = useRef<number>(publicState.stepId);
  const onClearErrorRef = useRef(onClearError);
  onClearErrorRef.current = onClearError;
  const prevStepKeyRef = useRef<string>('');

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
    stepIdRef.current = publicState.stepId;
    const stepKey = `${publicState.stepId}:${publicState.phase}`;
    const submittedText = privateState?.mySubmittedText;
    if (prevStepKeyRef.current !== stepKey) {
      prevStepKeyRef.current = stepKey;
      setTextInput(submittedText ?? '');
      onClearErrorRef.current?.();
      return;
    }
    if (submittedText) {
      setTextInput(submittedText);
    }
  }, [publicState.stepId, publicState.phase, privateState?.mySubmittedText]);

  useEffect(() => {
    if (!streamSnapshot || streamSnapshot.gameId !== TELEPHONE_GAME_ID) {
      return;
    }
    const snap = streamSnapshot.snapshot as TelephoneStreamSnapshot | null;
    if (!snap || !snap.snapshotKey) {
      return;
    }
    setSnapshotsByKey((prev) => ({
      ...prev,
      [snap.snapshotKey]: snap,
    }));
  }, [streamSnapshot]);

  const handleEmitStrokeEvent = useCallback(
    (ev: CanvasStrokePayload) => {
      onSendStream({
        ...ev,
        stepId: stepIdRef.current,
      });
    },
    [onSendStream],
  );

  const effectiveNow = localNowMs + serverOffsetRef.current;
  const remainingMs =
    publicState.phaseEndsAt !== null ? Math.max(0, publicState.phaseEndsAt - effectiveNow) : null;

  const cleanedTextLength = textInput.trim().replace(/\s+/g, ' ').length;

  const draftSnapshot = useMemo(() => {
    const key = `draft:${publicState.stepId}`;
    const snap = snapshotsByKey[key];
    return snap && snap.mode === 'draft' ? snap.strokes : null;
  }, [publicState.stepId, snapshotsByKey]);

  const sourceSnapshot = useMemo(() => {
    const key = `step:${publicState.stepId}`;
    const snap = snapshotsByKey[key];
    return snap && snap.mode === 'source' ? snap : null;
  }, [publicState.stepId, snapshotsByKey]);

  const revealSnapshot = useMemo(() => {
    if (!publicState.reveal || !publicState.reveal.snapshotKey) {
      return null;
    }
    const snap = snapshotsByKey[publicState.reveal.snapshotKey];
    return snap && snap.mode === 'reveal' ? snap : null;
  }, [publicState.reveal, snapshotsByKey]);

  const handleRandomPrompt = () => {
    if (TELEPHONE_PROMPTS.length === 0) {
      return;
    }
    const candidates = TELEPHONE_PROMPTS.filter((p) => p !== textInput.trim());
    const pool = candidates.length > 0 ? candidates : TELEPHONE_PROMPTS;
    const picked = pool[Math.floor(Math.random() * pool.length)] ?? pool[0]!;
    setTextInput(picked);
    onClearError?.();
  };

  const handleSubmitText = (event: FormEvent) => {
    event.preventDefault();
    if (
      cleanedTextLength < TELEPHONE_MIN_TEXT_LENGTH ||
      cleanedTextLength > TELEPHONE_MAX_TEXT_LENGTH
    ) {
      return;
    }
    void onAction({ type: 'SUBMIT_TEXT', text: textInput });
  };

  if (publicState.phase === 'GAME_OVER') {
    return (
      <div className="flex flex-col gap-5 pb-8">
        <section className="flex flex-col items-center gap-3 rounded-2xl border border-violet-500/40 bg-gradient-to-b from-violet-500/15 to-zinc-900 p-6 text-center">
          <Sparkles className="h-10 w-10 text-violet-400" />
          <h2 className="text-2xl font-black text-white">Çizim Telefonu Bitti!</h2>
          <p className="text-sm text-zinc-300">
            {publicState.statusMessage ?? 'Tüm komik zincirler gösterildi!'}
          </p>
        </section>

        {isHost ? (
          <button
            type="button"
            disabled={isActionPending}
            onClick={() => void onReturnToLobby()}
            className="inline-flex h-14 w-full items-center justify-center gap-2 rounded-xl bg-violet-600 text-base font-bold text-white transition hover:bg-violet-500 active:scale-[0.99] disabled:opacity-50"
          >
            <RotateCcw className="h-5 w-5" />
            Lobiye Dön
          </button>
        ) : (
          <p className="text-center text-xs text-zinc-400">
            Oda kurucusunun lobiye dönmesi bekleniyor...
          </p>
        )}
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4 pb-8">
      {/* Üst Bilgi Çubuğu */}
      <section className="flex flex-col gap-2 rounded-2xl border border-zinc-800 bg-zinc-900/95 p-3.5 shadow-lg">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            {publicState.phase !== 'REVEAL' ? (
              <span className="rounded-lg bg-violet-500/20 px-2.5 py-1 text-xs font-bold text-violet-300">
                Adım {publicState.stepIndex + 1}/{publicState.totalSteps}
              </span>
            ) : (
              <span className="rounded-lg bg-amber-500/20 px-2.5 py-1 text-xs font-bold text-amber-300">
                Zincir {(publicState.reveal?.chainIndex ?? 0) + 1}/
                {publicState.reveal?.totalChains ?? 1}
              </span>
            )}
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

        {publicState.phase !== 'REVEAL' ? (
          <div className="flex items-center justify-between text-xs text-zinc-400">
            <span>
              Hazır olan: <strong className="text-white">{publicState.doneCount}</strong>/
              {publicState.totalActiveCount} kişi bitirdi
            </span>
          </div>
        ) : null}
      </section>

      {/* Bekleme Ekranı (Adımı Bitiren Oyuncu) */}
      {publicState.phase !== 'REVEAL' && privateState?.isDone ? (
        <section className="flex flex-col items-center gap-3 rounded-2xl border border-emerald-500/40 bg-emerald-500/10 p-6 text-center">
          <CheckCircle2 className="h-9 w-9 text-emerald-400" />
          <h2 className="text-lg font-black text-white">Harika, gönderildi!</h2>
          <p className="text-sm text-emerald-100/90">
            {publicState.doneCount}/{publicState.totalActiveCount} kişi bitirdi
          </p>
          <p className="text-xs text-zinc-400">Diğer oyuncuların tamamlaması bekleniyor...</p>
        </section>
      ) : null}

      {/* WRITE_FIRST: İlk Cümle Yazma */}
      {publicState.phase === 'WRITE_FIRST' && !privateState?.isDone ? (
        <section className="flex flex-col gap-4 rounded-2xl border border-zinc-800 bg-zinc-900/95 p-5 shadow-xl">
          <div className="flex items-center gap-2">
            <Type className="h-5 w-5 text-violet-400" />
            <h2 className="text-lg font-black text-white">İlk Cümleni Yaz</h2>
          </div>
          <p className="text-xs text-zinc-400">
            Diğerlerinin çizmesini istediğin komik ve çizilebilir bir cümle yaz ya da rastgele öneri
            al!
          </p>

          <form onSubmit={handleSubmitText} className="flex flex-col gap-3">
            <div className="flex flex-col gap-1.5">
              <textarea
                rows={3}
                maxLength={TELEPHONE_MAX_TEXT_LENGTH}
                value={textInput}
                onChange={(e) => {
                  setTextInput(e.target.value);
                  onClearError?.();
                }}
                placeholder="Örn: Uzayda çay demleyen astronot..."
                className="w-full resize-none rounded-xl border border-zinc-700 bg-zinc-950 p-3.5 text-base font-medium text-white placeholder:text-zinc-500 focus:border-violet-500 focus:outline-none"
              />
              <div className="flex items-center justify-between text-xs text-zinc-400">
                <span>
                  {cleanedTextLength}/{TELEPHONE_MAX_TEXT_LENGTH} karakter
                </span>
                {actionError ? (
                  <span className="font-semibold text-rose-400">{actionError}</span>
                ) : null}
              </div>
            </div>

            <button
              type="button"
              disabled={isActionPending}
              onClick={handleRandomPrompt}
              className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-xl border border-zinc-700 bg-zinc-800/80 text-sm font-bold text-zinc-100 transition hover:bg-zinc-800 active:scale-[0.99]"
            >
              <Dices className="h-4 w-4 text-violet-400" />
              Rastgele Cümle Ver
            </button>

            <button
              type="submit"
              disabled={
                isActionPending ||
                cleanedTextLength < TELEPHONE_MIN_TEXT_LENGTH ||
                cleanedTextLength > TELEPHONE_MAX_TEXT_LENGTH
              }
              className="h-14 w-full rounded-xl bg-violet-600 text-base font-bold text-white transition hover:bg-violet-500 active:scale-[0.99] disabled:opacity-50"
            >
              Bitti
            </button>
          </form>
        </section>
      ) : null}

      {/* DRAW: Kaynak Cümleyi Çiz */}
      {publicState.phase === 'DRAW' && !privateState?.isDone ? (
        <div className="flex flex-col gap-3">
          <section className="flex flex-col gap-1 rounded-2xl border border-violet-500/40 bg-violet-500/10 p-4 text-center">
            <span className="flex items-center justify-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-violet-300">
              <Pencil className="h-3.5 w-3.5" />
              Bunu Çiz
            </span>
            <p className="break-words text-lg font-black text-white">
              {privateState?.sourceText ?? '...'}
            </p>
          </section>

          <DrawingCanvas
            readOnly={false}
            resetKey={`draw:${publicState.stepId}`}
            snapshotStrokes={draftSnapshot}
            minPointDistance={4}
            maxPoints={TELEPHONE_MAX_POINTS_ACTIVE}
            onEmitStrokeEvent={handleEmitStrokeEvent}
          />

          <button
            type="button"
            disabled={isActionPending}
            onClick={() => void onAction({ type: 'FINISH_DRAWING' })}
            className="h-14 w-full rounded-xl bg-emerald-600 text-base font-bold text-white transition hover:bg-emerald-500 active:scale-[0.99] disabled:opacity-50"
          >
            Bitti
          </button>
        </div>
      ) : null}

      {/* GUESS: Çizimi Tahmin Et */}
      {publicState.phase === 'GUESS' && !privateState?.isDone ? (
        <div className="flex flex-col gap-3">
          {privateState?.hasSourceDrawing && !sourceSnapshot ? (
            <div className="flex aspect-[4/3] w-full items-center justify-center gap-2 rounded-2xl border border-zinc-800 bg-zinc-900 text-sm text-zinc-400">
              <Loader2 className="h-5 w-5 animate-spin text-violet-400" />
              Çizim yükleniyor...
            </div>
          ) : (
            <DrawingCanvas
              readOnly
              resetKey={`guess:${publicState.stepId}`}
              snapshotStrokes={sourceSnapshot?.strokes ?? []}
            />
          )}

          <section className="flex flex-col gap-3 rounded-2xl border border-zinc-800 bg-zinc-900/95 p-4">
            <h2 className="text-base font-black text-white">Bu Ne Çizimi?</h2>
            <form onSubmit={handleSubmitText} className="flex flex-col gap-3">
              <input
                type="text"
                maxLength={TELEPHONE_MAX_TEXT_LENGTH}
                value={textInput}
                onChange={(e) => {
                  setTextInput(e.target.value);
                  onClearError?.();
                }}
                placeholder="Gördüğün çizimi cümleyle anlat..."
                className="h-12 w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3.5 text-base font-medium text-white placeholder:text-zinc-500 focus:border-violet-500 focus:outline-none"
              />
              <div className="flex items-center justify-between text-xs text-zinc-400">
                <span>
                  {cleanedTextLength}/{TELEPHONE_MAX_TEXT_LENGTH} karakter
                </span>
                {actionError ? (
                  <span className="font-semibold text-rose-400">{actionError}</span>
                ) : null}
              </div>
              <button
                type="submit"
                disabled={
                  isActionPending ||
                  cleanedTextLength < TELEPHONE_MIN_TEXT_LENGTH ||
                  cleanedTextLength > TELEPHONE_MAX_TEXT_LENGTH
                }
                className="h-14 w-full rounded-xl bg-violet-600 text-base font-bold text-white transition hover:bg-violet-500 active:scale-[0.99] disabled:opacity-50"
              >
                Bitti
              </button>
            </form>
          </section>
        </div>
      ) : null}

      {/* REVEAL: Zincir Gösterimi */}
      {publicState.phase === 'REVEAL' && publicState.reveal ? (
        <section className="flex flex-col gap-4 rounded-2xl border border-zinc-800 bg-zinc-900/95 p-4 shadow-xl">
          <div className="flex items-center justify-between gap-2 border-b border-zinc-800 pb-3">
            <div>
              <span className="text-[11px] font-bold uppercase tracking-wider text-violet-400">
                Zincir {publicState.reveal.chainIndex + 1} / {publicState.reveal.totalChains}
              </span>
              <h2 className="text-lg font-black text-white">
                {publicState.reveal.chainOwnerNickname} başlattı
              </h2>
            </div>
            <span className="rounded-lg bg-zinc-800 px-2.5 py-1 text-xs font-bold text-zinc-300">
              {publicState.reveal.itemIndex + 1} / {publicState.reveal.totalItems}
            </span>
          </div>

          <div className="flex flex-col gap-3">
            {publicState.reveal.openedItems.map((item) => {
              const isDrawing = item.kind === 'drawing';
              const drawingStrokes =
                isDrawing && revealSnapshot
                  ? (revealSnapshot.drawingsByItemIndex[item.itemIndex] ?? null)
                  : null;

              return (
                <article
                  key={`${publicState.reveal?.chainIndex}-${item.itemIndex}`}
                  className="flex flex-col gap-2 rounded-xl border border-zinc-800 bg-zinc-950/85 p-3.5 transition-all"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-zinc-400">
                    <span className="font-bold text-violet-300">
                      {item.itemIndex === 0 ? 'İlk Cümle' : isDrawing ? 'Çizim' : 'Tahmin'}
                    </span>
                    <PlayerBadge
                      playerId={item.authorId}
                      nickname={item.authorNickname}
                      size="xs"
                    />
                  </div>

                  {isDrawing ? (
                    drawingStrokes === null ? (
                      <div className="flex aspect-[4/3] w-full items-center justify-center gap-2 rounded-xl border border-zinc-800 bg-zinc-900 text-xs text-zinc-400">
                        <Loader2 className="h-4 w-4 animate-spin text-violet-400" />
                        Çizim yükleniyor...
                      </div>
                    ) : (
                      <DrawingCanvas
                        readOnly
                        resetKey={`reveal:${publicState.reveal?.chainIndex}:${item.itemIndex}`}
                        snapshotStrokes={drawingStrokes}
                      />
                    )
                  ) : (
                    <p className="break-words text-base font-bold text-white">{item.text ?? ''}</p>
                  )}
                </article>
              );
            })}
          </div>

          {isHost ? (
            <button
              type="button"
              disabled={isActionPending}
              onClick={() => void onAction({ type: 'NEXT_REVEAL' })}
              className="inline-flex h-14 w-full items-center justify-center gap-2 rounded-xl bg-violet-600 text-base font-bold text-white transition hover:bg-violet-500 active:scale-[0.99] disabled:opacity-50"
            >
              <span>
                {!publicState.reveal.isLastItemInChain
                  ? 'Sonraki'
                  : !publicState.reveal.isLastChain
                    ? 'Sonraki Zincir'
                    : 'Gösterimi Bitir'}
              </span>
              <ChevronRight className="h-5 w-5" />
            </button>
          ) : (
            <p className="text-center text-xs text-zinc-400">
              Oda kurucusunun sonraki adımı açması bekleniyor...
            </p>
          )}
        </section>
      ) : null}
    </div>
  );
}
