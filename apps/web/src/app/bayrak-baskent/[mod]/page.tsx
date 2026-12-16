import {
  FLAG_CAPITAL_SOLO_MODES,
  FLAG_CAPITAL_SOLO_MODE_META,
  type FlagCapitalSoloMode,
} from '@parti/shared';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { FlagCapitalSoloGame } from '../../../components/flagCapital/FlagCapitalSoloGame';

export function generateStaticParams() {
  return FLAG_CAPITAL_SOLO_MODES.map((mod) => ({ mod }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ mod: string }>;
}): Promise<Metadata> {
  const { mod } = await params;
  if (!(FLAG_CAPITAL_SOLO_MODES as readonly string[]).includes(mod)) {
    return { title: 'Bayrak ve Başkent | Parti Kutusu' };
  }
  const meta = FLAG_CAPITAL_SOLO_MODE_META[mod as FlagCapitalSoloMode];
  return {
    title: `${meta.title} — Bayrak ve Başkent | Parti Kutusu`,
    description: meta.subtitle,
  };
}

export default async function FlagCapitalSoloModePage({
  params,
  searchParams,
}: {
  params: Promise<{ mod: string }>;
  searchParams: Promise<{ tip?: string; zorluk?: string; bolge?: string }>;
}) {
  const { mod } = await params;
  if (!(FLAG_CAPITAL_SOLO_MODES as readonly string[]).includes(mod)) {
    notFound();
  }
  const sp = await searchParams;
  return (
    <FlagCapitalSoloGame
      mode={mod as FlagCapitalSoloMode}
      initialQuestionType={sp.tip}
      initialDifficulty={sp.zorluk}
      initialRegion={sp.bolge}
    />
  );
}
