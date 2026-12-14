import type { Metadata, Viewport } from 'next';
import Link from 'next/link';
import type { ReactNode } from 'react';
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
  themeColor: '#09090b',
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="tr" className="dark">
      <body className="min-h-dvh bg-zinc-950 text-zinc-100">
        <div className="mx-auto flex min-h-dvh w-full max-w-md flex-col px-4 py-4">
          <header className="mb-5 flex items-center justify-between gap-3">
            <Link href="/" className="text-lg font-black tracking-tight text-white">
              Parti<span className="text-violet-400">Kutusu</span>
            </Link>
            <ConnectionBadge />
          </header>
          <main className="flex flex-1 flex-col">{children}</main>
        </div>
      </body>
    </html>
  );
}
