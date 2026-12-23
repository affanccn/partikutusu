'use client';

import { DoorOpen, Gamepad2, Home, UserRound } from 'lucide-react';

export type VeyloTabId = 'home' | 'games' | 'join' | 'profile';

interface BottomNavProps {
  activeTab: VeyloTabId;
  onSelectTab: (tab: VeyloTabId) => void;
}

const TABS: Array<{ id: VeyloTabId; label: string; icon: typeof Home }> = [
  { id: 'home', label: 'Ana Sayfa', icon: Home },
  { id: 'games', label: 'Oyunlar', icon: Gamepad2 },
  { id: 'join', label: 'Odaya Katıl', icon: DoorOpen },
  { id: 'profile', label: 'Profil', icon: UserRound },
];

export function BottomNav({ activeTab, onSelectTab }: BottomNavProps) {
  return (
    <nav
      aria-label="Alt menü"
      className="fixed inset-x-0 bottom-0 z-40 mx-auto w-full max-w-[var(--veylo-app-max-w)] border-t border-white/12 bg-[#041033]/95 px-2 pt-1.5 pb-[max(0.5rem,env(safe-area-inset-bottom))] backdrop-blur-lg"
    >
      <div className="grid grid-cols-4 gap-1">
        {TABS.map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => onSelectTab(tab.id)}
              aria-current={isActive ? 'page' : undefined}
              className={`relative flex min-h-[52px] flex-col items-center justify-center gap-1 rounded-2xl px-1 py-1.5 transition active:scale-95 ${
                isActive ? 'text-white' : 'text-[#89A4D6] hover:text-white/90'
              }`}
            >
              {isActive ? (
                <span
                  aria-hidden="true"
                  className="absolute inset-x-2 top-0.5 h-1 rounded-full bg-gradient-to-r from-[#FF9500] to-[#FF5E00]"
                />
              ) : null}
              <span
                className={`flex h-7 w-11 items-center justify-center rounded-full transition ${
                  isActive
                    ? 'bg-gradient-to-r from-[#FF9500]/25 to-[#FF5E00]/20 text-[#FF9500]'
                    : 'bg-transparent'
                }`}
              >
                <Icon className="h-5 w-5" aria-hidden="true" />
              </span>
              <span className="truncate text-[11px] font-extrabold leading-none">{tab.label}</span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}
