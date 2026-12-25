'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  CheckCircle2,
  Flame,
  Heart,
  RotateCcw,
  Share2,
  Trophy,
  Users,
  XCircle,
} from 'lucide-react';
import {
  HIGHER_LOWER_CATEGORIES_META,
  HIGHER_LOWER_MIXED_CATEGORY_ID,
  evaluateSoloGuess,
  formatHigherLowerValue,
  selectInitialPair,
  selectNextRightItem,
  type HigherLowerCategoryData,
  type HigherLowerCategoryMeta,
  type HigherLowerChoice,
  type HigherLowerItem,
} from '@parti/shared';
import { loadHigherLowerCategory } from '@parti/shared/higher-lower/loader';
import { useGameFullscreen } from '../../hooks/useGameFullscreen';
import { FlagOrEmoji } from '../FlagImage';
import { GameFullscreenButton } from '../GameFullscreenButton';
import {
  getHigherLowerBest,
  saveHigherLowerBest,
  type HigherLowerSoloMode,
} from '../../lib/higherLowerStorage';

interface HigherLowerSoloGameProps {
  categoryId: string;
  initialMeta: HigherLowerCategoryMeta | null;
  initialMode?: HigherLowerSoloMode;
}

interface ActiveRoundState {
  meta: HigherLowerCategoryMeta;
  items: readonly HigherLowerItem[];
  leftItem: HigherLowerItem;
  rightItem: HigherLowerItem;
  usedIds: string[];
  recentIds: string[];
}

interface RevealBannerState {
  choice: HigherLowerChoice;
  isCorrect: boolean;
  revealedValue: number;
  revealedFormatted: string;
}

const CARD_PALETTES = [
  'from-violet-600/35 via-indigo-900/40 to-[#141126]',
  'from-amber-500/30 via-orange-900/35 to-[#141126]',
  'from-emerald-500/30 via-teal-900/35 to-[#141126]',
  'from-pink-500/30 via-rose-900/35 to-[#141126]',
  'from-sky-500/30 via-blue-900/35 to-[#141126]',
] as const;

function getCardPalette(seed: string): string {
  let hash = 0;
  for (let i = 0; i < seed.length; i += 1) {
    hash = (hash * 31 + seed.charCodeAt(i)) >>> 0;
  }
  return CARD_PALETTES[hash % CARD_PALETTES.length]!;
}

function getItemInitials(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return '?';
  if (words.length === 1) return words[0]!.slice(0, 2).toLocaleUpperCase('tr-TR');
  return `${words[0]![0] ?? ''}${words[1]![0] ?? ''}`.toLocaleUpperCase('tr-TR');
}

function pickRandomCategoryId(excludeIds: readonly string[]): string {
  const excluded = new Set(excludeIds);
  const candidates = HIGHER_LOWER_CATEGORIES_META.filter((m) => !excluded.has(m.id));
  const pool = candidates.length > 0 ? candidates : HIGHER_LOWER_CATEGORIES_META;
  const idx = Math.floor(Math.random() * pool.length);
  return pool[idx]!.id;
}

export function HigherLowerSoloGame({
  categoryId,
  initialMeta,
  initialMode = 'classic',
}: HigherLowerSoloGameProps) {
  const isMixed = categoryId === HIGHER_LOWER_MIXED_CATEGORY_ID;

  const [mode, setMode] = useState<HigherLowerSoloMode>(initialMode);
  const [hydratedMode, setHydratedMode] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [round, setRound] = useState<ActiveRoundState | null>(null);
  const [streak, setStreak] = useState(0);
  const [lives, setLives] = useState(initialMode === 'three-lives' ? 3 : 1);
  const [best, setBest] = useState(0);
  const [isNewRecord, setIsNewRecord] = useState(false);
  const [reveal, setReveal] = useState<RevealBannerState | null>(null);
  const [displayValue, setDisplayValue] = useState<number | null>(null);
  const [isGameOver, setIsGameOver] = useState(false);
  const [announcement, setAnnouncement] = useState('');
  const [shareFeedback, setShareFeedback] = useState<string | null>(null);

  const recentMixedCatsRef = useRef<string[]>([]);
  const preloadedNextMixedRef = useRef<Promise<HigherLowerCategoryData | null> | null>(null);
  const advanceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const rafRef = useRef<number | null>(null);
  const shellRef = useRef<HTMLDivElement | null>(null);
  const { isFullscreen, toggleFullscreen } = useGameFullscreen(shellRef);

  const clearTimers = useCallback(() => {
    if (advanceTimerRef.current !== null) {
      clearTimeout(advanceTimerRef.current);
      advanceTimerRef.current = null;
    }
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
  }, []);

  const queueNextMixedCategory = useCallback(() => {
    if (!isMixed) return;
    const nextCatId = pickRandomCategoryId(recentMixedCatsRef.current);
    recentMixedCatsRef.current = [...recentMixedCatsRef.current, nextCatId].slice(-6);
    preloadedNextMixedRef.current = loadHigherLowerCategory(nextCatId);
  }, [isMixed]);

  const startFreshGame = useCallback(
    async (targetMode: HigherLowerSoloMode) => {
      clearTimers();
      setLoading(true);
      setLoadError(null);
      setReveal(null);
      setDisplayValue(null);
      setIsGameOver(false);
      setIsNewRecord(false);
      setShareFeedback(null);
      setStreak(0);
      setLives(targetMode === 'three-lives' ? 3 : 1);
      setBest(getHigherLowerBest(categoryId, targetMode));
      recentMixedCatsRef.current = [];
      preloadedNextMixedRef.current = null;

      try {
        const targetCatId = isMixed ? pickRandomCategoryId([]) : categoryId;
        if (isMixed) {
          recentMixedCatsRef.current = [targetCatId];
        }
        const data = await loadHigherLowerCategory(targetCatId);
        if (!data) {
          setLoadError('Kategori verisi yüklenemedi.');
          setLoading(false);
          return;
        }
        const initial = selectInitialPair(data.items, data.meta);
        if (!initial) {
          setLoadError('Bu kategori için geçerli karşılaştırma oluşturulamadı.');
          setLoading(false);
          return;
        }
        setRound({
          meta: data.meta,
          items: data.items,
          leftItem: initial.leftItem,
          rightItem: initial.rightItem,
          usedIds: initial.usedIds,
          recentIds: initial.recentIds,
        });
        setAnnouncement(`${data.meta.title} oyunu başladı. ${data.meta.question}`);
        if (isMixed) {
          queueNextMixedCategory();
        }
      } catch {
        setLoadError('Veri yüklenirken bir hata oluştu. Lütfen tekrar dene.');
      } finally {
        setLoading(false);
      }
    },
    [categoryId, clearTimers, isMixed, queueNextMixedCategory],
  );

  useEffect(() => {
    if (typeof window !== 'undefined') {
      const param = new URLSearchParams(window.location.search).get('mod');
      if (param === '3can') {
        setMode('three-lives');
      }
    }
    setHydratedMode(true);
  }, []);

  useEffect(() => {
    if (!hydratedMode) {
      return;
    }
    void startFreshGame(mode);
    return clearTimers;
  }, [hydratedMode, mode, startFreshGame, clearTimers]);

  const animateValueReveal = useCallback((targetValue: number) => {
    const prefersReduced =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (prefersReduced) {
      setDisplayValue(targetValue);
      return;
    }

    const durationMs = 450;
    const startTs = performance.now();
    const startValue = 0;

    const tick = (nowTs: number) => {
      const progress = Math.min(1, (nowTs - startTs) / durationMs);
      const eased = 1 - Math.pow(1 - progress, 3);
      const current = startValue + (targetValue - startValue) * eased;
      setDisplayValue(progress >= 1 ? targetValue : current);
      if (progress < 1) {
        rafRef.current = requestAnimationFrame(tick);
      }
    };

    rafRef.current = requestAnimationFrame(tick);
  }, []);

  const handleGuess = useCallback(
    (choice: HigherLowerChoice) => {
      if (!round || reveal || isGameOver || loading) {
        return;
      }

      const maxLives = mode === 'three-lives' ? 3 : 1;
      const outcome = evaluateSoloGuess(
        {
          mode,
          categoryId,
          leftItem: round.leftItem,
          rightItem: round.rightItem,
          streak,
          lives,
          maxLives,
          usedIds: round.usedIds,
          recentIds: round.recentIds,
          isGameOver: false,
          lastGuessCorrect: null,
        },
        choice,
      );

      const formattedRight = formatHigherLowerValue(round.rightItem.value, round.meta);
      setReveal({
        choice,
        isCorrect: outcome.isCorrect,
        revealedValue: round.rightItem.value,
        revealedFormatted: formattedRight,
      });
      animateValueReveal(round.rightItem.value);

      setStreak(outcome.nextStreak);
      setLives(outcome.nextLives);

      if (outcome.nextStreak > best) {
        const saved = saveHigherLowerBest(categoryId, mode, outcome.nextStreak);
        setBest(saved.best);
        if (saved.isNewRecord) {
          setIsNewRecord(true);
        }
      }

      if (outcome.isCorrect) {
        setAnnouncement(
          `Doğru! ${round.rightItem.name}: ${formattedRight}. Seri: ${outcome.nextStreak}.`,
        );
      } else if (outcome.isGameOver) {
        setAnnouncement(
          `Yanlış! ${round.rightItem.name}: ${formattedRight}. Oyun bitti. Final serin: ${outcome.nextStreak}.`,
        );
      } else {
        setAnnouncement(
          `Yanlış! ${round.rightItem.name}: ${formattedRight}. Kalan can: ${outcome.nextLives}.`,
        );
      }

      const delayMs = outcome.isGameOver ? 1_150 : 1_050;
      advanceTimerRef.current = setTimeout(() => {
        if (outcome.isGameOver) {
          setIsGameOver(true);
          return;
        }

        if (isMixed) {
          const pendingPromise =
            preloadedNextMixedRef.current ??
            loadHigherLowerCategory(pickRandomCategoryId(recentMixedCatsRef.current));
          void pendingPromise.then((nextData) => {
            if (!nextData) {
              setIsGameOver(true);
              return;
            }
            const nextInitial = selectInitialPair(nextData.items, nextData.meta);
            if (!nextInitial) {
              setIsGameOver(true);
              return;
            }
            const scaledResult =
              outcome.nextStreak > 0
                ? selectNextRightItem(
                    nextData.items,
                    nextInitial.leftItem,
                    nextData.meta,
                    [nextInitial.leftItem.id],
                    [nextInitial.leftItem.id],
                    outcome.nextStreak,
                  )
                : null;
            const scaledRight = scaledResult?.item ?? nextInitial.rightItem;
            setRound({
              meta: nextData.meta,
              items: nextData.items,
              leftItem: nextInitial.leftItem,
              rightItem: scaledRight,
              usedIds: scaledResult?.usedIds ?? [nextInitial.leftItem.id, scaledRight.id],
              recentIds: scaledResult?.recentIds ?? [nextInitial.leftItem.id, scaledRight.id],
            });
            setReveal(null);
            setDisplayValue(null);
            queueNextMixedCategory();
          });
          return;
        }

        const nextLeft = round.rightItem;
        const nextRight = selectNextRightItem(
          round.items,
          nextLeft,
          round.meta,
          round.usedIds,
          round.recentIds,
          outcome.nextStreak,
        );
        if (!nextRight) {
          setIsGameOver(true);
          return;
        }
        setRound({
          ...round,
          leftItem: nextLeft,
          rightItem: nextRight.item,
          usedIds: nextRight.usedIds,
          recentIds: nextRight.recentIds,
        });
        setReveal(null);
        setDisplayValue(null);
      }, delayMs);
    },
    [
      animateValueReveal,
      best,
      categoryId,
      isGameOver,
      isMixed,
      lives,
      loading,
      mode,
      queueNextMixedCategory,
      reveal,
      round,
      streak,
    ],
  );

  // Klavye kısayolları: ↑ (Daha fazla) ve ↓ (Daha az)
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT')
      ) {
        return;
      }
      if (isGameOver || loading || reveal) {
        return;
      }
      if (event.key === 'ArrowUp') {
        event.preventDefault();
        handleGuess('higher');
      } else if (event.key === 'ArrowDown') {
        event.preventDefault();
        handleGuess('lower');
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleGuess, isGameOver, loading, reveal]);

  const handleShare = async () => {
    const titleText = isMixed
      ? 'Karışık Mod'
      : (round?.meta.title ?? initialMeta?.title ?? 'Yüksek mi Düşük mü?');
    const modeLabel = mode === 'three-lives' ? '3 Canlı Mod' : 'Klasik';
    const shareText = `Parti Kutusu — Yüksek mi Düşük mü? (${titleText}, ${modeLabel}) oyununda ${streak} seri yaptım! Sen geçebilir misin?`;
    const shareUrl = typeof window !== 'undefined' ? window.location.href : '';

    try {
      if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
        await navigator.share({
          title: 'Parti Kutusu — Yüksek mi Düşük mü?',
          text: shareText,
          url: shareUrl,
        });
        setShareFeedback('Paylaşıldı!');
        return;
      }
      if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(`${shareText} ${shareUrl}`.trim());
        setShareFeedback('Sonuç panoya kopyalandı!');
        return;
      }
      setShareFeedback('Paylaşım desteklenmiyor.');
    } catch {
      setShareFeedback(null);
    }
  };

  const activeMeta = round?.meta ?? initialMeta;
  const maxLives = mode === 'three-lives' ? 3 : 1;

  if (loadError) {
    return (
      <div className="party-card mx-auto flex max-w-lg flex-col items-center gap-4 p-8 text-center">
        <p className="text-base font-bold text-rose-300">{loadError}</p>
        <div className="flex flex-wrap justify-center gap-3">
          <button
            type="button"
            onClick={() => void startFreshGame(mode)}
            className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-amber-300 px-5 text-sm font-black text-slate-950"
          >
            <RotateCcw className="h-4 w-4" aria-hidden="true" />
            Tekrar Dene
          </button>
          <Link
            href="/yuksek-dusuk"
            className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-white/15 bg-white/5 px-5 text-sm font-bold text-white"
          >
            Kategorilere Dön
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div
      ref={shellRef}
      className={
        isFullscreen
          ? 'fixed inset-0 z-[90] flex h-dvh w-full flex-col gap-4 overflow-y-auto overscroll-contain bg-[#030e2c] px-[max(0.75rem,env(safe-area-inset-left))] pb-[max(2rem,env(safe-area-inset-bottom))] pr-[max(0.75rem,env(safe-area-inset-right))] pt-[max(0.75rem,env(safe-area-inset-top))]'
          : 'flex flex-col gap-4'
      }
    >
      {/* Ekran okuyucu duyuru bölgesi */}
      <div className="sr-only" aria-live="polite" aria-atomic="true">
        {announcement}
      </div>

      {/* Üst Kontrol ve Skor Şeridi */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/10 bg-[#141126]/95 px-4 py-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <Link
            href="/yuksek-dusuk"
            className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-white/15 bg-white/5 px-3 text-xs font-extrabold text-slate-200 transition hover:bg-white/10"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            Kategoriler
          </Link>

          <div className="flex items-center gap-2 rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-xs font-extrabold text-white">
            <span aria-hidden="true">{isMixed ? '🎲' : (activeMeta?.emoji ?? '📊')}</span>
            <span>
              {isMixed
                ? `Karışık${activeMeta ? ` • ${activeMeta.title}` : ''}`
                : (activeMeta?.title ?? 'Yükleniyor...')}
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {/* Mod Değiştirici */}
          <div
            role="group"
            aria-label="Oyun modu"
            className="inline-flex rounded-xl border border-white/15 bg-black/30 p-0.5"
          >
            <button
              type="button"
              onClick={() => setMode('classic')}
              aria-pressed={mode === 'classic'}
              className={`min-h-10 rounded-lg px-3 text-xs font-extrabold transition ${
                mode === 'classic'
                  ? 'bg-amber-300 text-slate-950'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              Klasik
            </button>
            <button
              type="button"
              onClick={() => setMode('three-lives')}
              aria-pressed={mode === 'three-lives'}
              className={`min-h-10 rounded-lg px-3 text-xs font-extrabold transition ${
                mode === 'three-lives'
                  ? 'bg-pink-400 text-slate-950'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              3 Can
            </button>
          </div>

          {mode === 'three-lives' && (
            <div className="inline-flex items-center gap-1 rounded-xl border border-pink-400/30 bg-pink-500/15 px-3 py-2 text-xs font-extrabold text-pink-200">
              <span className="sr-only">
                Kalan can: {lives} / {maxLives}
              </span>
              {Array.from({ length: maxLives }).map((_, i) => (
                <Heart
                  key={i}
                  className={`h-4 w-4 ${i < lives ? 'fill-pink-400 text-pink-400' : 'text-slate-600'}`}
                  aria-hidden="true"
                />
              ))}
            </div>
          )}

          <div className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-400/30 bg-emerald-500/15 px-3 py-2 text-xs font-extrabold text-emerald-200">
            <Flame className="h-4 w-4" aria-hidden="true" />
            <span>Seri: {streak}</span>
          </div>

          <div className="inline-flex items-center gap-1.5 rounded-xl border border-amber-300/35 bg-amber-400/15 px-3 py-2 text-xs font-extrabold text-amber-200">
            <Trophy className="h-4 w-4" aria-hidden="true" />
            <span>Rekor: {best}</span>
          </div>
          <GameFullscreenButton isFullscreen={isFullscreen} onToggle={toggleFullscreen} />
        </div>
      </div>

      {/* Soru Başlığı */}
      {activeMeta && !isGameOver && (
        <div className="text-center">
          <p className="font-display text-lg font-black text-white sm:text-2xl">
            {activeMeta.question}
          </p>
        </div>
      )}

      {/* Yükleniyor */}
      {loading || !round ? (
        <div className="grid gap-4 md:grid-cols-2">
          <div className="h-72 animate-pulse rounded-3xl border border-white/10 bg-[#141126]" />
          <div className="h-72 animate-pulse rounded-3xl border border-white/10 bg-[#141126]" />
        </div>
      ) : isGameOver ? (
        /* Oyun Sonu Ekranı */
        <section className="party-card mx-auto flex w-full max-w-2xl flex-col items-center gap-5 p-6 text-center sm:p-8">
          <div className="flex h-16 w-16 items-center justify-center rounded-3xl bg-gradient-to-br from-amber-300 to-pink-500 text-3xl text-slate-950 shadow-lg">
            {isNewRecord ? '🏆' : '🎯'}
          </div>

          <div>
            {isNewRecord && (
              <span className="mb-2 inline-flex items-center gap-1 rounded-full bg-amber-400/25 px-3 py-1 text-xs font-black text-amber-200">
                🎉 Yeni Kişisel Rekor!
              </span>
            )}
            <h2 className="font-display text-3xl font-black text-white">Oyun Bitti!</h2>
            <p className="mt-1 text-sm text-slate-300">
              {isMixed ? 'Karışık Mod' : round.meta.title} •{' '}
              {mode === 'three-lives' ? '3 Canlı Mod' : 'Klasik Mod'}
            </p>
          </div>

          <div className="grid w-full grid-cols-2 gap-3">
            <div className="rounded-2xl border border-emerald-400/30 bg-emerald-500/10 p-4">
              <p className="text-xs font-bold uppercase tracking-wider text-emerald-200">
                Bu Oyundaki Seri
              </p>
              <p className="mt-1 font-display text-4xl font-black text-white">{streak}</p>
            </div>
            <div className="rounded-2xl border border-amber-300/35 bg-amber-400/10 p-4">
              <p className="text-xs font-bold uppercase tracking-wider text-amber-200">
                En Yüksek Rekorun
              </p>
              <p className="mt-1 font-display text-4xl font-black text-amber-200">{best}</p>
            </div>
          </div>

          {/* Son Karşılaştırma Özeti */}
          <div className="w-full rounded-2xl border border-white/10 bg-black/30 p-4 text-left">
            <p className="text-xs font-extrabold uppercase tracking-wider text-slate-400">
              Son Karşılaştırma ({round.meta.title})
            </p>
            <div className="mt-2 grid gap-2 sm:grid-cols-2">
              <div className="rounded-xl border border-white/10 bg-white/5 p-3">
                <p className="text-xs font-bold text-slate-300">{round.leftItem.name}</p>
                <p className="mt-0.5 font-display text-lg font-black text-white">
                  {formatHigherLowerValue(round.leftItem.value, round.meta)}
                </p>
              </div>
              <div className="rounded-xl border border-rose-400/35 bg-rose-500/10 p-3">
                <p className="text-xs font-bold text-slate-200">{round.rightItem.name}</p>
                <p className="mt-0.5 font-display text-lg font-black text-rose-200">
                  {formatHigherLowerValue(round.rightItem.value, round.meta)}
                </p>
              </div>
            </div>
          </div>

          <div className="flex w-full flex-col gap-2.5 sm:flex-row">
            <button
              type="button"
              onClick={() => void startFreshGame(mode)}
              className="inline-flex min-h-14 flex-1 items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-amber-300 to-orange-400 px-5 text-base font-black text-slate-950 shadow-lg transition hover:brightness-105"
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

            <Link
              href="/yuksek-dusuk"
              className="inline-flex min-h-14 items-center justify-center gap-2 rounded-2xl border border-white/15 bg-white/5 px-5 text-sm font-extrabold text-white transition hover:bg-white/10"
            >
              Kategori Değiştir
            </Link>
          </div>

          {shareFeedback && (
            <p className="text-xs font-bold text-emerald-300" role="status">
              {shareFeedback}
            </p>
          )}

          <Link
            href="/"
            className="inline-flex min-h-11 items-center gap-2 text-xs font-bold text-slate-300 hover:text-amber-300"
          >
            <Users className="h-4 w-4" aria-hidden="true" />
            Arkadaşlarınla 2-4 kişilik oda kurup yarışmak ister misin? Ana sayfaya git →
          </Link>
        </section>
      ) : (
        /* Aktif Karşılaştırma Alanı */
        <div className="relative grid gap-4 md:grid-cols-2">
          {/* Sol / Bilinen Kart */}
          <article
            className={`relative flex min-h-[260px] flex-col items-center justify-center gap-3 overflow-hidden rounded-3xl border border-white/15 bg-gradient-to-br ${getCardPalette(round.leftItem.id)} p-6 text-center shadow-xl sm:min-h-[340px] sm:p-8`}
          >
            <div className="flex h-16 w-20 items-center justify-center rounded-2xl border border-white/20 bg-black/30 text-3xl font-black text-white shadow-inner">
              <FlagOrEmoji
                value={round.leftItem.flag ?? round.leftItem.emoji}
                countryName={round.leftItem.name}
                width={52}
                height={39}
              />
              {!round.leftItem.flag && !round.leftItem.emoji ? (
                <span aria-hidden="true">{getItemInitials(round.leftItem.name)}</span>
              ) : null}
            </div>

            <h2 className="font-display text-2xl font-black leading-tight text-white sm:text-3xl">
              {round.leftItem.name}
            </h2>

            {round.leftItem.note && (
              <p className="text-xs font-semibold text-slate-300">{round.leftItem.note}</p>
            )}

            <div className="mt-2 rounded-2xl border border-amber-300/35 bg-black/35 px-5 py-3">
              <p className="font-display text-3xl font-black tracking-tight text-amber-300 sm:text-4xl">
                {formatHigherLowerValue(round.leftItem.value, round.meta)}
              </p>
            </div>
          </article>

          {/* Orta VS / Sonuç Rozeti */}
          <div className="pointer-events-none flex items-center justify-center md:absolute md:left-1/2 md:top-1/2 md:z-10 md:-translate-x-1/2 md:-translate-y-1/2">
            <div
              className={`flex h-14 w-14 items-center justify-center rounded-full border-2 text-sm font-black shadow-xl transition ${
                reveal
                  ? reveal.isCorrect
                    ? 'border-emerald-300 bg-emerald-500 text-slate-950'
                    : 'border-rose-300 bg-rose-500 text-white'
                  : 'border-white/25 bg-[#020B26] text-amber-300'
              }`}
            >
              {reveal ? (
                reveal.isCorrect ? (
                  <CheckCircle2 className="h-7 w-7" aria-hidden="true" />
                ) : (
                  <XCircle className="h-7 w-7" aria-hidden="true" />
                )
              ) : (
                'VS'
              )}
            </div>
          </div>

          {/* Sağ / Tahmin Kartı */}
          <article
            className={`relative flex min-h-[290px] flex-col items-center justify-center gap-3 overflow-hidden rounded-3xl border bg-gradient-to-br ${getCardPalette(round.rightItem.id)} p-6 text-center shadow-xl sm:min-h-[340px] sm:p-8 ${
              reveal
                ? reveal.isCorrect
                  ? 'border-emerald-400/70'
                  : 'border-rose-400/70'
                : 'border-white/15'
            }`}
          >
            <div className="flex h-16 w-20 items-center justify-center rounded-2xl border border-white/20 bg-black/30 text-3xl font-black text-white shadow-inner">
              <FlagOrEmoji
                value={round.rightItem.flag ?? round.rightItem.emoji}
                countryName={round.rightItem.name}
                width={52}
                height={39}
              />
              {!round.rightItem.flag && !round.rightItem.emoji ? (
                <span aria-hidden="true">{getItemInitials(round.rightItem.name)}</span>
              ) : null}
            </div>

            <h2 className="font-display text-2xl font-black leading-tight text-white sm:text-3xl">
              {round.rightItem.name}
            </h2>

            {reveal ? (
              <div className="mt-2 flex flex-col items-center gap-2">
                {round.rightItem.note && (
                  <p className="text-xs font-semibold text-slate-200">{round.rightItem.note}</p>
                )}
                <div
                  className={`rounded-2xl border px-5 py-3 ${
                    reveal.isCorrect
                      ? 'border-emerald-300/60 bg-emerald-500/20'
                      : 'border-rose-300/60 bg-rose-500/20'
                  }`}
                >
                  <p className="font-display text-3xl font-black tracking-tight text-white sm:text-4xl">
                    {displayValue !== null
                      ? formatHigherLowerValue(displayValue, round.meta)
                      : reveal.revealedFormatted}
                  </p>
                </div>
                <p
                  className={`inline-flex items-center gap-1.5 text-sm font-black ${
                    reveal.isCorrect ? 'text-emerald-300' : 'text-rose-300'
                  }`}
                >
                  {reveal.isCorrect ? (
                    <>
                      <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                      Doğru! Seri +1
                    </>
                  ) : (
                    <>
                      <XCircle className="h-4 w-4" aria-hidden="true" />
                      {lives > 0 ? `Yanlış! Kalan can: ${lives}` : 'Yanlış! Oyun bitti'}
                    </>
                  )}
                </p>
              </div>
            ) : (
              <div className="mt-2 flex w-full max-w-xs flex-col gap-3">
                <button
                  type="button"
                  onClick={() => handleGuess('higher')}
                  style={{ touchAction: 'manipulation' }}
                  className="flex min-h-14 w-full items-center justify-center gap-2 rounded-2xl border border-emerald-300/60 bg-emerald-500/25 px-5 py-3.5 text-base font-black text-emerald-100 shadow-lg transition hover:bg-emerald-500/35 active:scale-[0.98]"
                >
                  <ArrowUp className="h-5 w-5" aria-hidden="true" />
                  {round.meta.higherLabel}
                </button>

                <button
                  type="button"
                  onClick={() => handleGuess('lower')}
                  style={{ touchAction: 'manipulation' }}
                  className="flex min-h-14 w-full items-center justify-center gap-2 rounded-2xl border border-rose-300/60 bg-rose-500/25 px-5 py-3.5 text-base font-black text-rose-100 shadow-lg transition hover:bg-rose-500/35 active:scale-[0.98]"
                >
                  <ArrowDown className="h-5 w-5" aria-hidden="true" />
                  {round.meta.lowerLabel}
                </button>

                <p className="hidden text-[11px] font-semibold text-slate-300 sm:block">
                  Klavye kısayolu: ↑ {round.meta.higherLabel} • ↓ {round.meta.lowerLabel}
                </p>
              </div>
            )}
          </article>
        </div>
      )}

      {/* Şeffaflık / Veri Kaynağı Alt Bilgisi */}
      {activeMeta && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-white/10 bg-[#141126]/80 px-4 py-3 text-xs text-slate-300">
          <span>
            <strong>Kaynak:</strong> {activeMeta.sourceLabel} • Derleme yılı: {activeMeta.asOf}
            {activeMeta.isApproximate ? ' (Yaklaşık değerler)' : ''}
          </span>
          <a
            href={`https://github.com/affanccn/partikutusu/issues/new?title=${encodeURIComponent(
              `[Veri Hatası] Yüksek mi Düşük mü? — ${activeMeta.title}`,
            )}`}
            target="_blank"
            rel="noopener noreferrer"
            className="font-bold text-amber-300 hover:underline"
          >
            Veri hatası bildir
          </a>
        </div>
      )}
    </div>
  );
}
