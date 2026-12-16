import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowLeft, Sparkles } from 'lucide-react';
import { HIGHER_LOWER_CATEGORIES_META } from '@parti/shared';
import { HigherLowerCatalogClient } from '../../components/higherLower/HigherLowerCatalogClient';

const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL || 'https://partikutusu.vercel.app').replace(
  /\/+$/,
  '',
);

export const metadata: Metadata = {
  title: 'Yüksek mi Düşük mü? (Higher or Lower) — Türkçe Oyna | Parti Kutusu',
  description: `Ülke nüfusları, Türkiye illeri, filmler, hayvanlar, uzay, spor ve tarih dahil ${HIGHER_LOWER_CATEGORIES_META.length} Türkçe kategoride tek başına rekor kır veya arkadaşlarınla yarış.`,
  alternates: {
    canonical: '/yuksek-dusuk',
  },
  openGraph: {
    title: 'Yüksek mi Düşük mü? — Türkçe Tek Kişilik ve Çok Oyunculu',
    description: `${HIGHER_LOWER_CATEGORIES_META.length} doğrulanmış Türkçe kategori ile indirmeden tarayıcıda hemen oyna.`,
    url: `${SITE_URL}/yuksek-dusuk`,
    type: 'website',
    locale: 'tr_TR',
  },
};

const GAME_JSON_LD = {
  '@context': 'https://schema.org',
  '@type': 'Game',
  name: 'Yüksek mi Düşük mü? — Parti Kutusu',
  inLanguage: 'tr',
  url: `${SITE_URL}/yuksek-dusuk`,
  description: `${HIGHER_LOWER_CATEGORIES_META.length} Türkçe kategoride iki gerçek değer arasında yüksek mi düşük mü tahmin etme oyunu.`,
  numberOfPlayers: {
    '@type': 'QuantitativeValue',
    minValue: 1,
    maxValue: 4,
  },
};

export default function HigherLowerCatalogPage() {
  const totalItems = HIGHER_LOWER_CATEGORIES_META.reduce((acc, c) => acc + c.itemCount, 0);

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-6 pb-12">
      <script type="application/ld+json">{JSON.stringify(GAME_JSON_LD)}</script>

      <header className="party-card flex flex-col gap-3 p-5 sm:p-7">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Link
            href="/"
            className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-white/15 bg-white/5 px-3 text-xs font-extrabold text-slate-200 transition hover:bg-white/10"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            Ana Sayfa
          </Link>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-400/35 bg-emerald-500/15 px-3 py-1 text-xs font-extrabold text-emerald-200">
            <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
            Odasız • Anında Tek Kişilik Oyna
          </span>
        </div>

        <h1 className="font-display text-3xl font-black tracking-tight text-white sm:text-4xl">
          Yüksek mi Düşük mü?
        </h1>
        <p className="max-w-3xl text-sm leading-relaxed text-slate-200 sm:text-base">
          İki gerçek değer yan yana gelir: soldaki değer açık, sağdaki gizli! Doğru tahmin ettikçe
          serini büyüt ve kendi rekorunu kır.{' '}
          <strong>{HIGHER_LOWER_CATEGORIES_META.length} kategori</strong> ve{' '}
          <strong>{totalItems.toLocaleString('tr-TR')}</strong> doğrulanmış Türkçe öğe seni
          bekliyor.
        </p>
      </header>

      <HigherLowerCatalogClient />
    </div>
  );
}
