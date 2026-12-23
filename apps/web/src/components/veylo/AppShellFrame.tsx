'use client';

import { Monitor, Smartphone } from 'lucide-react';
import Image from 'next/image';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import type { ReactNode } from 'react';
import { ConnectionBadge } from '../ConnectionBadge';
import type { VeyloTabId } from './BottomNav';
import { useLayoutMode } from './LayoutModeContext';

interface AppShellFrameProps {
  children: ReactNode;
}

const DESKTOP_NAV_ITEMS: Array<{ id: VeyloTabId; label: string }> = [
  { id: 'home', label: 'Ana Sayfa' },
  { id: 'games', label: 'Oyunlar' },
  { id: 'join', label: 'Odaya Katıl' },
  { id: 'profile', label: 'Profil' },
];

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

function LayoutSwitchButton({ compact = false }: { compact?: boolean }) {
  const { mode, toggleMode } = useLayoutMode();
  const isDesktop = mode === 'desktop';

  return (
    <button
      type="button"
      onClick={toggleMode}
      aria-label={isDesktop ? 'Telefon tasarımına geç' : 'Masaüstü tasarımına geç'}
      title={isDesktop ? 'Telefon görünümüne geç' : 'Bilgisayar görünümüne geç'}
      className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-white/15 bg-[#081E52]/90 px-2.5 text-xs font-extrabold text-[#C2D4F4] transition hover:border-[#FF9500]/55 hover:text-white active:scale-95"
    >
      {isDesktop ? (
        <>
          <Smartphone className="h-4 w-4 shrink-0 text-[#FF9500]" aria-hidden="true" />
          <span>Mobil</span>
        </>
      ) : (
        <>
          <Monitor className="h-4 w-4 shrink-0 text-[#FF9500]" aria-hidden="true" />
          <span>{compact ? 'PC' : 'Masaüstü'}</span>
        </>
      )}
    </button>
  );
}

export function AppShellFrame({ children }: AppShellFrameProps) {
  const pathname = usePathname() || '/';
  const { mode, activeHomeTab, setActiveHomeTab } = useLayoutMode();
  const isHome = pathname === '/';
  const isWideGameRoute =
    pathname.startsWith('/oda/') ||
    pathname.startsWith('/backrooms') ||
    pathname.startsWith('/gokyuzu-parkuru');

  const handleBrandClick = () => {
    setActiveHomeTab('home');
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
          <div className="flex items-center gap-2">
            <LayoutSwitchButton compact />
            <ConnectionBadge />
          </div>
        </header>

        <main id="main-content" className="flex flex-1 flex-col">
          {children}
        </main>
      </div>
    );
  }

  if (mode === 'desktop') {
    return (
      <div className="flex min-h-dvh w-full flex-col">
        <header
          data-site-header
          className="sticky top-0 z-30 border-b border-white/10 bg-[#041033]/92 backdrop-blur-lg"
        >
          <div className="mx-auto flex min-h-[68px] w-full max-w-[1280px] items-center justify-between gap-4 px-6">
            <Link
              href="/"
              onClick={handleBrandClick}
              aria-label="Vopika Ana Sayfa"
              className="inline-flex min-h-[44px] shrink-0 items-center"
            >
              <VopikaBrandMark />
            </Link>

            {isHome ? (
              <nav aria-label="Ana menü" className="flex items-center gap-1">
                {DESKTOP_NAV_ITEMS.map((item) => {
                  const isActive = activeHomeTab === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        setActiveHomeTab(item.id);
                        window.scrollTo({ top: 0, behavior: 'smooth' });
                      }}
                      aria-current={isActive ? 'page' : undefined}
                      className={`inline-flex min-h-[44px] items-center rounded-xl px-4 text-sm font-extrabold transition ${
                        isActive
                          ? 'bg-[#FF9500]/18 text-[#FF9500]'
                          : 'text-[#C2D4F4] hover:bg-white/5 hover:text-white'
                      }`}
                    >
                      {item.label}
                    </button>
                  );
                })}
              </nav>
            ) : null}

            <div className="flex shrink-0 items-center gap-2.5">
              <LayoutSwitchButton />
              <ConnectionBadge />
            </div>
          </div>
        </header>

        <main
          id="main-content"
          className="mx-auto flex w-full max-w-[1280px] flex-1 flex-col px-6 py-6"
        >
          {children}
        </main>

        <footer data-site-footer className="mt-auto border-t border-white/10 bg-[#020B26]/80">
          <div className="mx-auto flex w-full max-w-[1280px] items-center justify-between gap-4 px-6 py-4 text-xs text-[#89A4D6]">
            <span className="font-bold text-white/85">Vopika · v0.1.0</span>
            <div className="flex items-center gap-5">
              <Link href="/gizlilik" className="font-semibold hover:text-[#FF9500]">
                Gizlilik &amp; Kullanım
              </Link>
              <a
                href="https://github.com/affanccn/partikutusu/issues"
                target="_blank"
                rel="noopener noreferrer"
                className="font-semibold hover:text-[#FF9500]"
              >
                Geri Bildirim
              </a>
            </div>
          </div>
        </footer>
      </div>
    );
  }

  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-[var(--veylo-app-max-w)] flex-col sm:border-x sm:border-white/10 sm:shadow-[0_0_80px_rgba(1,7,26,0.9)]">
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

        <div className="flex items-center gap-2">
          <LayoutSwitchButton compact />
          <ConnectionBadge />
        </div>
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
