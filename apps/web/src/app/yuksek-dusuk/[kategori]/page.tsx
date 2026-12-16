import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import {
  HIGHER_LOWER_CATEGORIES_META,
  HIGHER_LOWER_MIXED_CATEGORY_ID,
  getHigherLowerCategoryMeta,
} from '@parti/shared';
import { HigherLowerSoloGame } from '../../../components/higherLower/HigherLowerSoloGame';

const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL || 'https://partikutusu.vercel.app').replace(
  /\/+$/,
  '',
);

interface PageProps {
  params: Promise<{ kategori: string }>;
}

export function generateStaticParams(): Array<{ kategori: string }> {
  return [
    { kategori: HIGHER_LOWER_MIXED_CATEGORY_ID },
    ...HIGHER_LOWER_CATEGORIES_META.map((cat) => ({ kategori: cat.id })),
  ];
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { kategori } = await params;

  if (kategori === HIGHER_LOWER_MIXED_CATEGORY_ID) {
    return {
      title: 'Karışık Mod — Yüksek mi Düşük mü? | Parti Kutusu',
      description: `${HIGHER_LOWER_CATEGORIES_META.length} kategorinin tamamından karışık sorularla Yüksek mi Düşük mü? oyna ve rekor kır.`,
      alternates: { canonical: `/yuksek-dusuk/${HIGHER_LOWER_MIXED_CATEGORY_ID}` },
    };
  }

  const meta = getHigherLowerCategoryMeta(kategori);
  if (!meta) {
    return { title: 'Kategori Bulunamadı — Parti Kutusu' };
  }

  return {
    title: `${meta.title} — Yüksek mi Düşük mü? | Parti Kutusu`,
    description: `${meta.question} ${meta.itemCount} doğrulanmış öğe ile ${meta.title} kategorisinde Yüksek mi Düşük mü? oyna.`,
    alternates: { canonical: `/yuksek-dusuk/${meta.id}` },
    openGraph: {
      title: `${meta.emoji} ${meta.title} — Yüksek mi Düşük mü?`,
      description: `${meta.question} (${meta.itemCount} öğe, kaynak: ${meta.sourceLabel})`,
      url: `${SITE_URL}/yuksek-dusuk/${meta.id}`,
      type: 'website',
      locale: 'tr_TR',
    },
  };
}

export default async function HigherLowerCategoryPage({ params }: PageProps) {
  const { kategori } = await params;

  const isMixed = kategori === HIGHER_LOWER_MIXED_CATEGORY_ID;
  const meta = isMixed ? null : (getHigherLowerCategoryMeta(kategori) ?? null);

  if (!isMixed && !meta) {
    notFound();
  }

  const title = isMixed
    ? 'Karışık Mod — Yüksek mi Düşük mü?'
    : `${meta!.title} — Yüksek mi Düşük mü?`;
  const description = isMixed
    ? `Her turda ${HIGHER_LOWER_CATEGORIES_META.length} kategoriden rastgele bir karşılaştırma gelir.`
    : `${meta!.question} Kaynak: ${meta!.sourceLabel} (${meta!.asOf}).`;

  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'Game',
    name: title,
    inLanguage: 'tr',
    url: `${SITE_URL}/yuksek-dusuk/${kategori}`,
    description,
    numberOfPlayers: {
      '@type': 'QuantitativeValue',
      minValue: 1,
      maxValue: 4,
    },
  };

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-4 pb-10">
      <script type="application/ld+json">{JSON.stringify(jsonLd)}</script>

      <header className="sr-only">
        <h1>{title}</h1>
        <p>{description}</p>
      </header>

      <HigherLowerSoloGame categoryId={kategori} initialMeta={meta} />
    </div>
  );
}
