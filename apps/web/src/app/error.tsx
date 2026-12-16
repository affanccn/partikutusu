'use client';

import Link from 'next/link';
import { useEffect } from 'react';
import { AlertTriangle, Home, RotateCcw } from 'lucide-react';
import { captureClientException } from '../lib/monitoring';

export default function GlobalErrorPage({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    captureClientException('app.errorBoundary', error);
  }, [error]);

  return (
    <div className="mx-auto flex w-full max-w-lg flex-1 flex-col items-center justify-center py-12">
      <div className="party-card flex w-full flex-col items-center gap-4 border-rose-500/35 p-8 text-center">
        <span className="inline-flex h-14 w-14 items-center justify-center rounded-2xl border border-rose-400/40 bg-rose-500/15 text-rose-300">
          <AlertTriangle className="h-7 w-7" />
        </span>
        <h1 className="font-display text-2xl font-bold text-white">Beklenmeyen Bir Hata Oluştu</h1>
        <p className="text-sm text-slate-300">
          Geçici bir arayüz hatası meydana geldi. Sayfayı yenileyip oyuna devam edebilirsin.
        </p>
        <div className="mt-2 flex flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            onClick={reset}
            className="party-btn-3d inline-flex h-12 items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-amber-300 via-orange-400 to-pink-500 px-5 text-sm font-extrabold text-slate-950"
          >
            <RotateCcw className="h-4 w-4" />
            Tekrar Dene
          </button>
          <Link
            href="/"
            className="inline-flex h-12 items-center justify-center gap-2 rounded-2xl border border-white/15 bg-white/5 px-5 text-sm font-bold text-white hover:bg-white/10"
          >
            <Home className="h-4 w-4" />
            Ana Sayfa
          </Link>
        </div>
      </div>
    </div>
  );
}
