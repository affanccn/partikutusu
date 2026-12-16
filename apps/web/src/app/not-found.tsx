import Link from 'next/link';
import { Gamepad2, Home } from 'lucide-react';

export default function NotFoundPage() {
  return (
    <div className="mx-auto flex w-full max-w-lg flex-1 flex-col items-center justify-center py-12">
      <div className="party-card flex w-full flex-col items-center gap-4 p-8 text-center">
        <span className="inline-flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-amber-300 via-orange-400 to-pink-500 text-slate-950 shadow-lg">
          <Gamepad2 className="h-7 w-7" />
        </span>
        <span className="rounded-full border border-amber-400/35 bg-amber-400/10 px-3 py-1 text-xs font-extrabold uppercase tracking-wider text-amber-300">
          404 • Sayfa Bulunamadı
        </span>
        <h1 className="font-display text-2xl font-bold text-white sm:text-3xl">
          Aradığın Oda veya Sayfa Yok
        </h1>
        <p className="text-sm leading-relaxed text-slate-300">
          Bağlantı hatalı olabilir ya da oda süresi dolduğu için kapatılmış olabilir.
        </p>
        <Link
          href="/"
          className="party-btn-3d party-glow-orange mt-2 inline-flex h-12 items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-amber-300 via-orange-400 to-pink-500 px-6 text-sm font-extrabold text-slate-950 transition hover:brightness-110"
        >
          <Home className="h-4 w-4" />
          Ana Ekrana Dön
        </Link>
      </div>
    </div>
  );
}
