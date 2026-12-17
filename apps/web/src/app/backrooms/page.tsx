import type { Metadata } from 'next';
import Link from 'next/link';
import BackroomsGame from './BackroomsGame';

export const metadata: Metadata = {
  title: 'Son Kat | Parti Kutusu',
  description: 'Prosedürel Backrooms labirentinde anahtarları bul ve çıkışa ulaş.',
};

export default function BackroomsPage() {
  return (
    <main className="min-h-screen bg-[#090b09] text-white">
      <div className="absolute left-5 top-5 z-20">
        <Link href="/" className="rounded-full border border-white/15 bg-black/50 px-4 py-2 text-sm font-bold text-white/80 backdrop-blur hover:text-white">← Parti Kutusu</Link>
      </div>
      <BackroomsGame />
    </main>
  );
}
