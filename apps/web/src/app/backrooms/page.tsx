import type { Metadata } from 'next';
import BackroomsLobby from './BackroomsLobby';

export const metadata: Metadata = {
  title: 'Son Kat | Parti Kutusu',
  description: 'Prosedürel Backrooms labirentinde anahtarları bul ve çıkışa ulaş.',
};

export default function BackroomsPage() {
  return (
    <main className="min-h-screen bg-[#090b09] text-white">
      <BackroomsLobby />
    </main>
  );
}
