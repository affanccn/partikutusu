import type { Metadata, Viewport } from 'next';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { Gamepad2, Sparkles } from 'lucide-react';
import { ConnectionBadge } from '../components/ConnectionBadge';
import { PartyBackdrop } from '../components/PartyBackdrop';
import { PwaRegister } from '../components/PwaRegister';
import { HOME_FEATURED_GAMES } from '../lib/gameCatalog';
import './globals.css';

export const metadata: Metadata = {
  title: 'Parti Kutusu — Gerçek Zamanlı Parti Oyunları',
  description: `4 haneli oda koduyla arkadaşlarınla tarayıcıdan anında ${HOME_FEATURED_GAMES.length} parti oyunu oyna.`,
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
  viewportFit: 'cover',
  themeColor: '#0b0917',
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="tr" className="dark">
      <body className="relative min-h-dvh overflow-x-hidden bg-[#0b0917] font-sans text-slate-100">
        <PwaRegister />
        <PartyBackdrop />

        <div className="mx-auto flex min-h-dvh w-full max-w-[1680px] flex-col px-4 py-4 pb-[max(1rem,env(safe-area-inset-bottom))] sm:px-6 sm:py-6 lg:px-8 xl:px-10">
          <header className="relative mb-6 flex items-center justify-between gap-3 overflow-hidden rounded-3xl border border-white/10 bg-[#141126]/95 px-4 py-3 shadow-lg shadow-black/45 sm:px-5">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-0 bottom-0 h-[2px] bg-gradient-to-r from-violet-500/60 via-amber-400/70 to-pink-500/60"
            />
            <Link href="/" className="group inline-flex items-center gap-3">
              <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-gradient-to-br from-amber-300 via-orange-400 to-pink-500 text-slate-950 shadow-lg shadow-orange-500/25 ring-1 ring-white/25 transition duration-200 group-hover:rotate-6 group-hover:scale-105">
                <Sparkles className="h-5 w-5" />
              </span>
              <div className="flex flex-col">
                <span className="font-display text-xl font-black tracking-tight text-white sm:text-2xl">
                  Parti
                  <span className="bg-gradient-to-r from-amber-300 via-yellow-200 to-pink-300 bg-clip-text text-transparent">
                    Kutusu
                  </span>
                </span>
                <span className="hidden items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-slate-300 sm:inline-flex">
                  <Gamepad2 className="h-3 w-3 text-amber-300" />
                  {HOME_FEATURED_GAMES.length} Canlı Parti Oyunu
                </span>
              </div>
            </Link>

            <div className="flex items-center gap-2.5">
              <Link
                href="/#oyunlar"
                className="hidden rounded-full border border-white/15 bg-white/5 px-3.5 py-1.5 text-xs font-extrabold text-slate-200 transition hover:bg-white/10 sm:inline-flex"
              >
                Oyunlar ({HOME_FEATURED_GAMES.length})
              </Link>
              <ConnectionBadge />
            </div>
          </header>

          <main id="main-content" className="flex flex-1 flex-col">
            {children}
          </main>

          <footer className="mt-8 flex flex-wrap items-center justify-between gap-3 border-t border-white/10 pt-4 text-xs text-slate-400">
            <div className="flex items-center gap-3">
              <span className="font-bold text-slate-300">Parti Kutusu</span>
              <span>•</span>
              <span>v0.1.0</span>
            </div>
            <div className="flex items-center gap-4">
              <Link href="/gizlilik" className="font-semibold text-slate-300 hover:text-amber-300">
                Gizlilik &amp; Kullanım
              </Link>
              <a
                href="https://github.com/affanccn/partikutusu/issues"
                target="_blank"
                rel="noopener noreferrer"
                className="font-semibold text-slate-300 hover:text-amber-300"
              >
                Geri Bildirim
              </a>
            </div>
          </footer>
        </div>
      </body>
    </html>
  );
}
