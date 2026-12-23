'use client';

import Image from 'next/image';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import type { ReactNode } from 'react';
import { ConnectionBadge } from '../ConnectionBadge';

interface AppShellFrameProps {
  children: ReactNode;
}

function VopikaBrandMark() {
  return (
    <span className="inline-flex items-center gap-2">
      <Image
        src="/brand/vopika-mark.png"
        alt=""
        width={42}
        height={32}
        priority
        aria-hidden="true"
        className="h-8 w-auto object-contain"
      />
      <span className="font-display text-[23px] font-black leading-none tracking-tight text-white">
        Vopika
      </span>
    </span>
  );
}

export function AppShellFrame({ children }: AppShellFrameProps) {
  const pathname = usePathname() || '/';
  const isHome = pathname === '/';
  const isWideGameRoute =
    pathname.startsWith('/oda/') ||
    pathname.startsWith('/backrooms') ||
    pathname.startsWith('/gokyuzu-parkuru');

  const handleBrandClick = () => {
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('vopika:go-home'));
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  if (isWideGameRoute) {
    return (
      <div className="mx-auto flex min-h-dvh w-full max-w-[1680px] flex-col px-3 py-3 pb-[max(1rem,env(safe-area-inset-bottom))] sm:px-6 sm:py-5">
        <header
          data-site-header
          className="mb-3 flex min-h-[56px] items-center justify-between gap-2 rounded-2xl border border-white/12 bg-[#081E52]/90 px-3.5 py-2 shadow-lg shadow-black/40 backdrop-blur-md"
        >
          <Link
            href="/"
            onClick={handleBrandClick}
            aria-label="Vopika Ana Sayfa"
            className="inline-flex min-h-[44px] items-center"
          >
            <VopikaBrandMark />
          </Link>
          <ConnectionBadge />
        </header>

        <main id="main-content" className="flex flex-1 flex-col">
          {children}
        </main>
      </div>
    );
  }

  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-[var(--veylo-app-max-w)] flex-col sm:border-x sm:border-white/10 sm:bg-[#020B26]/65 sm:shadow-[0_0_80px_rgba(1,7,26,0.9)]">
      <header
        data-site-header
        className="sticky top-0 z-30 flex min-h-[60px] items-center justify-between gap-2 border-b border-white/10 bg-[#041033]/92 px-4 pt-[max(0.5rem,env(safe-area-inset-top))] pb-2.5 backdrop-blur-lg"
      >
        <Link
          href="/"
          onClick={handleBrandClick}
          aria-label="Vopika Ana Sayfa"
          className="inline-flex min-h-[44px] items-center"
        >
          <VopikaBrandMark />
        </Link>

        <ConnectionBadge />
      </header>

      <main
        id="main-content"
        className={`flex flex-1 flex-col px-4 pt-4 ${
          isHome
            ? 'pb-[calc(var(--veylo-nav-height)+max(1.25rem,env(safe-area-inset-bottom)))]'
            : 'pb-[max(1.5rem,env(safe-area-inset-bottom))]'
        }`}
      >
        {children}
      </main>

      {!isHome ? (
        <footer
          data-site-footer
          className="mt-auto flex items-center justify-between gap-3 border-t border-white/10 px-4 py-4 pb-[max(1rem,env(safe-area-inset-bottom))] text-xs text-[#89A4D6]"
        >
          <span className="font-bold text-white/85">Vopika</span>
          <Link href="/gizlilik" className="font-semibold hover:text-[#FF9500]">
            Gizlilik &amp; Kullanım
          </Link>
        </footer>
      ) : null}
    </div>
  );
}
