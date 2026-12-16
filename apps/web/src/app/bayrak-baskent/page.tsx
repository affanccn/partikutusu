import type { Metadata } from 'next';
import { FlagCapitalCatalogClient } from '../../components/flagCapital/FlagCapitalCatalogClient';

export const metadata: Metadata = {
  title: 'Bayrak ve Başkent — Tek Kişilik Bilgi Oyunu | Parti Kutusu',
  description:
    '154 ülkenin bayraklarını ve başkentlerini Seri, 3 Can veya 60 Saniye modunda tahmin et. Ücretsiz, indirmeden tarayıcıda oyna!',
};

export default function FlagCapitalHomePage() {
  return <FlagCapitalCatalogClient />;
}
