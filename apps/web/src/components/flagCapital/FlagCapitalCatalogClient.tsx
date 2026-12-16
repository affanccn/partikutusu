'use client';

import {
  FLAG_CAPITAL_DIFFICULTIES,
  FLAG_CAPITAL_DIFFICULTY_LABELS,
  FLAG_CAPITAL_QUESTION_TYPES,
  FLAG_CAPITAL_QUESTION_TYPE_LABELS,
  FLAG_CAPITAL_REGIONS,
  FLAG_CAPITAL_REGION_LABELS,
  FLAG_CAPITAL_SOLO_MODES,
  FLAG_CAPITAL_SOLO_MODE_META,
  type FlagCapitalDifficulty,
  type FlagCapitalQuestionType,
  type FlagCapitalRegion,
  type FlagCapitalSoloMode,
} from '@parti/shared';
import { ArrowLeft, Clock, Flame, Globe2, Heart, Play, Trophy, Users } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { loadFlagCapitalBest } from '../../lib/flagCapitalStorage';
import { FlagImage } from '../FlagImage';

export function FlagCapitalCatalogClient() {
  const [questionType, setQuestionType] = useState<FlagCapitalQuestionType>('mixed');
  const [difficulty, setDifficulty] = useState<FlagCapitalDifficulty>('medium');
  const [region, setRegion] = useState<FlagCapitalRegion>('dunya');
  const [bests, setBests] = useState<Record<FlagCapitalSoloMode, number>>({
    seri: 0,
    'uc-can': 0,
    'altmis-saniye': 0,
  });

  useEffect(() => {
    setBests({
      seri: loadFlagCapitalBest('seri'),
      'uc-can': loadFlagCapitalBest('uc-can'),
      'altmis-saniye': loadFlagCapitalBest('altmis-saniye'),
    });
  }, []);

  const query = `?tip=${encodeURIComponent(questionType)}&zorluk=${encodeURIComponent(difficulty)}&bolge=${encodeURIComponent(region)}`;

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-6 pb-12">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          href="/"
          className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-white/15 bg-white/5 px-3.5 text-sm font-bold text-slate-200 transition hover:bg-white/10"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Ana Sayfa
        </Link>
        <Link
          href="/"
          className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-sky-400/35 bg-sky-500/15 px-3.5 text-xs font-extrabold text-sky-200 transition hover:bg-sky-500/25"
        >
          <Users className="h-4 w-4" aria-hidden="true" />
          2-4 Kişilik Oda Kur
        </Link>
      </div>

      {/* Hero */}
      <section className="party-card relative overflow-hidden border-sky-400/35 p-6 sm:p-8">
        <div className="flex flex-col justify-between gap-6 lg:flex-row lg:items-center">
          <div className="flex flex-col gap-2.5">
            <span className="inline-flex w-fit items-center gap-1.5 rounded-full border border-sky-300/40 bg-sky-500/20 px-3 py-1 text-xs font-extrabold text-sky-200">
              <Globe2 className="h-3.5 w-3.5" aria-hidden="true" />
              154 BM Üyesi Ülke • Yerel SVG Bayraklar
            </span>
            <h1 className="font-display text-3xl font-black text-white sm:text-4xl">
              Bayrak ve Başkent
            </h1>
            <p className="max-w-2xl text-sm leading-relaxed text-slate-300">
              Dünya bayraklarını ve başkentlerini test et! Soru tipini, zorluğu ve bölgeyi seç;
              Seri, 3 Can veya 60 Saniye modunda kişisel rekorunu kır.
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-2.5">
            <FlagImage isoCode="tr" countryName="Türkiye" width={64} height={48} priority />
            <FlagImage isoCode="jp" countryName="Japonya" width={64} height={48} priority />
            <FlagImage isoCode="br" countryName="Brezilya" width={64} height={48} priority />
          </div>
        </div>
      </section>

      {/* Filtreler */}
      <section className="party-card flex flex-col gap-4 p-5">
        <div className="flex flex-col gap-2">
          <span className="text-xs font-extrabold uppercase tracking-wider text-slate-300">
            Soru Tipi
          </span>
          <div className="flex flex-wrap gap-2">
            {FLAG_CAPITAL_QUESTION_TYPES.map((type) => (
              <button
                key={type}
                type="button"
                aria-pressed={questionType === type}
                onClick={() => setQuestionType(type)}
                className={`min-h-11 rounded-xl border px-3.5 text-xs font-extrabold transition ${
                  questionType === type
                    ? 'border-sky-300 bg-sky-500/25 text-white'
                    : 'border-white/15 bg-white/5 text-slate-300 hover:bg-white/10'
                }`}
              >
                {FLAG_CAPITAL_QUESTION_TYPE_LABELS[type]}
              </button>
            ))}
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="flex flex-col gap-2">
            <span className="text-xs font-extrabold uppercase tracking-wider text-slate-300">
              Zorluk
            </span>
            <div className="flex flex-wrap gap-2">
              {FLAG_CAPITAL_DIFFICULTIES.map((diff) => (
                <button
                  key={diff}
                  type="button"
                  aria-pressed={difficulty === diff}
                  onClick={() => setDifficulty(diff)}
                  className={`min-h-11 flex-1 rounded-xl border px-3 text-xs font-extrabold transition ${
                    difficulty === diff
                      ? 'border-amber-300 bg-amber-400/20 text-amber-100'
                      : 'border-white/15 bg-white/5 text-slate-300 hover:bg-white/10'
                  }`}
                >
                  {FLAG_CAPITAL_DIFFICULTY_LABELS[diff]}
                </button>
              ))}
            </div>
            <p className="text-[11px] text-slate-400">
              Kolay: rastgele şıklar • Orta: aynı kıta • Zor: benzer bayraklar ve komşular
            </p>
          </div>

          <div className="flex flex-col gap-2">
            <span className="text-xs font-extrabold uppercase tracking-wider text-slate-300">
              Bölge
            </span>
            <div className="flex flex-wrap gap-1.5">
              {FLAG_CAPITAL_REGIONS.map((reg) => (
                <button
                  key={reg}
                  type="button"
                  aria-pressed={region === reg}
                  onClick={() => setRegion(reg)}
                  className={`min-h-11 rounded-xl border px-3 text-xs font-extrabold transition ${
                    region === reg
                      ? 'border-emerald-300 bg-emerald-500/20 text-emerald-100'
                      : 'border-white/15 bg-white/5 text-slate-300 hover:bg-white/10'
                  }`}
                >
                  {FLAG_CAPITAL_REGION_LABELS[reg]}
                </button>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* 3 Tek Kişilik Mod Kartı */}
      <section className="grid gap-4 md:grid-cols-3">
        {FLAG_CAPITAL_SOLO_MODES.map((modeId) => {
          const meta = FLAG_CAPITAL_SOLO_MODE_META[modeId];
          const best = bests[modeId];
          const Icon = modeId === 'seri' ? Flame : modeId === 'uc-can' ? Heart : Clock;
          return (
            <Link
              key={modeId}
              href={`/bayrak-baskent/${modeId}${query}`}
              className="party-card group flex flex-col justify-between gap-4 border-white/15 p-5 transition hover:-translate-y-0.5 hover:border-sky-300/60"
            >
              <div className="flex flex-col gap-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex h-11 w-11 items-center justify-center rounded-2xl bg-sky-500/20 text-sky-300">
                    <Icon className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <span className="inline-flex items-center gap-1 rounded-full bg-amber-400/20 px-2.5 py-1 text-xs font-extrabold text-amber-200">
                    <Trophy className="h-3.5 w-3.5" aria-hidden="true" />
                    Rekor: {best}
                  </span>
                </div>
                <h2 className="font-display text-xl font-black text-white group-hover:text-sky-200">
                  {meta.title}
                </h2>
                <p className="text-xs leading-relaxed text-slate-300">{meta.subtitle}</p>
              </div>

              <span className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-sky-300 to-emerald-300 text-sm font-black text-slate-950 shadow-md transition group-hover:brightness-105">
                <Play className="h-4 w-4" aria-hidden="true" />
                Başla ({meta.badge})
              </span>
            </Link>
          );
        })}
      </section>
    </div>
  );
}
