'use client';

import {
  WORD_CHAIN_CHALLENGE_DURATION_MS,
  WORD_CHAIN_ROUND_RESULT_DURATION_MS,
  normalizeWordChainWord,
  type WordChainEliminationReason,
  type WordChainPrivateState,
  type WordChainPublicState,
} from '@parti/shared';
import {
  AlertTriangle,
  Award,
  CheckCircle2,
  Clock,
  Flag,
  Medal,
  RotateCcw,
  Send,
  Skull,
  Sparkles,
  Trophy,
  XCircle,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';

interface WordChainViewProps {
  publicState: WordChainPublicState;
  privateState: WordChainPrivateState | null;
  currentPlayerId: string;
  isHost: boolean;
  isActionPending: boolean;
  actionError?: string | null;
  onClearError?: () => void;
  onAction: (action: unknown) => Promise<void>;
  onReturnToLobby: () => Promise<void>;
}

const ELIMINATION_REASON_LABELS: Record<WordChainEliminationReason, string> = {
  timeout: 'Süre doldu',
  duplicate_word: 'Tekrar kelime',
  challenge_rejected: 'İtirazla elendi',
  left_room: 'Odadan ayrıldı',
};

function CircularCountdown({
  remainingMs,
  totalMs,
  urgentThresholdSec = 4,
}: {
  remainingMs: number;
  totalMs: number;
  urgentThresholdSec?: number;
}) {
  const safeTotal = Math.max(1000, totalMs);
  const progress = Math.max(0, Math.min(1, remainingMs / safeTotal));
  const seconds = Math.max(0, Math.ceil(remainingMs / 1000));
  const radius = 26;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset = circumference * (1 - progress);
  const isUrgent = seconds <= urgentThresholdSec;

  return (
    <div className="relative flex h-16 w-16 shrink-0 items-center justify-center">
      <svg className="h-16 w-16 -rotate-90" viewBox="0 0 64 64" aria-hidden="true">
        <circle
          cx="32"
          cy="32"
          r={radius}
          fill="none"
          stroke="currentColor"
          strokeWidth="5"
          className="text-zinc-800"
        />
        <circle
          cx="32"
          cy="32"
          r={radius}
          fill="none"
          stroke="currentColor"
          strokeWidth="5"
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={strokeDashoffset}
          className={`transition-[stroke-dashoffset] duration-150 ${
            isUrgent ? 'text-rose-500' : 'text-violet-400'
          }`}
        />
      </svg>
      <span
        className={`absolute font-mono text-lg font-black tabular-nums ${
          isUrgent ? 'text-rose-300' : 'text-white'
        }`}
      >
        {seconds}
      </span>
    </div>
  );
}

function renderWordWithHighlightedLetter(word: string) {
  const chars = Array.from(word);
  let targetIdx = chars.length - 1;
  for (let i = chars.length - 1; i >= 0; i -= 1) {
    const lower = chars[i]!.toLocaleLowerCase('tr-TR');
    if (lower !== 'ğ') {
      targetIdx = i;
      break;
    }
  }

  return (
    <span className="break-all">
      {chars.map((ch, idx) =>
        idx === targetIdx ? (
          <span
            key={idx}
            className="rounded-md bg-violet-500/25 px-1 text-violet-300 underline decoration-violet-400 decoration-2 underline-offset-4"
          >
            {ch}
          </span>
        ) : (
          <span key={idx}>{ch}</span>
        ),
      )}
    </span>
  );
}

export function WordChainView({
  publicState,
  privateState,
  currentPlayerId,
  isHost,
  isActionPending,
  actionError,
  onClearError,
  onAction,
  onReturnToLobby,
}: WordChainViewProps) {
  const [wordInput, setWordInput] = useState('');
  const [localError, setLocalError] = useState<string | null>(null);
  const [localNowMs, setLocalNowMs] = useState<number>(() => Date.now());
  const serverOffsetRef = useRef<number>(publicState.serverNow - Date.now());
  const inputRef = useRef<HTMLInputElement | null>(null);
  const prevTurnKeyRef = useRef<string>('');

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
    }, 100);
    return () => clearInterval(interval);
  }, [publicState.phaseEndsAt]);

  const effectiveNow = localNowMs + serverOffsetRef.current;
  const remainingMs =
    publicState.phaseEndsAt !== null ? Math.max(0, publicState.phaseEndsAt - effectiveNow) : 0;

  const isMyTurn =
    publicState.phase === 'PLAYING' &&
    publicState.currentTurnPlayerId === currentPlayerId &&
    Boolean(privateState?.isAlive);

  useEffect(() => {
    const turnKey = `${publicState.round}:${publicState.totalWordCount}:${publicState.currentTurnPlayerId}:${publicState.phase}`;
    if (isMyTurn && turnKey !== prevTurnKeyRef.current) {
      prevTurnKeyRef.current = turnKey;
      setWordInput('');
      setLocalError(null);
      onClearError?.();
      requestAnimationFrame(() => {
        inputRef.current?.focus();
      });
    }
  }, [
    isMyTurn,
    onClearError,
    publicState.currentTurnPlayerId,
    publicState.phase,
    publicState.round,
    publicState.totalWordCount,
  ]);

  const lastEntry = publicState.chain[publicState.chain.length - 1] ?? null;
  const currentTurnPlayer = useMemo(
    () => publicState.players.find((p) => p.id === publicState.currentTurnPlayerId) ?? null,
    [publicState.currentTurnPlayerId, publicState.players],
  );

  const requiredUpper = publicState.requiredLetter.toLocaleUpperCase('tr-TR');
  const displayError = localError ?? actionError ?? null;

  const handleSubmitWord = (event: FormEvent) => {
    event.preventDefault();
    if (!isMyTurn) {
      return;
    }

    const normalized = normalizeWordChainWord(wordInput);
    if (!normalized.ok) {
      setLocalError(normalized.reason);
      requestAnimationFrame(() => inputRef.current?.focus());
      return;
    }

    if (normalized.normalizedWord[0] !== publicState.requiredLetter) {
      setLocalError(`Kelime "${requiredUpper}" harfi ile başlamalıdır.`);
      requestAnimationFrame(() => inputRef.current?.focus());
      return;
    }

    setLocalError(null);
    onClearError?.();
    void onAction({ type: 'SUBMIT_WORD', word: wordInput });
    setWordInput('');
    requestAnimationFrame(() => {
      inputRef.current?.focus();
    });
  };

  if (publicState.phase === 'GAME_OVER' && publicState.gameOver) {
    const standings = publicState.gameOver.standings;
    const podium = standings.slice(0, 3);

    return (
      <div className="flex flex-col gap-5 pb-8">
        <section className="flex flex-col items-center gap-3 rounded-2xl border border-amber-500/40 bg-gradient-to-b from-amber-500/15 to-zinc-900 p-6 text-center">
          <Trophy className="h-10 w-10 text-amber-400" />
          <h2 className="text-xl font-black text-white">Oyun Bitti!</h2>
          <p className="text-sm text-zinc-300">{publicState.statusMessage}</p>

          <div className="mt-2 grid w-full grid-cols-3 gap-2">
            {podium.map((entry, idx) => (
              <div
                key={entry.playerId}
                className={`flex flex-col items-center gap-1 rounded-xl border p-3 ${
                  idx === 0
                    ? 'border-amber-400/60 bg-amber-500/15'
                    : 'border-zinc-800 bg-zinc-950/80'
                }`}
              >
                <Medal
                  className={`h-5 w-5 ${
                    idx === 0 ? 'text-amber-400' : idx === 1 ? 'text-zinc-300' : 'text-amber-700'
                  }`}
                />
                <span className="text-[11px] font-bold text-zinc-400">{idx + 1}.</span>
                <span className="max-w-full truncate text-xs font-bold text-white">
                  {entry.nickname}
                </span>
                <span className="font-mono text-sm font-black text-violet-300">
                  {entry.totalScore}p
                </span>
              </div>
            ))}
          </div>
        </section>

        <section className="flex flex-col gap-2 rounded-2xl border border-zinc-800 bg-zinc-900/90 p-5">
          <h3 className="text-sm font-bold text-zinc-300">Genel Skor Tablosu</h3>
          <ul className="flex flex-col gap-2">
            {standings.map((entry, idx) => (
              <li
                key={entry.playerId}
                className="flex min-h-[48px] items-center justify-between rounded-xl border border-zinc-800 bg-zinc-950/70 px-4 py-2"
              >
                <div className="flex items-center gap-2.5">
                  <span className="font-mono text-xs font-bold text-zinc-400">#{idx + 1}</span>
                  <span className="font-semibold text-white">{entry.nickname}</span>
                  {entry.playerId === currentPlayerId ? (
                    <span className="rounded bg-zinc-800 px-1.5 py-0.5 text-[10px] text-zinc-300">
                      Sen
                    </span>
                  ) : null}
                </div>
                <span className="font-mono text-sm font-black text-violet-300">
                  {entry.totalScore} puan
                </span>
              </li>
            ))}
          </ul>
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

  if (publicState.phase === 'ROUND_RESULT' && publicState.roundResult) {
    const autoSec = Math.max(0, Math.ceil(remainingMs / 1000));
    const isFinalRound = publicState.round >= publicState.roundCount;

    return (
      <div className="flex flex-col gap-4 pb-8">
        <section className="flex flex-col items-center gap-2 rounded-2xl border border-violet-500/40 bg-zinc-900/95 p-5 text-center">
          <Award className="h-9 w-9 text-amber-400" />
          <span className="text-xs font-bold uppercase tracking-wider text-violet-300">
            {publicState.round}. Tur Sonucu ({publicState.round}/{publicState.roundCount})
          </span>
          <h2 className="text-xl font-black text-white">
            {publicState.roundResult.winnerNickname
              ? `Kazanan: ${publicState.roundResult.winnerNickname}`
              : 'Tur Tamamlandı'}
          </h2>
          <div className="mt-1 inline-flex items-center gap-1.5 rounded-full border border-zinc-700 bg-zinc-950 px-3 py-1 text-xs text-zinc-300">
            <Clock className="h-3.5 w-3.5 text-violet-400" />
            <span>{autoSec} sn içinde otomatik devam edilecek</span>
          </div>
          <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-zinc-800">
            <div
              className="h-full bg-violet-500 transition-all duration-150"
              style={{
                width: `${Math.min(100, (remainingMs / WORD_CHAIN_ROUND_RESULT_DURATION_MS) * 100)}%`,
              }}
            />
          </div>
        </section>

        <section className="flex flex-col gap-2 rounded-2xl border border-zinc-800 bg-zinc-900/90 p-5">
          <h3 className="text-sm font-bold text-zinc-300">Tur Sıralaması</h3>
          <ul className="flex flex-col gap-2">
            {publicState.roundResult.rankings.map((row) => (
              <li
                key={row.playerId}
                className="flex min-h-[52px] items-center justify-between gap-2 rounded-xl border border-zinc-800 bg-zinc-950/70 px-4 py-2"
              >
                <div className="flex min-w-0 flex-col">
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-xs font-bold text-amber-300">#{row.rank}</span>
                    <span className="truncate font-bold text-white">{row.nickname}</span>
                  </div>
                  <span className="text-[11px] text-zinc-400">
                    {row.eliminationReason
                      ? ELIMINATION_REASON_LABELS[row.eliminationReason]
                      : 'Tur birincisi'}
                  </span>
                </div>
                <div className="flex flex-col items-end">
                  <span className="font-mono text-sm font-black text-emerald-300">
                    +{row.pointsAwarded}p
                  </span>
                  <span className="text-[11px] text-zinc-400">Toplam: {row.totalScore}</span>
                </div>
              </li>
            ))}
          </ul>
        </section>

        {isHost ? (
          <button
            type="button"
            disabled={isActionPending}
            onClick={() => void onAction({ type: 'NEXT_ROUND' })}
            className="h-14 w-full rounded-xl bg-violet-600 text-base font-bold text-white transition hover:bg-violet-500 active:scale-[0.99] disabled:opacity-50"
          >
            {isFinalRound ? 'Final Skorunu Göster' : 'Sonraki Tura Geç'}
          </button>
        ) : (
          <p className="text-center text-xs text-zinc-400">
            Host isterse süreyi beklemeden sonraki tura geçebilir.
          </p>
        )}
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4 pb-8">
      {/* Üst Durum ve Son Kelime Kartı */}
      <section className="flex flex-col gap-4 rounded-2xl border border-zinc-800 bg-zinc-900/95 p-4 shadow-xl">
        <div className="flex items-center justify-between gap-2 text-xs text-zinc-400">
          <span className="rounded-lg bg-zinc-800 px-2.5 py-1 font-bold text-zinc-200">
            Tur {publicState.round}/{publicState.roundCount}
          </span>
          <span className="rounded-lg bg-zinc-800 px-2.5 py-1 font-semibold text-zinc-300">
            {publicState.totalWordCount} kelime
          </span>
          <span className="rounded-lg bg-zinc-800 px-2.5 py-1 font-semibold text-amber-300">
            İtiraz: {privateState?.remainingChallenges ?? 0}
          </span>
        </div>

        {/* Son Kelime + Dairesel Geri Sayım */}
        <div className="flex items-center justify-between gap-3 rounded-xl border border-zinc-800 bg-zinc-950/90 p-4">
          <div className="flex min-w-0 flex-1 flex-col gap-1">
            {lastEntry ? (
              <>
                <span className="text-[11px] font-medium text-zinc-400">
                  Son kelime ({lastEntry.nickname})
                </span>
                <div className="text-3xl font-black tracking-tight text-white">
                  {renderWordWithHighlightedLetter(lastEntry.word)}
                </div>
              </>
            ) : (
              <>
                <span className="text-[11px] font-medium text-zinc-400">İlk kelime bekleniyor</span>
                <div className="text-2xl font-black text-violet-300">
                  Harf: {publicState.startingLetter.toLocaleUpperCase('tr-TR')}
                </div>
              </>
            )}

            <div className="mt-1 flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1 rounded-lg bg-violet-600/25 px-2.5 py-1 text-xs font-black text-violet-200">
                <Sparkles className="h-3.5 w-3.5" />
                Sıradaki harf: {requiredUpper}
              </span>
              {currentTurnPlayer ? (
                <span className="text-xs font-semibold text-zinc-300">
                  Sıra:{' '}
                  <span className={isMyTurn ? 'font-black text-emerald-300' : 'text-white'}>
                    {currentTurnPlayer.nickname}
                    {isMyTurn ? ' (Sen)' : ''}
                  </span>
                </span>
              ) : null}
            </div>
          </div>

          <CircularCountdown
            remainingMs={remainingMs}
            totalMs={
              publicState.phase === 'CHALLENGE_VOTE'
                ? WORD_CHAIN_CHALLENGE_DURATION_MS
                : publicState.currentTurnDurationMs
            }
          />
        </div>

        {/* İtiraz Et Butonu */}
        {publicState.phase === 'PLAYING' && lastEntry && publicState.canChallengeLastWord ? (
          <div className="flex flex-col gap-1">
            <button
              type="button"
              disabled={!privateState?.canChallengeNow || isActionPending}
              onClick={() => void onAction({ type: 'CHALLENGE_WORD' })}
              className={`inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl border px-4 text-sm font-bold transition ${
                privateState?.canChallengeNow
                  ? 'border-amber-500/60 bg-amber-500/15 text-amber-200 hover:bg-amber-500/25 active:scale-[0.99]'
                  : 'border-zinc-800 bg-zinc-950/60 text-zinc-500'
              } disabled:cursor-not-allowed`}
            >
              <Flag className="h-4 w-4" />
              <span>
                İtiraz et ({privateState?.remainingChallenges ?? 0}) — &ldquo;{lastEntry.word}
                &rdquo;
              </span>
            </button>
            {!privateState?.canChallengeNow && privateState?.cannotChallengeReason ? (
              <p className="text-center text-xs text-zinc-400">
                {privateState.cannotChallengeReason}
              </p>
            ) : null}
          </div>
        ) : null}
      </section>

      {/* Kısa Eleme / İtiraz Bildirimi */}
      {publicState.lastEvent ? (
        <div
          role="status"
          className={`flex items-center gap-2.5 rounded-xl border px-4 py-3 text-sm font-semibold ${
            publicState.lastEvent.kind === 'challenge_passed'
              ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-200'
              : 'border-rose-500/40 bg-rose-500/10 text-rose-200'
          }`}
        >
          <AlertTriangle className="h-4 w-4 shrink-0" />
          <span>{publicState.lastEvent.message}</span>
        </div>
      ) : null}

      {/* İtiraz Oylama Ekranı */}
      {publicState.phase === 'CHALLENGE_VOTE' && publicState.activeChallenge ? (
        <section className="flex flex-col gap-3 rounded-2xl border border-amber-500/50 bg-amber-500/10 p-5">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-base font-black text-amber-200">Kelimeye İtiraz Oylaması</h3>
            <span className="rounded-lg bg-black/30 px-2.5 py-1 font-mono text-xs font-bold text-amber-200">
              {publicState.activeChallenge.votedCount}/{publicState.activeChallenge.eligibleCount}{' '}
              oy
            </span>
          </div>

          <p className="text-sm text-zinc-200">
            <span className="font-bold">{publicState.activeChallenge.challengerNickname}</span>,{' '}
            <span className="font-bold">{publicState.activeChallenge.wordPlayerNickname}</span>{' '}
            tarafından yazılan{' '}
            <span className="rounded bg-black/40 px-1.5 py-0.5 font-black text-white">
              {publicState.activeChallenge.word}
            </span>{' '}
            kelimesine itiraz etti.
          </p>

          {currentPlayerId === publicState.activeChallenge.challengerId ? (
            <div className="rounded-xl border border-rose-500/40 bg-rose-500/15 px-4 py-3 text-center text-xs font-bold text-rose-200">
              İtiraz eden olarak oyunuz otomatik &ldquo;Geçersiz&rdquo; sayıldı ve değiştirilemez.
            </div>
          ) : privateState?.isEligibleVoter ? (
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                disabled={isActionPending}
                onClick={() => void onAction({ type: 'VOTE_CHALLENGE', vote: 'valid' })}
                className={`flex min-h-[56px] items-center justify-center gap-2 rounded-xl border text-sm font-bold transition ${
                  privateState.myChallengeVote === 'valid'
                    ? 'border-emerald-400 bg-emerald-600 text-white'
                    : 'border-emerald-500/40 bg-zinc-950 text-emerald-200 hover:bg-emerald-500/15'
                }`}
              >
                <CheckCircle2 className="h-5 w-5" />
                Geçerli
              </button>
              <button
                type="button"
                disabled={isActionPending}
                onClick={() => void onAction({ type: 'VOTE_CHALLENGE', vote: 'invalid' })}
                className={`flex min-h-[56px] items-center justify-center gap-2 rounded-xl border text-sm font-bold transition ${
                  privateState.myChallengeVote === 'invalid'
                    ? 'border-rose-400 bg-rose-600 text-white'
                    : 'border-rose-500/40 bg-zinc-950 text-rose-200 hover:bg-rose-500/15'
                }`}
              >
                <XCircle className="h-5 w-5" />
                Geçersiz
              </button>
            </div>
          ) : (
            <p className="rounded-xl border border-zinc-800 bg-zinc-950/70 px-4 py-3 text-center text-xs text-zinc-300">
              Diğer oyuncuların oy kullanması bekleniyor...
            </p>
          )}
        </section>
      ) : null}

      {/* Kelime Yazma Inputu (Sadece sırası gelen hayattaki oyuncuda görünür) */}
      {isMyTurn ? (
        <section className="flex flex-col gap-2 rounded-2xl border border-violet-500/50 bg-zinc-900 p-4">
          <label htmlFor="word-chain-input" className="text-xs font-bold text-violet-300">
            &ldquo;{requiredUpper}&rdquo; harfi ile başlayan bir Türkçe kelime yaz:
          </label>
          <form onSubmit={handleSubmitWord} className="flex gap-2">
            <input
              ref={inputRef}
              id="word-chain-input"
              type="text"
              autoFocus
              autoComplete="off"
              autoCorrect="off"
              autoCapitalize="none"
              spellCheck={false}
              enterKeyHint="send"
              value={wordInput}
              onChange={(e) => {
                setWordInput(e.target.value);
                if (localError) {
                  setLocalError(null);
                }
                if (actionError) {
                  onClearError?.();
                }
              }}
              placeholder={`${requiredUpper}...`}
              className="h-14 min-w-0 flex-1 rounded-xl border border-zinc-700 bg-zinc-950 px-4 text-lg font-bold text-white placeholder:text-zinc-600 focus:border-violet-500 focus:outline-none"
            />
            <button
              type="submit"
              className="inline-flex h-14 shrink-0 items-center justify-center gap-1.5 rounded-xl bg-violet-600 px-5 text-base font-bold text-white transition hover:bg-violet-500 active:scale-[0.98]"
            >
              <Send className="h-5 w-5" />
              <span>Gönder</span>
            </button>
          </form>
          {displayError ? (
            <p role="alert" className="text-xs font-semibold text-rose-400">
              {displayError}
            </p>
          ) : null}
        </section>
      ) : privateState && !privateState.isAlive ? (
        <div className="flex items-center justify-center gap-2 rounded-xl border border-zinc-800 bg-zinc-900/70 px-4 py-3 text-xs font-semibold text-zinc-400">
          <Skull className="h-4 w-4 text-rose-400" />
          <span>Bu turda elendiniz. İzleyici olarak devam ediyorsunuz.</span>
        </div>
      ) : null}

      {/* Zincir Geçmişi (Son 30 Kelime) */}
      <section className="flex flex-col gap-2 rounded-2xl border border-zinc-800 bg-zinc-900/90 p-4">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-bold text-zinc-200">Kelime Zinciri (Son 30)</h3>
          <span className="text-xs text-zinc-500">{publicState.chain.length} kayıt</span>
        </div>

        {publicState.chain.length === 0 ? (
          <p className="rounded-xl border border-dashed border-zinc-800 py-5 text-center text-xs text-zinc-500">
            Henüz kelime yazılmadı.
          </p>
        ) : (
          <div className="flex max-h-48 flex-wrap gap-2 overflow-y-auto pr-1">
            {[...publicState.chain].reverse().map((entry, idx) => (
              <div
                key={entry.id}
                className={`flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs ${
                  idx === 0
                    ? 'border-violet-500/60 bg-violet-500/15 text-white'
                    : 'border-zinc-800 bg-zinc-950/70 text-zinc-300'
                }`}
              >
                <span className="font-bold">{entry.word}</span>
                <span className="text-[10px] text-zinc-400">({entry.nickname})</span>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Hayattaki / Elenmiş Oyuncu Listesi */}
      <section className="flex flex-col gap-2 rounded-2xl border border-zinc-800 bg-zinc-900/90 p-4">
        <h3 className="text-sm font-bold text-zinc-200">Oyuncular</h3>
        <ul className="flex flex-col gap-1.5">
          {publicState.players.map((p) => {
            const isTurn =
              publicState.currentTurnPlayerId === p.id && publicState.phase === 'PLAYING';
            return (
              <li
                key={p.id}
                className={`flex min-h-[44px] items-center justify-between gap-2 rounded-xl border px-3.5 py-2 text-xs ${
                  !p.isAlive
                    ? 'border-zinc-800/60 bg-zinc-950/40 text-zinc-500'
                    : isTurn
                      ? 'border-violet-500 bg-violet-500/15 text-white'
                      : 'border-zinc-800 bg-zinc-950/80 text-zinc-200'
                }`}
              >
                <div className="flex min-w-0 items-center gap-2">
                  <span
                    className={`h-2 w-2 shrink-0 rounded-full ${
                      p.isAlive
                        ? p.isConnected
                          ? 'bg-emerald-400'
                          : 'bg-amber-400'
                        : 'bg-zinc-600'
                    }`}
                  />
                  <span className={`truncate font-bold ${!p.isAlive ? 'line-through' : ''}`}>
                    {p.nickname}
                  </span>
                  {p.id === currentPlayerId ? (
                    <span className="rounded bg-zinc-800 px-1.5 py-0.5 text-[10px] text-zinc-300">
                      Sen
                    </span>
                  ) : null}
                  {isTurn ? (
                    <span className="rounded bg-violet-600 px-1.5 py-0.5 text-[10px] font-bold text-white">
                      Sırada
                    </span>
                  ) : null}
                  {!p.isAlive && p.eliminationReason ? (
                    <span className="text-[10px] text-rose-400">
                      ({ELIMINATION_REASON_LABELS[p.eliminationReason]})
                    </span>
                  ) : null}
                </div>
                <span className="font-mono font-bold text-zinc-300">{p.totalScore}p</span>
              </li>
            );
          })}
        </ul>
      </section>
    </div>
  );
}
