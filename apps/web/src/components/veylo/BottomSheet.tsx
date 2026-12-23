'use client';

import { X } from 'lucide-react';
import { useEffect, useRef, type ReactNode } from 'react';
import { useLayoutMode } from './LayoutModeContext';

interface BottomSheetProps {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  children: ReactNode;
}

export function BottomSheet({ open, onClose, title, subtitle, children }: BottomSheetProps) {
  const { mode } = useLayoutMode();
  const isDesktop = mode === 'desktop';
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCloseRef.current();
    };
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onClick={onClose}
      className={`fixed inset-0 z-50 flex justify-center bg-[#01071A]/75 backdrop-blur-sm ${
        isDesktop ? 'items-center p-4' : 'items-end'
      }`}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className={`veylo-sheet-up flex max-h-[88dvh] w-full flex-col overflow-hidden bg-[#071B4C] ${
          isDesktop
            ? 'max-w-lg rounded-3xl border border-white/15 shadow-2xl shadow-black/70'
            : 'max-w-[var(--veylo-app-max-w)] rounded-t-[28px] border-t border-white/15 shadow-[0_-18px_48px_-12px_rgba(1,7,26,0.92)]'
        }`}
      >
        {!isDesktop ? (
          <div className="flex justify-center pt-2.5 pb-1" aria-hidden="true">
            <span className="h-1.5 w-11 rounded-full bg-white/25" />
          </div>
        ) : null}

        <div className="flex items-center justify-between gap-3 border-b border-white/10 px-5 py-3.5">
          <div className="min-w-0">
            <h2 className="truncate font-display text-lg font-extrabold text-white">{title}</h2>
            {subtitle ? (
              <p className="truncate text-xs font-medium text-[#B7C8EA]">{subtitle}</p>
            ) : null}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Kapat"
            className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-white/15 bg-[#0B2A6F] text-white transition active:scale-95 hover:bg-[#113588]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div
          className={`overflow-y-auto px-5 pt-4 ${
            isDesktop ? 'pb-5' : 'pb-[max(1.5rem,env(safe-area-inset-bottom))]'
          }`}
        >
          {children}
        </div>
      </div>
    </div>
  );
}
