'use client';

import {
  BLUFF_MAX_LIE_LENGTH,
  BLUFF_MIN_LIE_LENGTH,
  type BluffGamePhase,
  type BluffGamePrivateState,
  type BluffGamePublicState,
} from '@parti/shared';
import { Award, CheckCircle2, Clock, Medal, RotateCcw, Send, Sparkles, Trophy } from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { PlayerBadge } from '../PlayerBadge';

interface BluffGameViewProps {
  publicState: BluffGamePublicState;
  privateState: BluffGamePrivateState | null;
  currentPlayerId: string;
  isHost: boolean;
  isActionPending: boolean;
  onAction: (action: unknown) => Promise<void>;
  onReturnToLobby: () => Promise<void>;
}

const PHASE_LABELS: Record<BluffGamePhase, string> = {
  QUESTION_INTRO: 'Yeni Soru',
  WRITING: 'Yalan Yaz',
  SELECTING: 'Doğruyu Bul',
  REVEAL: 'Gerçek Açıklanıyor',
  GAME_OVER: 'Oyun Bitti',
};

function formatSeconds(ms: number): string {
  const totalSec = Math.max(0, Math.ceil(ms / 1000));
  const min = Math.floor(totalSec / 60);
  const sec = totalSec % 60;
  return `${min.toString().padStart(2, '0')}:${sec.toString().padStart(2, '0')}`;
}

export function BluffGameView({
  publicState,
  privateState,
  currentPlayerId,
  isHost,
  isActionPending,
  onAction,
  onReturnToLobby,
}: BluffGameViewProps) {
  const [lieInput, setLieInput] = useState('');
  const [revealStep, setRevealStep] = useState(0);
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
    setLieInput('');
  }, [publicState.currentQuestionIndex]);

  const revealLieCount = publicState.reveal
    ? publicState.reveal.options.filter((o) => !o.isCorrect).length
    : -1;

  useEffect(() => {
    if (publicState.phase !== 'REVEAL' || revealLieCount < 0) {
      setRevealStep(0);
      return;
    }

    setRevealStep(1);
    if (revealLieCount === 0) {
      return;
    }

    const interval = setInterval(() => {
      setRevealStep((prev) => {
        if (prev >= revealLieCount + 1) {
          clearInterval(interval);
          return prev;
        }
        return prev + 1;
      });
    }, 650);

    return () => clearInterval(interval);
  }, [publicState.phase, publicState.currentQuestionIndex, revealLieCount]);

  const effectiveNow = localNowMs + serverOffsetRef.current;
  const remainingMs =
    publicState.phaseEndsAt !== null ? Math.max(0, publicState.phaseEndsAt - effectiveNow) : null;

  const selectableOptions = useMemo(() => {
    const ownId = privateState?.ownOptionId;
    return publicState.options.filter((opt) => opt.id !== ownId);
  }, [privateState?.ownOptionId, publicState.options]);

  const orderedRevealOptions = useMemo(() => {
    if (!publicState.reveal) {
      return [];
    }
    const correct = publicState.reveal.options.filter((o) => o.isCorrect);
    const lies = publicState.reveal.options.filter((o) => !o.isCorrect);
    return [...correct, ...lies];
  }, [publicState.reveal]);

  const sortedScoreboard = useMemo(
    () => [...publicState.players].sort((a, b) => b.score - a.score),
    [publicState.players],
  );

  const topScore = sortedScoreboard[0]?.score ?? 0;
  const cleanedLength = lieInput.trim().replace(/\s+/g, ' ').length;
  const me = publicState.players.find((p) => p.id === currentPlayerId);
  const isMeRemoved = Boolean(me?.isRemoved);

  const handleSubmitLie = (event: FormEvent) => {
    event.preventDefault();
    if (cleanedLength < BLUFF_MIN_LIE_LENGTH || cleanedLength > BLUFF_MAX_LIE_LENGTH) {
      return;
    }
    void onAction({ type: 'SUBMIT_LIE', text: lieInput });
  };

  return (
    <div className="flex flex-col gap-4 pb-8">
      {/* Üst Bilgi Çubuğu */}
      <section className="flex flex-col gap-3 rounded-2xl border border-zinc-800 bg-zinc-900/95 p-4 shadow-lg">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="rounded-lg bg-violet-500/20 px-2.5 py-1 text-xs font-bold text-violet-300">
              Soru {publicState.currentQuestionIndex + 1}/{publicState.totalQuestions}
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

        {publicState.statusMessage ? (
          <p className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs font-medium text-amber-200">
            {publicState.statusMessage}
          </p>
        ) : null}
      </section>

      {/* Soru Kartı (GAME_OVER dışında görünür) */}
      {publicState.phase !== 'GAME_OVER' ? (
        <section className="flex flex-col gap-2 rounded-2xl border border-zinc-800 bg-gradient-to-br from-violet-950/50 via-zinc-900 to-zinc-900 p-5 shadow-lg">
          <span className="w-fit rounded-full bg-violet-500/20 px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wider text-violet-300">
            {publicState.questionCategory}
          </span>
          <p className="text-lg font-bold leading-snug text-white">{publicState.questionText}</p>
        </section>
      ) : null}

      {/* QUESTION_INTRO */}
      {publicState.phase === 'QUESTION_INTRO' ? (
        <section className="rounded-2xl border border-zinc-800 bg-zinc-900 p-5 text-center">
          <Sparkles className="mx-auto h-6 w-6 text-violet-400" />
          <p className="mt-2 text-sm font-semibold text-white">Soruyu Oku ve Hazırlan!</p>
          <p className="mt-1 text-xs text-zinc-400">
            Birazdan boşluğu dolduracak inandırıcı bir yalan yazacaksın.
          </p>
        </section>
      ) : null}

      {/* WRITING */}
      {publicState.phase === 'WRITING' ? (
        <section className="flex flex-col gap-4 rounded-2xl border border-zinc-800 bg-zinc-900/90 p-5">
          <div className="flex items-center justify-between text-xs">
            <span className="font-semibold text-zinc-300">Boşluğa Yalanını Yaz</span>
            <span className="rounded-full bg-zinc-800 px-2.5 py-1 font-semibold text-zinc-200">
              {publicState.submittedCount}/{publicState.totalActivePlayers} kişi yazdı
            </span>
          </div>

          {isMeRemoved ? (
            <p className="text-xs text-zinc-400">Oyun dışı kaldığın için bu soruda yazamazsın.</p>
          ) : privateState?.hasSubmittedLie ? (
            <div className="flex flex-col items-center gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-4 text-center">
              <CheckCircle2 className="h-6 w-6 text-emerald-400" />
              <div className="text-sm font-bold text-emerald-200">Yalanın Gönderildi!</div>
              <div className="rounded-lg bg-zinc-950/80 px-3 py-1.5 text-sm font-semibold text-white">
                {privateState.myLie}
              </div>
              <p className="text-xs text-zinc-400">Diğer oyuncuların yazması bekleniyor...</p>
            </div>
          ) : (
            <form onSubmit={handleSubmitLie} className="flex flex-col gap-3">
              <div className="flex flex-col gap-1.5">
                <input
                  type="text"
                  maxLength={BLUFF_MAX_LIE_LENGTH}
                  value={lieInput}
                  onChange={(e) => setLieInput(e.target.value)}
                  placeholder="İnandırıcı bir yalan yaz..."
                  className="h-14 w-full rounded-xl border border-zinc-700 bg-zinc-950 px-4 text-base text-white placeholder:text-zinc-600 focus:border-violet-500 focus:outline-none"
                />
                <div className="flex items-center justify-between text-xs text-zinc-400">
                  <span>
                    {BLUFF_MIN_LIE_LENGTH}-{BLUFF_MAX_LIE_LENGTH} karakter
                  </span>
                  <span
                    className={
                      cleanedLength > BLUFF_MAX_LIE_LENGTH ? 'text-rose-400' : 'text-zinc-400'
                    }
                  >
                    {cleanedLength}/{BLUFF_MAX_LIE_LENGTH}
                  </span>
                </div>
              </div>

              <button
                type="submit"
                disabled={
                  isActionPending ||
                  cleanedLength < BLUFF_MIN_LIE_LENGTH ||
                  cleanedLength > BLUFF_MAX_LIE_LENGTH
                }
                className="inline-flex h-14 w-full items-center justify-center gap-2 rounded-xl bg-violet-600 px-5 text-base font-bold text-white transition hover:bg-violet-500 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-50"
              >
                <Send className="h-4 w-4" />
                {isActionPending ? 'Gönderiliyor...' : 'Yalanı Gönder'}
              </button>
            </form>
          )}
        </section>
      ) : null}

      {/* SELECTING */}
      {publicState.phase === 'SELECTING' ? (
        <section className="flex flex-col gap-4 rounded-2xl border border-zinc-800 bg-zinc-900/90 p-5">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base font-bold text-white">Doğru Cevabı Seç</h2>
            <span className="rounded-full bg-violet-500/20 px-3 py-1 text-xs font-semibold text-violet-300">
              {publicState.selectedCount}/{publicState.totalActivePlayers} kişi seçti
            </span>
          </div>

          {isMeRemoved ? (
            <p className="text-xs text-zinc-400">Oyun dışı kaldığın için seçim yapamazsın.</p>
          ) : (
            <div className="flex flex-col gap-2.5">
              {selectableOptions.map((option) => {
                const isSelected = privateState?.mySelectedOptionId === option.id;
                return (
                  <button
                    key={option.id}
                    type="button"
                    disabled={isActionPending}
                    onClick={() => void onAction({ type: 'SELECT_ANSWER', optionId: option.id })}
                    className={`flex min-h-[56px] items-center justify-between gap-3 rounded-xl border px-4 py-3 text-left text-base font-semibold transition active:scale-[0.99] ${
                      isSelected
                        ? 'border-violet-500 bg-violet-600/30 text-white'
                        : 'border-zinc-800 bg-zinc-950 text-zinc-100 hover:border-zinc-700'
                    }`}
                  >
                    <span>{option.text}</span>
                    {isSelected ? (
                      <span className="shrink-0 rounded-full bg-violet-500 px-2.5 py-0.5 text-xs font-bold text-white">
                        Seçili
                      </span>
                    ) : null}
                  </button>
                );
              })}

              {privateState?.ownOptionId ? (
                <p className="text-center text-xs text-zinc-500">
                  Kendi yazdığın yalan kendi listende gizlenmiştir. Süre bitene kadar seçimini
                  değiştirebilirsin.
                </p>
              ) : (
                <p className="text-center text-xs text-zinc-500">
                  Süre bitene kadar seçimini değiştirebilirsin.
                </p>
              )}
            </div>
          )}
        </section>
      ) : null}

      {/* REVEAL */}
      {publicState.phase === 'REVEAL' && publicState.reveal ? (
        <section className="flex flex-col gap-4 rounded-2xl border border-zinc-800 bg-zinc-900/95 p-5 shadow-xl">
          <div className="rounded-xl border border-emerald-500/40 bg-emerald-500/15 p-4 text-center">
            <div className="text-xs font-bold uppercase tracking-widest text-emerald-300">
              Doğru Cevap
            </div>
            <div className="mt-1 text-2xl font-black text-white">
              {publicState.reveal.correctAnswer}
            </div>
          </div>

          <div className="flex flex-col gap-2.5">
            {orderedRevealOptions.slice(0, Math.max(1, revealStep)).map((opt) => (
              <div
                key={opt.id}
                className={`flex flex-col gap-2 rounded-xl border p-3.5 transition-all ${
                  opt.isCorrect
                    ? 'border-emerald-500/40 bg-emerald-500/10'
                    : 'border-zinc-800 bg-zinc-950'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-base font-bold text-white">{opt.text}</span>
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                      opt.isCorrect
                        ? 'bg-emerald-500/20 text-emerald-300'
                        : 'bg-rose-500/20 text-rose-300'
                    }`}
                  >
                    {opt.isCorrect ? 'Gerçek (+2p)' : `Yalan: ${opt.ownerNicknames.join(', ')}`}
                  </span>
                </div>

                <div className="text-xs text-zinc-400">
                  {opt.voterNicknames.length > 0 ? (
                    <>
                      Seçenler:{' '}
                      <strong className="text-zinc-200">{opt.voterNicknames.join(', ')}</strong>
                    </>
                  ) : (
                    'Kimse seçmedi'
                  )}
                </div>
              </div>
            ))}
          </div>

          <div className="flex flex-col gap-2">
            <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-zinc-400">
              <Trophy className="h-3.5 w-3.5 text-amber-400" />
              Güncel Skorlar
            </div>
            <ul className="flex flex-col gap-1.5">
              {sortedScoreboard.map((player, index) => {
                const roundPts = publicState.reveal?.roundPointsByPlayerId[player.id] ?? 0;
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
            <button
              type="button"
              disabled={isActionPending}
              onClick={() => void onAction({ type: 'NEXT_QUESTION' })}
              className="h-14 w-full rounded-xl bg-violet-600 font-bold text-white transition hover:bg-violet-500 disabled:opacity-50"
            >
              {publicState.currentQuestionIndex + 1 < publicState.totalQuestions
                ? 'Sonraki Soruya Geç'
                : 'Final Skorunu Göster'}
            </button>
          ) : null}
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

          {/* Podyum (İlk 3) */}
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

          {/* Tam Skor Tablosu */}
          <ul className="flex flex-col gap-1.5">
            {sortedScoreboard.map((player, index) => {
              const isWinner = player.score === topScore;
              return (
                <li
                  key={player.id}
                  className={`flex items-center justify-between rounded-xl border px-3.5 py-2.5 text-sm ${
                    isWinner ? 'border-amber-500/40 bg-amber-500/10' : 'border-zinc-800 bg-zinc-950'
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
              );
            })}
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
