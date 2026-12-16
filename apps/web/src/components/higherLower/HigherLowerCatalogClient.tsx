'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { Flame, Heart, Search, Shuffle, Trophy, Users } from 'lucide-react';
import {
  HIGHER_LOWER_CATEGORIES_META,
  HIGHER_LOWER_GROUPS,
  HIGHER_LOWER_MIXED_CATEGORY_ID,
  type HigherLowerGroupId,
} from '@parti/shared';
import { FlagOrEmoji } from '../FlagImage';
import { readAllHigherLowerBests, type HigherLowerSoloMode } from '../../lib/higherLowerStorage';

export function HigherLowerCatalogClient() {
  const [mode, setMode] = useState<HigherLowerSoloMode>('classic');
  const [query, setQuery] = useState('');
  const [activeGroup, setActiveGroup] = useState<'all' | HigherLowerGroupId>('all');
  const [bests, setBests] = useState<Record<string, number>>({});

  useEffect(() => {
    setBests(readAllHigherLowerBests());
  }, []);

  const totalItems = useMemo(
    () => HIGHER_LOWER_CATEGORIES_META.reduce((acc, c) => acc + c.itemCount, 0),
    [],
  );

  const normalizedQuery = query.trim().toLocaleLowerCase('tr-TR');

  const filteredCategories = useMemo(() => {
    return HIGHER_LOWER_CATEGORIES_META.filter((cat) => {
      if (activeGroup !== 'all' && cat.group !== activeGroup) {
        return false;
      }
      if (!normalizedQuery) {
        return true;
      }
      const groupLabel =
        HIGHER_LOWER_GROUPS.find((g) => g.id === cat.group)?.label.toLocaleLowerCase('tr-TR') ?? '';
      return (
        cat.title.toLocaleLowerCase('tr-TR').includes(normalizedQuery) ||
        cat.question.toLocaleLowerCase('tr-TR').includes(normalizedQuery) ||
        groupLabel.includes(normalizedQuery)
      );
    });
  }, [activeGroup, normalizedQuery]);

  const groupedSections = useMemo(() => {
    return HIGHER_LOWER_GROUPS.map((group) => ({
      ...group,
      categories: filteredCategories.filter((cat) => cat.group === group.id),
    })).filter((section) => section.categories.length > 0);
  }, [filteredCategories]);

  const modeQuery = mode === 'three-lives' ? '?mod=3can' : '';
  const mixedBest = bests[`${HIGHER_LOWER_MIXED_CATEGORY_ID}:${mode}`] ?? 0;

  return (
    <div className="flex flex-col gap-6">
      {/* Mod Seçici ve Karışık Mod Öne Çıkan Kartı */}
      <section className="grid gap-4 lg:grid-cols-[1.4fr_1fr]">
        <Link
          href={`/yuksek-dusuk/${HIGHER_LOWER_MIXED_CATEGORY_ID}${modeQuery}`}
          className="group relative flex flex-col justify-between gap-4 overflow-hidden rounded-3xl border border-amber-400/40 bg-gradient-to-br from-amber-500/20 via-fuchsia-600/15 to-[#17132c] p-5 shadow-xl shadow-black/40 transition hover:border-amber-300/70 hover:brightness-110 sm:p-6"
        >
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3">
              <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-amber-300 to-orange-500 text-2xl text-slate-950 shadow-lg">
                <Shuffle className="h-6 w-6" aria-hidden="true" />
              </span>
              <div>
                <span className="inline-flex items-center gap-1 rounded-full bg-amber-400/20 px-2.5 py-0.5 text-[11px] font-extrabold uppercase tracking-wide text-amber-200">
                  Önerilen Mod
                </span>
                <h2 className="mt-1 font-display text-2xl font-black text-white">
                  Karışık (Tüm {HIGHER_LOWER_CATEGORIES_META.length} Kategori)
                </h2>
              </div>
            </div>
            {mixedBest > 0 && (
              <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-amber-300/40 bg-amber-400/20 px-3 py-1 text-xs font-extrabold text-amber-200">
                <Trophy className="h-3.5 w-3.5" aria-hidden="true" />
                Rekor: {mixedBest}
              </span>
            )}
          </div>

          <p className="text-sm leading-relaxed text-slate-200">
            Her turda Coğrafya, Sinema, Spor, Hayvanlar, Bilim ve Tarih arasından rastgele yeni bir
            kategori gelir. Toplam <strong>{totalItems.toLocaleString('tr-TR')}</strong> doğrulanmış
            öğe ile kesintisiz rekor koşusu!
          </p>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <span className="inline-flex min-h-11 items-center gap-2 rounded-2xl bg-gradient-to-r from-amber-300 to-orange-400 px-5 py-2.5 text-sm font-black text-slate-950 shadow-md transition group-hover:scale-[1.02]">
              Karışık Oyna →
            </span>
            <span className="text-xs font-semibold text-slate-300">
              {mode === 'classic' ? 'Klasik: 1 hata oyunu bitirir' : '3 Can: 3 hata hakkı'}
            </span>
          </div>
        </Link>

        {/* Mod Seçimi & Arkadaşlarla Oyna Kartı */}
        <div className="party-card flex flex-col justify-between gap-4 p-5">
          <div>
            <p className="text-xs font-extrabold uppercase tracking-wider text-slate-300">
              Oyun Modu
            </p>
            <div
              role="group"
              aria-label="Tek kişilik oyun modu seçimi"
              className="mt-2.5 grid grid-cols-2 gap-2.5"
            >
              <button
                type="button"
                onClick={() => setMode('classic')}
                aria-pressed={mode === 'classic'}
                className={`flex min-h-12 flex-col items-center justify-center rounded-2xl border px-3 py-2 text-sm font-extrabold transition ${
                  mode === 'classic'
                    ? 'border-amber-300 bg-amber-400/20 text-amber-200 shadow-inner'
                    : 'border-white/15 bg-white/5 text-slate-200 hover:bg-white/10'
                }`}
              >
                <span className="inline-flex items-center gap-1.5">
                  <Flame className="h-4 w-4" aria-hidden="true" />
                  Klasik
                </span>
                <span className="text-[11px] font-semibold text-slate-300">1 Can • Saf Rekor</span>
              </button>

              <button
                type="button"
                onClick={() => setMode('three-lives')}
                aria-pressed={mode === 'three-lives'}
                className={`flex min-h-12 flex-col items-center justify-center rounded-2xl border px-3 py-2 text-sm font-extrabold transition ${
                  mode === 'three-lives'
                    ? 'border-pink-400 bg-pink-500/20 text-pink-200 shadow-inner'
                    : 'border-white/15 bg-white/5 text-slate-200 hover:bg-white/10'
                }`}
              >
                <span className="inline-flex items-center gap-1.5">
                  <Heart className="h-4 w-4" aria-hidden="true" />3 Canlı Mod
                </span>
                <span className="text-[11px] font-semibold text-slate-300">3 Hata Hakkı</span>
              </button>
            </div>
          </div>

          <div className="rounded-2xl border border-violet-400/30 bg-violet-500/10 p-3.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-sm font-bold text-white">
                <Users className="h-4 w-4 text-violet-300" aria-hidden="true" />
                Arkadaşlarınla Yarış (2-4 Kişi)
              </div>
              <Link
                href="/"
                className="inline-flex min-h-11 shrink-0 items-center rounded-xl border border-violet-300/40 bg-violet-500/25 px-3 text-xs font-extrabold text-violet-100 transition hover:bg-violet-500/40"
              >
                Oda Kur
              </Link>
            </div>
            <p className="mt-1 text-xs text-slate-300">
              Aynı soruda gizlice tahmin et, yanlış bilen can kaybetsin, son kalan kazansın!
            </p>
          </div>
        </div>
      </section>

      {/* Arama ve Grup Filtresi */}
      <section className="flex flex-col gap-3">
        <div className="relative">
          <label htmlFor="hl-category-search" className="sr-only">
            Kategori ara
          </label>
          <Search
            className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
            aria-hidden="true"
          />
          <input
            id="hl-category-search"
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Kategori ara... (örn. nüfus, film, hayvan, futbol, Türkiye)"
            className="min-h-12 w-full rounded-2xl border border-white/15 bg-[#141126] py-3 pl-11 pr-4 text-sm text-white placeholder:text-slate-400 focus:border-amber-300 focus:outline-none focus:ring-2 focus:ring-amber-300/40"
          />
        </div>

        <div role="group" aria-label="Kategori grubu filtresi" className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setActiveGroup('all')}
            aria-pressed={activeGroup === 'all'}
            className={`min-h-11 rounded-full border px-3.5 text-xs font-extrabold transition ${
              activeGroup === 'all'
                ? 'border-amber-300 bg-amber-300 text-slate-950'
                : 'border-white/15 bg-white/5 text-slate-200 hover:bg-white/10'
            }`}
          >
            Tümü ({HIGHER_LOWER_CATEGORIES_META.length})
          </button>
          {HIGHER_LOWER_GROUPS.map((group) => (
            <button
              key={group.id}
              type="button"
              onClick={() => setActiveGroup(group.id)}
              aria-pressed={activeGroup === group.id}
              className={`min-h-11 rounded-full border px-3.5 text-xs font-extrabold transition ${
                activeGroup === group.id
                  ? 'border-amber-300 bg-amber-300 text-slate-950'
                  : 'border-white/15 bg-white/5 text-slate-200 hover:bg-white/10'
              }`}
            >
              <span aria-hidden="true" className="mr-1">
                {group.emoji}
              </span>
              {group.label}
            </button>
          ))}
        </div>
      </section>

      {/* Kategori Grupları */}
      {groupedSections.length === 0 ? (
        <div className="party-card p-8 text-center">
          <p className="text-base font-bold text-white">Aramanla eşleşen kategori bulunamadı.</p>
          <button
            type="button"
            onClick={() => {
              setQuery('');
              setActiveGroup('all');
            }}
            className="mt-3 inline-flex min-h-11 items-center rounded-xl border border-amber-300/40 bg-amber-400/15 px-4 text-xs font-extrabold text-amber-200 hover:bg-amber-400/25"
          >
            Filtreyi Temizle
          </button>
        </div>
      ) : (
        <div className="flex flex-col gap-7">
          {groupedSections.map((section) => (
            <section key={section.id} aria-labelledby={`group-${section.id}`}>
              <div className="mb-3 flex items-center justify-between gap-2">
                <h2
                  id={`group-${section.id}`}
                  className="font-display text-lg font-black text-white sm:text-xl"
                >
                  <span aria-hidden="true" className="mr-2">
                    {section.emoji}
                  </span>
                  {section.label}
                </h2>
                <span className="text-xs font-bold text-slate-400">
                  {section.categories.length} kategori
                </span>
              </div>

              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                {section.categories.map((cat) => {
                  const catBest = bests[`${cat.id}:${mode}`] ?? 0;
                  return (
                    <Link
                      key={cat.id}
                      href={`/yuksek-dusuk/${cat.id}${modeQuery}`}
                      className="group flex flex-col justify-between gap-3 rounded-2xl border border-white/10 bg-[#141126]/95 p-4 shadow-md transition hover:-translate-y-0.5 hover:border-amber-300/50 hover:bg-[#1a1632]"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-white/5 text-2xl ring-1 ring-white/10">
                          <FlagOrEmoji
                            value={cat.emoji}
                            countryName={cat.title}
                            width={32}
                            height={24}
                          />
                        </span>
                        {catBest > 0 ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-amber-400/20 px-2.5 py-1 text-[11px] font-extrabold text-amber-200">
                            <Trophy className="h-3 w-3" aria-hidden="true" />
                            {catBest}
                          </span>
                        ) : (
                          <span className="rounded-full bg-white/5 px-2.5 py-1 text-[11px] font-bold text-slate-300">
                            {cat.itemCount} öğe
                          </span>
                        )}
                      </div>

                      <div>
                        <h3 className="font-display text-base font-extrabold text-white group-hover:text-amber-200">
                          {cat.title}
                        </h3>
                        <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-slate-300">
                          {cat.question}
                        </p>
                      </div>

                      <div className="flex items-center justify-between border-t border-white/10 pt-2.5 text-[11px] text-slate-400">
                        <span>
                          {cat.isApproximate ? `Yaklaşık • ${cat.asOf}` : `Derleme: ${cat.asOf}`}
                        </span>
                        <span className="font-bold text-amber-300 group-hover:translate-x-0.5 transition">
                          Oyna →
                        </span>
                      </div>
                    </Link>
                  );
                })}
              </div>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
