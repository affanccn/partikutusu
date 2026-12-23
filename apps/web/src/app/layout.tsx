import type { Metadata, Viewport } from 'next';
import { Nunito } from 'next/font/google';
import localFont from 'next/font/local';
import type { ReactNode } from 'react';
import { PartyBackdrop } from '../components/PartyBackdrop';
import { PwaRegister } from '../components/PwaRegister';
import { AppShellFrame } from '../components/veylo/AppShellFrame';
import { LayoutModeProvider } from '../components/veylo/LayoutModeContext';
import { HOME_FEATURED_GAMES } from '../lib/gameCatalog';
import './globals.css';

const nunito = Nunito({
  subsets: ['latin', 'latin-ext'],
  weight: ['500', '600', '700', '800', '900'],
  display: 'swap',
  variable: '--font-veylo-sans',
});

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

const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL || 'https://vopika.com').replace(/\/+$/, '');

const WEB_APP_JSON_LD = {
  '@context': 'https://schema.org',
  '@type': 'WebApplication',
  name: 'Vopika',
  applicationCategory: 'GameApplication',
  operatingSystem: 'Web',
  inLanguage: 'tr',
  description: `4 haneli oda koduyla arkadaşlarınla anında ${HOME_FEATURED_GAMES.length} canlı parti oyunu oyna.`,
  url: SITE_URL,
  offers: {
    '@type': 'Offer',
    price: '0',
    priceCurrency: 'TRY',
  },
};

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: 'Vopika — Canlı Parti Oyunları',
  description: `4 haneli oda koduyla arkadaşlarınla anında ${HOME_FEATURED_GAMES.length} canlı parti oyunu oyna.`,
  alternates: {
    canonical: '/',
  },
  manifest: '/manifest.webmanifest',
  appleWebApp: {
    capable: true,
    statusBarStyle: 'black-translucent',
    title: 'Vopika',
  },
  icons: {
    icon: [
      { url: '/favicon-32x32.png', sizes: '32x32', type: 'image/png' },
      { url: '/favicon.png', sizes: '64x64', type: 'image/png' },
      { url: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' },
    ],
    shortcut: '/favicon.png',
    apple: '/apple-touch-icon.png',
  },
  openGraph: {
    title: 'Vopika — Canlı Parti Oyunları',
    description:
      'İndirme gerektirmeden, 4 haneli oda koduyla arkadaşlarınla tarayıcıdan hemen oyna.',
    url: SITE_URL,
    siteName: 'Vopika',
    type: 'website',
    locale: 'tr_TR',
    images: [
      {
        url: '/og-image.png',
        width: 1200,
        height: 630,
        alt: `Vopika — ${HOME_FEATURED_GAMES.length} Canlı Türkçe Parti Oyunu`,
      },
    ],
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Vopika — Canlı Parti Oyunları',
    description: `İndirme gerektirmeden, 4 haneli oda koduyla arkadaşlarınla anında ${HOME_FEATURED_GAMES.length} parti oyunu oyna.`,
    images: ['/og-image.png'],
  },
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  themeColor: '#020B26',
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="tr" className={`dark ${nunito.variable} ${plusJakarta.variable}`}>
      <body className="relative min-h-dvh bg-[#020B26] font-sans text-white">
        <script type="application/ld+json">{JSON.stringify(WEB_APP_JSON_LD)}</script>
        <a
          href="#main-content"
          className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-xl focus:bg-[#FF9500] focus:px-4 focus:py-2 focus:text-sm focus:font-extrabold focus:text-white"
        >
          İçeriğe geç
        </a>
        <PwaRegister />
        <PartyBackdrop />
        <LayoutModeProvider>
          <AppShellFrame>{children}</AppShellFrame>
        </LayoutModeProvider>
      </body>
    </html>
  );
}
