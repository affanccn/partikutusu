import type { Metadata } from 'next';
import SkyDropLobby from './SkyDropLobby';

export const metadata: Metadata = {
  title: 'Gökyüzü Parkuru | Parti Kutusu',
  description:
    'Kat kat dizili düşen altıgen karolarda zıpla, atıl ve rakiplerinden daha uzun süre hayatta kal!',
};

export default function SkyDropPage() {
  return (
    <main className="min-h-[100dvh] bg-[#070b1e] text-white">
      <SkyDropLobby />
    </main>
  );
}
