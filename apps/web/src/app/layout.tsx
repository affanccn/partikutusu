import type { Metadata, Viewport } from 'next';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { Sparkles } from 'lucide-react';
import { ConnectionBadge } from '../components/ConnectionBadge';
import './globals.css';

export const metadata: Metadata = {
  title: 'Parti Kutusu — Gerçek Zamanlı Parti Oyunları',
  description: '4 haneli oda koduyla arkadaşlarınla tarayıcıdan anında parti oyunları oyna.',
  openGraph: {
    title: 'Parti Kutusu — Gerçek Zamanlı Parti Oyunları',
    description:
      'İndirme gerektirmeden, 4 haneli oda koduyla arkadaşlarınla tarayıcıdan hemen oyna.',
    type: 'website',
    locale: 'tr_TR',
  },
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  themeColor: '#09071a',
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="tr" className="dark">
      <body className="relative min-h-dvh overflow-x-hidden bg-[#09071a] font-sans text-slate-100">
        {/* Sabit koyu lacivert/mor ambient ışıklar */}
        <div aria-hidden="true" className="pointer-events-none fixed inset-0 -z-10 overflow-hidden">
          <div className="absolute -left-24 -top-24 h-80 w-80 rounded-full bg-purple-600/20 blur-3xl" />
          <div className="absolute -right-24 top-20 h-96 w-96 rounded-full bg-pink-500/15 blur-3xl" />
          <div className="absolute bottom-0 left-1/3 h-80 w-80 rounded-full bg-amber-500/10 blur-3xl" />
        </div>

        <div className="mx-auto flex min-h-dvh w-full max-w-5xl flex-col px-4 py-4 sm:px-6 sm:py-6">
          <header className="mb-6 flex items-center justify-between gap-3 rounded-2xl border border-indigo-400/15 bg-[#120e2e]/80 px-4 py-3 shadow-lg backdrop-blur-md">
            <Link href="/" className="group inline-flex items-center gap-2.5">
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-amber-400 via-orange-500 to-pink-500 text-slate-950 shadow-md shadow-orange-500/30 transition group-hover:scale-105">
                <Sparkles className="h-5 w-5" />
              </span>
              <span className="font-display text-xl font-bold tracking-tight text-white sm:text-2xl">
                Parti
                <span className="bg-gradient-to-r from-amber-300 via-orange-400 to-pink-400 bg-clip-text text-transparent">
                  Kutusu
                </span>
              </span>
            </Link>
            <ConnectionBadge />
          </header>

          <main className="flex flex-1 flex-col">{children}</main>
        </div>
      </body>
    </html>
  );
}
