import type { Metadata } from 'next';
import BackroomsLobby from './BackroomsLobby';

export const metadata: Metadata = {
  title: 'Son Kat | Parti Kutusu',
  description:
    'Geniş, tohumla değişen Backrooms katını keşfet; sinyal parçalarını bul ve çıkışa ulaş.',
};

export default function BackroomsPage() {
  return (
    <main className="min-h-[100dvh] bg-[#090b09] text-white">
      <BackroomsLobby />
    </main>
  );
}
