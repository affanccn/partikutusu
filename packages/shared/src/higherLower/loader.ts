import type { HigherLowerCategoryData, HigherLowerItem } from './types';
import { getHigherLowerCategoryMeta } from './metadata';

type CategoryModule = { readonly ITEMS: readonly HigherLowerItem[] };

const CATEGORY_IMPORTERS: Readonly<Record<string, () => Promise<CategoryModule>>> = {
  'ulke-nufusu': () => import('./categories/ulke-nufusu'),
  'ulke-yuzolcumu': () => import('./categories/ulke-yuzolcumu'),
  'dunya-sehir-nufusu': () => import('./categories/dunya-sehir-nufusu'),
  'turkiye-il-nufusu': () => import('./categories/turkiye-il-nufusu'),
  'dag-yukseklikleri': () => import('./categories/dag-yukseklikleri'),
  'nehir-uzunluklari': () => import('./categories/nehir-uzunluklari'),
  'gol-yuzolcumu': () => import('./categories/gol-yuzolcumu'),
  'ada-yuzolcumu': () => import('./categories/ada-yuzolcumu'),
  'nufus-yogunlugu': () => import('./categories/nufus-yogunlugu'),
  'kisi-basi-gelir': () => import('./categories/kisi-basi-gelir'),
  'gokdelen-yuksekligi': () => import('./categories/gokdelen-yuksekligi'),
  'kopru-uzunlugu': () => import('./categories/kopru-uzunlugu'),
  'bina-kat-sayisi': () => import('./categories/bina-kat-sayisi'),
  'stadyum-kapasitesi': () => import('./categories/stadyum-kapasitesi'),
  'hayvan-agirligi': () => import('./categories/hayvan-agirligi'),
  'hayvan-hizi': () => import('./categories/hayvan-hizi'),
  'hayvan-yasam-suresi': () => import('./categories/hayvan-yasam-suresi'),
  'kanat-acikligi': () => import('./categories/kanat-acikligi'),
  'gebelik-suresi': () => import('./categories/gebelik-suresi'),
  'gezegen-uydu-capi': () => import('./categories/gezegen-uydu-capi'),
  'element-atom-numarasi': () => import('./categories/element-atom-numarasi'),
  'element-erime-noktasi': () => import('./categories/element-erime-noktasi'),
  'yildiz-uzakligi': () => import('./categories/yildiz-uzakligi'),
  'film-yili': () => import('./categories/film-yili'),
  'film-suresi': () => import('./categories/film-suresi'),
  'gise-hasilati': () => import('./categories/gise-hasilati'),
  'imdb-puani': () => import('./categories/imdb-puani'),
  'dizi-bolum-sayisi': () => import('./categories/dizi-bolum-sayisi'),
  'turk-dizi-film-yili': () => import('./categories/turk-dizi-film-yili'),
  'album-cikis-yili': () => import('./categories/album-cikis-yili'),
  'sarki-suresi': () => import('./categories/sarki-suresi'),
  'album-parca-sayisi': () => import('./categories/album-parca-sayisi'),
  'olimpiyat-madalyasi': () => import('./categories/olimpiyat-madalyasi'),
  'futbolcu-dogum-yili': () => import('./categories/futbolcu-dogum-yili'),
  'basketbolcu-boyu': () => import('./categories/basketbolcu-boyu'),
  'lig-sampiyonluklari': () => import('./categories/lig-sampiyonluklari'),
  'tarihi-olay-yili': () => import('./categories/tarihi-olay-yili'),
  'unlu-dogum-yili': () => import('./categories/unlu-dogum-yili'),
  'kitap-yayin-yili': () => import('./categories/kitap-yayin-yili'),
  'video-oyunu-yili': () => import('./categories/video-oyunu-yili'),
  'yiyecek-kalorisi': () => import('./categories/yiyecek-kalorisi'),
  'yiyecek-seker-orani': () => import('./categories/yiyecek-seker-orani'),
  'telefon-cikis-yili': () => import('./categories/telefon-cikis-yili'),
  'internet-kullanicisi': () => import('./categories/internet-kullanicisi'),
};

const loadedCache = new Map<string, HigherLowerCategoryData>();

/**
 * İstenen tek kategoriyi dinamik import ile yükler.
 * Ana bundle'a yalnızca istenen kategori dosyası chunk olarak çekilir.
 */
export async function loadHigherLowerCategory(
  categoryId: string,
): Promise<HigherLowerCategoryData | null> {
  const cached = loadedCache.get(categoryId);
  if (cached) {
    return cached;
  }
  const meta = getHigherLowerCategoryMeta(categoryId);
  const importer = CATEGORY_IMPORTERS[categoryId];
  if (!meta || !importer) {
    return null;
  }
  const mod = await importer();
  const data: HigherLowerCategoryData = { meta, items: mod.ITEMS };
  loadedCache.set(categoryId, data);
  return data;
}
