import type { Metadata, Viewport } from 'next';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { Sparkles } from 'lucide-react';
import { ConnectionBadge } from '../components/ConnectionBadge';
import { PartyBackdrop } from '../components/PartyBackdrop';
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
  themeColor: '#130e36',
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="tr" className="dark">
      <body className="relative min-h-dvh overflow-x-hidden bg-[#120d36] font-sans text-slate-100">
        <PartyBackdrop />

        <div className="mx-auto flex min-h-dvh w-full max-w-[1680px] flex-col px-4 py-4 sm:px-6 sm:py-6 lg:px-8 xl:px-10">
          <header className="relative mb-6 flex items-center justify-between gap-3 overflow-hidden rounded-2xl border border-indigo-300/20 bg-[#120e2e]/85 px-4 py-3 shadow-lg backdrop-blur-md">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-0 bottom-0 h-[1.5px] bg-gradient-to-r from-transparent via-amber-400/50 to-transparent"
            />
            <Link href="/" className="group inline-flex items-center gap-2.5">
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-amber-400 via-orange-500 to-pink-500 text-slate-950 shadow-md shadow-orange-500/30 transition duration-300 group-hover:rotate-6 group-hover:scale-110">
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
