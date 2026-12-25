'use client';

import { useCallback, useEffect, useState, type RefObject } from 'react';

interface FullscreenElementWithWebkit extends HTMLElement {
  webkitRequestFullscreen?: () => Promise<void> | void;
}

interface DocumentWithWebkitFullscreen extends Document {
  webkitFullscreenElement?: Element | null;
  webkitExitFullscreen?: () => Promise<void> | void;
}

const PSEUDO_FS_CLASS = 'game-pseudo-fullscreen';

function supportsNativeFullscreen(el: FullscreenElementWithWebkit | null): boolean {
  if (typeof document === 'undefined' || !el) return false;
  if (document.fullscreenEnabled === false) return false;
  return (
    typeof el.requestFullscreen === 'function' || typeof el.webkitRequestFullscreen === 'function'
  );
}

/**
 * Tüm oyunlar için ortak tam ekran kancası:
 * - Android Chrome / masaüstü / iPad'de yerel Fullscreen API dener (`navigationUI: 'hide'`).
 * - iOS Safari (iPhone) gibi `div.requestFullscreen` desteklemeyen tarayıcılarda otomatik olarak
 *   `game-pseudo-fullscreen` sahte tam ekran moduna geçer; site üst/alt çubukları ve oda kartları gizlenir.
 */
export function useGameFullscreen<T extends HTMLElement = HTMLDivElement>(
  targetRef?: RefObject<T | null>,
) {
  const [isNativeFullscreen, setIsNativeFullscreen] = useState(false);
  const [isPseudoFullscreen, setIsPseudoFullscreen] = useState(false);

  const isFullscreen = isNativeFullscreen || isPseudoFullscreen;

  useEffect(() => {
    if (typeof document === 'undefined') return;
    const doc = document as DocumentWithWebkitFullscreen;
    const onFsChange = () => {
      const fsEl = doc.fullscreenElement ?? doc.webkitFullscreenElement ?? null;
      const target = targetRef?.current ?? null;
      const active = target ? fsEl === target : Boolean(fsEl);
      setIsNativeFullscreen(active);
      if (active) {
        setIsPseudoFullscreen(false);
      }
    };
    document.addEventListener('fullscreenchange', onFsChange);
    document.addEventListener('webkitfullscreenchange', onFsChange);
    return () => {
      document.removeEventListener('fullscreenchange', onFsChange);
      document.removeEventListener('webkitfullscreenchange', onFsChange);
    };
  }, [targetRef]);

  useEffect(() => {
    if (!isFullscreen || typeof document === 'undefined') return;
    document.documentElement.classList.add(PSEUDO_FS_CLASS);
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && isPseudoFullscreen) {
        setIsPseudoFullscreen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    const rafId = window.requestAnimationFrame(() => {
      window.dispatchEvent(new Event('resize'));
    });
    return () => {
      window.cancelAnimationFrame(rafId);
      document.documentElement.classList.remove(PSEUDO_FS_CLASS);
      window.removeEventListener('keydown', onKeyDown);
      window.requestAnimationFrame(() => {
        window.dispatchEvent(new Event('resize'));
      });
    };
  }, [isFullscreen, isPseudoFullscreen]);

  const enterFullscreen = useCallback(async () => {
    if (typeof document === 'undefined') return;
    const el = (targetRef?.current ?? document.documentElement) as FullscreenElementWithWebkit;
    if (supportsNativeFullscreen(el)) {
      try {
        if (typeof el.requestFullscreen === 'function') {
          await el.requestFullscreen({ navigationUI: 'hide' });
          return;
        }
        if (typeof el.webkitRequestFullscreen === 'function') {
          await el.webkitRequestFullscreen();
          return;
        }
      } catch {
        // iOS / kısıtlı WebView: sahte tam ekrana düş
      }
    }
    setIsPseudoFullscreen(true);
  }, [targetRef]);

  const exitFullscreen = useCallback(async () => {
    if (typeof document === 'undefined') return;
    const doc = document as DocumentWithWebkitFullscreen;
    if (doc.fullscreenElement || doc.webkitFullscreenElement) {
      try {
        if (typeof doc.exitFullscreen === 'function') {
          await doc.exitFullscreen();
        } else if (typeof doc.webkitExitFullscreen === 'function') {
          await doc.webkitExitFullscreen();
        }
      } catch {
        // yoksay
      }
    }
    setIsNativeFullscreen(false);
    setIsPseudoFullscreen(false);
  }, []);

  const toggleFullscreen = useCallback(async () => {
    if (isFullscreen) {
      await exitFullscreen();
    } else {
      await enterFullscreen();
    }
  }, [enterFullscreen, exitFullscreen, isFullscreen]);

  return {
    isFullscreen,
    isNativeFullscreen,
    isPseudoFullscreen,
    enterFullscreen,
    exitFullscreen,
    toggleFullscreen,
  };
}
