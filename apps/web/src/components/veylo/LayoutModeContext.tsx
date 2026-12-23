'use client';

import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import type { VeyloTabId } from './BottomNav';

export type LayoutMode = 'mobile' | 'desktop';
export type LayoutPreference = 'auto' | 'mobile' | 'desktop';

const STORAGE_KEY = 'vopika:layout-mode:v1';

interface LayoutModeContextValue {
  mode: LayoutMode;
  preference: LayoutPreference;
  isHydrated: boolean;
  toggleMode: () => void;
  setPreference: (pref: LayoutPreference) => void;
  activeHomeTab: VeyloTabId;
  setActiveHomeTab: (tab: VeyloTabId) => void;
}

const LayoutModeContext = createContext<LayoutModeContextValue>({
  mode: 'mobile',
  preference: 'auto',
  isHydrated: false,
  toggleMode: () => {},
  setPreference: () => {},
  activeHomeTab: 'home',
  setActiveHomeTab: () => {},
});

function detectDeviceLayout(): LayoutMode {
  if (typeof window === 'undefined') {
    return 'mobile';
  }
  const width = window.innerWidth;
  if (width >= 1024) {
    return 'desktop';
  }
  const ua = typeof navigator !== 'undefined' ? navigator.userAgent : '';
  const isPhoneUa = /Android.*Mobile|iPhone|iPod|BlackBerry|IEMobile|Opera Mini/i.test(ua);
  if (width >= 768 && !isPhoneUa) {
    return 'desktop';
  }
  return 'mobile';
}

function readStoredPreference(): LayoutPreference {
  if (typeof window === 'undefined') {
    return 'auto';
  }
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw === 'mobile' || raw === 'desktop' || raw === 'auto') {
      return raw;
    }
  } catch {
    // Gizli sekme veya depolama kısıtında varsayılana düş
  }
  return 'auto';
}

export function LayoutModeProvider({ children }: { children: ReactNode }) {
  const [preference, setPreferenceState] = useState<LayoutPreference>('auto');
  const [mode, setMode] = useState<LayoutMode>('mobile');
  const [isHydrated, setIsHydrated] = useState(false);
  const [activeHomeTab, setActiveHomeTab] = useState<VeyloTabId>('home');

  useEffect(() => {
    const stored = readStoredPreference();
    setPreferenceState(stored);
    setMode(stored === 'auto' ? detectDeviceLayout() : stored);
    setIsHydrated(true);
  }, []);

  useEffect(() => {
    if (!isHydrated) return;
    if (preference !== 'auto') {
      setMode(preference);
      return;
    }
    const sync = () => {
      setMode(detectDeviceLayout());
    };
    sync();
    window.addEventListener('resize', sync);
    return () => window.removeEventListener('resize', sync);
  }, [preference, isHydrated]);

  const setPreference = useCallback((next: LayoutPreference) => {
    setPreferenceState(next);
    setMode(next === 'auto' ? detectDeviceLayout() : next);
    try {
      window.localStorage.setItem(STORAGE_KEY, next);
    } catch {
      // Yoksay
    }
  }, []);

  const toggleMode = useCallback(() => {
    setPreference(mode === 'desktop' ? 'mobile' : 'desktop');
  }, [mode, setPreference]);

  return (
    <LayoutModeContext.Provider
      value={{
        mode,
        preference,
        isHydrated,
        toggleMode,
        setPreference,
        activeHomeTab,
        setActiveHomeTab,
      }}
    >
      {children}
    </LayoutModeContext.Provider>
  );
}

export function useLayoutMode(): LayoutModeContextValue {
  return useContext(LayoutModeContext);
}
