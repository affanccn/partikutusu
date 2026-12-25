'use client';

import type * as FlagCapitalEngine from '@parti/shared/flag-capital';
import {
  FLAG_CAPITAL_DIFFICULTIES,
  FLAG_CAPITAL_DIFFICULTY_LABELS,
  FLAG_CAPITAL_QUESTION_TYPES,
  FLAG_CAPITAL_QUESTION_TYPE_LABELS,
  FLAG_CAPITAL_REGIONS,
  FLAG_CAPITAL_REGION_LABELS,
  FLAG_CAPITAL_SOLO_MODE_META,
  type FlagCapitalCountry,
  type FlagCapitalDifficulty,
  type FlagCapitalQuestion,
  type FlagCapitalQuestionType,
  type FlagCapitalRegion,
  type FlagCapitalSoloMode,
} from '@parti/shared';
import {
  ArrowLeft,
  CheckCircle2,
  Clock,
  Flame,
  Heart,
  RotateCcw,
  Share2,
  Trophy,
  XCircle,
} from 'lucide-react';
import Link from 'next/link';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useGameFullscreen } from '../../hooks/useGameFullscreen';
import { loadFlagCapitalBest, saveFlagCapitalBest } from '../../lib/flagCapitalStorage';
import { FlagImage } from '../FlagImage';
import { GameFullscreenButton } from '../GameFullscreenButton';

interface FlagCapitalSoloGameProps {
  mode: FlagCapitalSoloMode;
  initialQuestionType?: string;
  initialDifficulty?: string;
  initialRegion?: string;
}

type EngineModule = typeof FlagCapitalEngine;

const SIXTY_SECOND_DURATION_MS = 60_000;

export function FlagCapitalSoloGame({
  mode,
  initialQuestionType,
  initialDifficulty,
  initialRegion,
}: FlagCapitalSoloGameProps) {
  const meta = FLAG_CAPITAL_SOLO_MODE_META[mode];
  const shellRef = useRef<HTMLDivElement | null>(null);
  const { isFullscreen, toggleFullscreen } = useGameFullscreen(shellRef);

  const resolvedType: FlagCapitalQuestionType = (
    FLAG_CAPITAL_QUESTION_TYPES as readonly string[]
  ).includes(initialQuestionType ?? '')
    ? (initialQuestionType as FlagCapitalQuestionType)
    : 'mixed';

  const resolvedDiff: FlagCapitalDifficulty = (
    FLAG_CAPITAL_DIFFICULTIES as readonly string[]
  ).includes(initialDifficulty ?? '')
    ? (initialDifficulty as FlagCapitalDifficulty)
    : 'medium';

  const resolvedRegion: FlagCapitalRegion = (FLAG_CAPITAL_REGIONS as readonly string[]).includes(
    initialRegion ?? '',
  )
    ? (initialRegion as FlagCapitalRegion)
    : 'dunya';

  const [engineMod, setEngineMod] = useState<EngineModule | null>(null);
  const [question, setQuestion] = useState<FlagCapitalQuestion | null>(null);
  const [score, setScore] = useState(0);
  const [best, setBest] = useState(0);
  const [lives, setLives] = useState(mode === 'uc-can' ? 3 : 1);
  const [remainingMs, setRemainingMs] = useState(SIXTY_SECOND_DURATION_MS);
  const [selectedOptionId, setSelectedOptionId] = useState<string | null>(null);
  const [isCorrect, setIsCorrect] = useState<boolean | null>(null);
  const [isGameOver, setIsGameOver] = useState(false);
  const [announcement, setAnnouncement] = useState('');
  const [shareFeedback, setShareFeedback] = useState<string | null>(null);

  const usedIdsRef = useRef<Set<string>>(new Set());
  const nextTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const endsAtRef = useRef<number | null>(null);

  const pickNext = useCallback(
    (mod: EngineModule): FlagCapitalQuestion => {
      const countries: readonly FlagCapitalCountry[] = mod.FLAG_CAPITAL_COUNTRIES;
      const q = mod.generateFlagCapitalQuestion(countries, {
        questionType: resolvedType,
        difficulty: resolvedDiff,
        region: resolvedRegion,
        excludeCountryIds: usedIdsRef.current,
      });
      usedIdsRef.current.add(q.countryId);
      if (usedIdsRef.current.size >= countries.length - 4) {
        usedIdsRef.current.clear();
      }
      return q;
    },
    [resolvedDiff, resolvedRegion, resolvedType],
  );

  const startFresh = useCallback(
    (mod: EngineModule) => {
      if (nextTimerRef.current) {
        clearTimeout(nextTimerRef.current);
        nextTimerRef.current = null;
      }
      usedIdsRef.current.clear();
      setScore(0);
      setLives(mode === 'uc-can' ? 3 : 1);
      setSelectedOptionId(null);
      setIsCorrect(null);
      setIsGameOver(false);
      setShareFeedback(null);
      setAnnouncement('Yeni oyun başladı.');
      if (mode === 'altmis-saniye') {
        endsAtRef.current = Date.now() + SIXTY_SECOND_DURATION_MS;
        setRemainingMs(SIXTY_SECOND_DURATION_MS);
      } else {
        endsAtRef.current = null;
      }
      setQuestion(pickNext(mod));
    },
    [mode, pickNext],
  );

  // Veri bankasını yalnızca ihtiyaç anında dinamik import ile yükle
  useEffect(() => {
    let active = true;
    setBest(loadFlagCapitalBest(mode));
    void import('@parti/shared/flag-capital').then((mod) => {
      if (!active) return;
      setEngineMod(mod);
      startFresh(mod);
    });
    return () => {
      active = false;
      if (nextTimerRef.current) {
        clearTimeout(nextTimerRef.current);
      }
    };
  }, [mode, startFresh]);

  // 60 Saniye zamanlayıcısı
  useEffect(() => {
    if (mode !== 'altmis-saniye' || isGameOver || !engineMod) {
      return;
    }
    const interval = setInterval(() => {
      if (endsAtRef.current === null) return;
      const left = Math.max(0, endsAtRef.current - Date.now());
      setRemainingMs(left);
      if (left <= 0) {
        clearInterval(interval);
        if (nextTimerRef.current) {
          clearTimeout(nextTimerRef.current);
          nextTimerRef.current = null;
        }
        setIsGameOver(true);
        setAnnouncement('Süre doldu! Oyun sona erdi.');
      }
    }, 100);
    return () => clearInterval(interval);
  }, [engineMod, isGameOver, mode]);

  const handleSelectOption = useCallback(
    (optionId: string) => {
      if (!question || !engineMod || isGameOver || selectedOptionId !== null) {
        return;
      }

      const ok = optionId === question.correctOptionId;
      setSelectedOptionId(optionId);
      setIsCorrect(ok);

      if (ok) {
        const nextScore = score + 1;
        setScore(nextScore);
        const updatedBest = saveFlagCapitalBest(mode, nextScore);
        setBest(updatedBest);
        setAnnouncement(`Doğru! ${question.correctLabel}. Toplam ${nextScore} doğru.`);

        nextTimerRef.current = setTimeout(() => {
          setSelectedOptionId(null);
          setIsCorrect(null);
          setQuestion(pickNext(engineMod));
        }, 650);
        return;
      }

      setAnnouncement(`Yanlış! Doğru cevap ${question.correctLabel}.`);
      if (mode === 'altmis-saniye') {
        nextTimerRef.current = setTimeout(() => {
          setSelectedOptionId(null);
          setIsCorrect(null);
          setQuestion(pickNext(engineMod));
        }, 800);
        return;
      }

      const nextLives = lives - 1;
      setLives(nextLives);
      if (nextLives <= 0) {
        nextTimerRef.current = setTimeout(() => {
          setIsGameOver(true);
        }, 900);
      } else {
        nextTimerRef.current = setTimeout(() => {
          setSelectedOptionId(null);
          setIsCorrect(null);
          setQuestion(pickNext(engineMod));
        }, 900);
      }
    },
    [engineMod, isGameOver, lives, mode, pickNext, question, score, selectedOptionId],
  );

  // 1-4 klavye kısayolları
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (isGameOver || !question || selectedOptionId !== null) return;
      const idx = ['1', '2', '3', '4'].indexOf(e.key);
      if (idx >= 0 && question.options[idx]) {
        e.preventDefault();
        handleSelectOption(question.options[idx]!.id);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleSelectOption, isGameOver, question, selectedOptionId]);

  const handleShare = async () => {
    const text = `Parti Kutusu — Bayrak ve Başkent (${meta.title}) oyununda ${score} doğru yaptım! (Rekorum: ${best})`;
    const url = typeof window !== 'undefined' ? window.location.href : '';
    try {
      if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
        await navigator.share({ title: 'Bayrak ve Başkent — Parti Kutusu', text, url });
        setShareFeedback('Paylaşıldı!');
        return;
      }
      if (typeof navigator !== 'undefined' && navigator.clipboard) {
        await navigator.clipboard.writeText(`${text} ${url}`);
        setShareFeedback('Sonuç panoya kopyalandı!');
      }
    } catch {
      setShareFeedback('Paylaşım iptal edildi.');
    }
  };

  return (
    <div
      ref={shellRef}
      className={
        isFullscreen
          ? 'fixed inset-0 z-[90] flex h-dvh w-full flex-col gap-5 overflow-y-auto overscroll-contain bg-[#030e2c] px-[max(0.75rem,env(safe-area-inset-left))] pb-[max(2rem,env(safe-area-inset-bottom))] pr-[max(0.75rem,env(safe-area-inset-right))] pt-[max(0.75rem,env(safe-area-inset-top))]'
          : 'mx-auto flex w-full max-w-3xl flex-col gap-5 pb-12'
      }
    >
      <div className="sr-only" aria-live="polite" aria-atomic="true">
        {announcement}
      </div>

      {/* Üst Çubuk */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Link
          href="/bayrak-baskent"
          className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-white/15 bg-white/5 px-3.5 text-sm font-bold text-slate-200 transition hover:bg-white/10"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Mod Seçimi
        </Link>

        <div className="flex flex-wrap items-center gap-2 text-xs font-extrabold">
          <span className="rounded-xl border border-white/10 bg-white/5 px-2.5 py-1.5 text-slate-200">
            {FLAG_CAPITAL_QUESTION_TYPE_LABELS[resolvedType]} •{' '}
            {FLAG_CAPITAL_DIFFICULTY_LABELS[resolvedDiff]} •{' '}
            {FLAG_CAPITAL_REGION_LABELS[resolvedRegion]}
          </span>
          <span className="inline-flex items-center gap-1 rounded-xl bg-amber-400/20 px-3 py-1.5 text-amber-200">
            <Trophy className="h-3.5 w-3.5" aria-hidden="true" />
            Rekor: {best}
          </span>
          <GameFullscreenButton isFullscreen={isFullscreen} onToggle={toggleFullscreen} />
        </div>
      </div>

      {/* Skor / Can / Süre Şeridi */}
      <section className="party-card flex flex-wrap items-center justify-between gap-3 p-4">
        <div className="flex items-center gap-2.5">
          <span className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500/20 px-3 py-1.5 font-display text-lg font-black text-emerald-200">
            <Flame className="h-4 w-4" aria-hidden="true" />
            {score}
          </span>
          <span className="text-xs font-bold text-slate-300">{meta.title}</span>
        </div>

        {mode === 'altmis-saniye' ? (
          <div className="inline-flex items-center gap-1.5 rounded-xl border border-amber-300/40 bg-[#05143B] px-3.5 py-1.5 font-mono text-base font-black text-amber-300">
            <Clock className="h-4 w-4" aria-hidden="true" />
            {Math.ceil(remainingMs / 1000)} sn
          </div>
        ) : (
          <div role="img" className="flex items-center gap-1" aria-label={`Kalan can: ${lives}`}>
            {Array.from({ length: mode === 'uc-can' ? 3 : 1 }).map((_, idx) => (
              <Heart
                key={idx}
                className={`h-5 w-5 ${idx < lives ? 'fill-rose-500 text-rose-500' : 'text-slate-600'}`}
                aria-hidden="true"
              />
            ))}
          </div>
        )}
      </section>

      {!question ? (
        <div className="party-card flex min-h-[260px] flex-col items-center justify-center gap-3 p-6">
          <div className="h-8 w-8 animate-spin rounded-full border-2 border-sky-400 border-t-transparent" />
          <p className="text-sm font-semibold text-slate-300">Ülke verileri yükleniyor…</p>
        </div>
      ) : isGameOver ? (
        <section className="party-card flex flex-col items-center gap-5 border-amber-400/40 p-6 text-center sm:p-8">
          <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-gradient-to-br from-amber-300 to-orange-500 text-slate-950 shadow-lg">
            <Trophy className="h-8 w-8" aria-hidden="true" />
          </div>
          <div>
            <h1 className="font-display text-3xl font-black text-white">Oyun Bitti!</h1>
            <p className="mt-1 text-sm text-slate-300">{meta.title} tamamlandı.</p>
          </div>

          <div className="grid w-full grid-cols-2 gap-3">
            <div className="rounded-2xl border border-white/10 bg-black/30 p-4">
              <p className="text-xs font-bold uppercase tracking-wider text-slate-400">Doğru</p>
              <p className="mt-1 font-display text-4xl font-black text-white">{score}</p>
            </div>
            <div className="rounded-2xl border border-amber-300/40 bg-amber-400/10 p-4">
              <p className="text-xs font-bold uppercase tracking-wider text-amber-200">Rekor</p>
              <p className="mt-1 font-display text-4xl font-black text-amber-200">{best}</p>
            </div>
          </div>

          <div className="flex w-full flex-col gap-2.5 sm:flex-row">
            <button
              type="button"
              onClick={() => engineMod && startFresh(engineMod)}
              className="inline-flex min-h-14 flex-1 items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-sky-300 to-emerald-300 px-5 text-base font-black text-slate-950 shadow-lg transition hover:brightness-105"
            >
              <RotateCcw className="h-5 w-5" aria-hidden="true" />
              Tekrar Oyna
            </button>
            <button
              type="button"
              onClick={() => void handleShare()}
              className="inline-flex min-h-14 items-center justify-center gap-2 rounded-2xl border border-violet-300/40 bg-violet-500/20 px-5 text-sm font-extrabold text-violet-100 transition hover:bg-violet-500/35"
            >
              <Share2 className="h-4 w-4" aria-hidden="true" />
              Paylaş
            </button>
          </div>
          {shareFeedback ? (
            <p role="status" className="text-xs font-bold text-emerald-300">
              {shareFeedback}
            </p>
          ) : null}
        </section>
      ) : (
        <section className="party-card flex flex-col items-center gap-5 p-5 sm:p-7">
          {question.flagIsoCode ? (
            <div className="flex items-center justify-center rounded-2xl border border-white/15 bg-black/35 p-4">
              <FlagImage
                isoCode={question.flagIsoCode}
                hideCountryName
                width={224}
                height={168}
                priority
                className="w-48 sm:w-56"
              />
            </div>
          ) : null}

          <h1 className="text-center font-display text-xl font-black text-white sm:text-2xl">
            {question.promptText}
          </h1>

          <div className="grid w-full gap-3 sm:grid-cols-2">
            {question.options.map((opt, idx) => {
              const isSelected = selectedOptionId === opt.id;
              const isRight = opt.id === question.correctOptionId;
              let btnStyle =
                'border-white/15 bg-[#120e29] text-white hover:border-sky-300/60 hover:bg-[#191438]';
              if (selectedOptionId !== null) {
                if (isRight) {
                  btnStyle = 'border-emerald-400 bg-emerald-500/25 text-emerald-100';
                } else if (isSelected && !isRight) {
                  btnStyle = 'border-rose-400 bg-rose-500/25 text-rose-100';
                } else {
                  btnStyle = 'border-white/10 bg-[#05143B]/60 text-slate-400 opacity-65';
                }
              }

              return (
                <button
                  key={opt.id}
                  type="button"
                  disabled={selectedOptionId !== null}
                  onClick={() => handleSelectOption(opt.id)}
                  className={`flex min-h-14 items-center justify-between gap-2 rounded-2xl border px-4 py-3 text-left text-sm font-extrabold transition active:scale-[0.99] sm:text-base ${btnStyle}`}
                >
                  <span className="flex items-center gap-2.5">
                    <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-white/10 font-mono text-xs text-slate-200">
                      {idx + 1}
                    </span>
                    <span>{opt.label}</span>
                  </span>
                  {selectedOptionId !== null && isRight ? (
                    <CheckCircle2
                      className="h-5 w-5 shrink-0 text-emerald-300"
                      aria-hidden="true"
                    />
                  ) : null}
                  {selectedOptionId !== null && isSelected && !isRight ? (
                    <XCircle className="h-5 w-5 shrink-0 text-rose-300" aria-hidden="true" />
                  ) : null}
                </button>
              );
            })}
          </div>

          {selectedOptionId !== null ? (
            <p
              className={`text-sm font-extrabold ${
                isCorrect ? 'text-emerald-300' : 'text-rose-300'
              }`}
            >
              {isCorrect ? 'Harika, doğru bildin!' : `Doğru cevap: ${question.correctLabel}`}
            </p>
          ) : (
            <p className="text-[11px] font-semibold text-slate-400">
              İpucu: Klavyeden 1–4 tuşlarıyla hızlıca cevaplayabilirsin.
            </p>
          )}
        </section>
      )}
    </div>
  );
}
