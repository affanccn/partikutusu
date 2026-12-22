import type { Metadata, Viewport } from 'next';
import localFont from 'next/font/local';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { Gamepad2, Sparkles } from 'lucide-react';
import { ConnectionBadge } from '../components/ConnectionBadge';
import { PartyBackdrop } from '../components/PartyBackdrop';
import { PwaRegister } from '../components/PwaRegister';
import { HOME_FEATURED_GAMES } from '../lib/gameCatalog';
import './globals.css';

const plusJakarta = localFont({
  src: [
    { path: './fonts/plus-jakarta-sans-latin-400-normal.woff2', weight: '400', style: 'normal' },
    {
      path: './fonts/plus-jakarta-sans-latin-ext-400-normal.woff2',
      weight: '400',
      style: 'normal',
    },
    { path: './fonts/plus-jakarta-sans-latin-600-normal.woff2', weight: '600', style: 'normal' },
    {
      path: './fonts/plus-jakarta-sans-latin-ext-600-normal.woff2',
      weight: '600',
      style: 'normal',
    },
    { path: './fonts/plus-jakarta-sans-latin-700-normal.woff2', weight: '700', style: 'normal' },
    {
      path: './fonts/plus-jakarta-sans-latin-ext-700-normal.woff2',
      weight: '700',
      style: 'normal',
    },
    { path: './fonts/plus-jakarta-sans-latin-800-normal.woff2', weight: '800', style: 'normal' },
    {
      path: './fonts/plus-jakarta-sans-latin-ext-800-normal.woff2',
      weight: '800',
      style: 'normal',
    },
  ],
  display: 'swap',
  variable: '--font-plus-jakarta',
});

const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL || 'https://partikutusu.vercel.app').replace(
  /\/+$/,
  '',
);

const WEB_APP_JSON_LD = {
  '@context': 'https://schema.org',
  '@type': 'WebApplication',
  name: 'Parti Kutusu',
  applicationCategory: 'GameApplication',
  operatingSystem: 'Web',
  inLanguage: 'tr',
  description: `4 haneli oda koduyla arkadaşlarınla tarayıcıdan anında ${HOME_FEATURED_GAMES.length} parti oyunu oyna.`,
  url: SITE_URL,
  offers: {
    '@type': 'Offer',
    price: '0',
    priceCurrency: 'TRY',
  },
};

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: 'Parti Kutusu — Gerçek Zamanlı Parti Oyunları',
  description: `4 haneli oda koduyla arkadaşlarınla tarayıcıdan anında ${HOME_FEATURED_GAMES.length} parti oyunu oyna.`,
  alternates: {
    canonical: '/',
  },
  manifest: '/manifest.webmanifest',
  appleWebApp: {
    capable: true,
    statusBarStyle: 'black-translucent',
    title: 'Parti Kutusu',
  },
  icons: {
    icon: '/icons/icon-192.png',
    apple: '/apple-touch-icon.png',
  },
  openGraph: {
    title: 'Parti Kutusu — Gerçek Zamanlı Parti Oyunları',
    description:
      'İndirme gerektirmeden, 4 haneli oda koduyla arkadaşlarınla tarayıcıdan hemen oyna.',
    url: SITE_URL,
    siteName: 'Parti Kutusu',
    type: 'website',
    locale: 'tr_TR',
    images: [
      {
        url: '/og-image.png',
        width: 1200,
        height: 630,
        alt: `Parti Kutusu — ${HOME_FEATURED_GAMES.length} Canlı Türkçe Parti Oyunu`,
      },
    ],
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Parti Kutusu — Gerçek Zamanlı Parti Oyunları',
    description: `İndirme gerektirmeden, 4 haneli oda koduyla arkadaşlarınla tarayıcıdan anında ${HOME_FEATURED_GAMES.length} parti oyunu oyna.`,
    images: ['/og-image.png'],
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
    <html lang="tr" className={`dark ${plusJakarta.variable}`}>
      <body className="relative min-h-dvh overflow-x-hidden bg-[#0b0917] font-sans text-slate-100">
        <script type="application/ld+json">{JSON.stringify(WEB_APP_JSON_LD)}</script>
        <a
          href="#main-content"
          className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-xl focus:bg-amber-300 focus:px-4 focus:py-2 focus:text-sm focus:font-extrabold focus:text-slate-950"
        >
          İçeriğe geç
        </a>
        <PwaRegister />
        <PartyBackdrop />

        <div className="mx-auto flex min-h-dvh w-full max-w-[1680px] flex-col px-3 py-3 pb-[max(1rem,env(safe-area-inset-bottom))] sm:px-6 sm:py-6 lg:px-8 xl:px-10">
          <header
            data-site-header
            className="relative mb-4 flex items-center justify-between gap-2 overflow-hidden rounded-2xl border border-white/10 bg-[#141126]/95 px-3.5 py-2.5 shadow-lg shadow-black/45 sm:mb-6 sm:gap-3 sm:rounded-3xl sm:px-5 sm:py-3"
          >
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
                href="/yuksek-dusuk"
                className="hidden rounded-full border border-emerald-400/40 bg-emerald-500/15 px-3.5 py-1.5 text-xs font-extrabold text-emerald-200 transition hover:bg-emerald-500/25 sm:inline-flex"
              >
                Tek Kişilik
              </Link>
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

          <footer
            data-site-footer
            className="mt-8 flex flex-wrap items-center justify-between gap-3 border-t border-white/10 pt-4 text-xs text-slate-400"
          >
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
