import type { HigherLowerItem } from './types';
import { ITEMS as ulkeNufusu } from './categories/ulke-nufusu';
import { ITEMS as ulkeYuzolcumu } from './categories/ulke-yuzolcumu';
import { ITEMS as dunyaSehirNufusu } from './categories/dunya-sehir-nufusu';
import { ITEMS as turkiyeIlNufusu } from './categories/turkiye-il-nufusu';
import { ITEMS as dagYukseklikleri } from './categories/dag-yukseklikleri';
import { ITEMS as nehirUzunluklari } from './categories/nehir-uzunluklari';
import { ITEMS as golYuzolcumu } from './categories/gol-yuzolcumu';
import { ITEMS as adaYuzolcumu } from './categories/ada-yuzolcumu';
import { ITEMS as nufusYogunlugu } from './categories/nufus-yogunlugu';
import { ITEMS as kisiBasiGelir } from './categories/kisi-basi-gelir';
import { ITEMS as gokdelenYuksekligi } from './categories/gokdelen-yuksekligi';
import { ITEMS as kopruUzunlugu } from './categories/kopru-uzunlugu';
import { ITEMS as binaKatSayisi } from './categories/bina-kat-sayisi';
import { ITEMS as stadyumKapasitesi } from './categories/stadyum-kapasitesi';
import { ITEMS as hayvanAgirligi } from './categories/hayvan-agirligi';
import { ITEMS as hayvanHizi } from './categories/hayvan-hizi';
import { ITEMS as hayvanYasamSuresi } from './categories/hayvan-yasam-suresi';
import { ITEMS as kanatAcikligi } from './categories/kanat-acikligi';
import { ITEMS as gebelikSuresi } from './categories/gebelik-suresi';
import { ITEMS as gezegenUyduCapi } from './categories/gezegen-uydu-capi';
import { ITEMS as elementAtomNumarasi } from './categories/element-atom-numarasi';
import { ITEMS as elementErimeNoktasi } from './categories/element-erime-noktasi';
import { ITEMS as yildizUzakligi } from './categories/yildiz-uzakligi';
import { ITEMS as filmYili } from './categories/film-yili';
import { ITEMS as filmSuresi } from './categories/film-suresi';
import { ITEMS as giseHasilati } from './categories/gise-hasilati';
import { ITEMS as imdbPuani } from './categories/imdb-puani';
import { ITEMS as diziBolumSayisi } from './categories/dizi-bolum-sayisi';
import { ITEMS as turkDiziFilmYili } from './categories/turk-dizi-film-yili';
import { ITEMS as albumCikisYili } from './categories/album-cikis-yili';
import { ITEMS as sarkiSuresi } from './categories/sarki-suresi';
import { ITEMS as albumParcaSayisi } from './categories/album-parca-sayisi';
import { ITEMS as olimpiyatMadalyasi } from './categories/olimpiyat-madalyasi';
import { ITEMS as futbolcuDogumYili } from './categories/futbolcu-dogum-yili';
import { ITEMS as basketbolcuBoyu } from './categories/basketbolcu-boyu';
import { ITEMS as ligSampiyonluklari } from './categories/lig-sampiyonluklari';
import { ITEMS as tarihiOlayYili } from './categories/tarihi-olay-yili';
import { ITEMS as unluDogumYili } from './categories/unlu-dogum-yili';
import { ITEMS as kitapYayinYili } from './categories/kitap-yayin-yili';
import { ITEMS as videoOyunuYili } from './categories/video-oyunu-yili';
import { ITEMS as yiyecekKalorisi } from './categories/yiyecek-kalorisi';
import { ITEMS as yiyecekSekerOrani } from './categories/yiyecek-seker-orani';
import { ITEMS as telefonCikisYili } from './categories/telefon-cikis-yili';
import { ITEMS as internetKullanicisi } from './categories/internet-kullanicisi';

/**
 * Yalnızca sunucu (`apps/server`) ve veri doğrulama betiği (`scripts/checkHigherLowerData.ts`)
 * tarafından senkron erişim için kullanılır. Web istemcisinden ASLA import edilmez.
 */
export const HIGHER_LOWER_ALL_ITEMS: Readonly<Record<string, readonly HigherLowerItem[]>> = {
  'ulke-nufusu': ulkeNufusu,
  'ulke-yuzolcumu': ulkeYuzolcumu,
  'dunya-sehir-nufusu': dunyaSehirNufusu,
  'turkiye-il-nufusu': turkiyeIlNufusu,
  'dag-yukseklikleri': dagYukseklikleri,
  'nehir-uzunluklari': nehirUzunluklari,
  'gol-yuzolcumu': golYuzolcumu,
  'ada-yuzolcumu': adaYuzolcumu,
  'nufus-yogunlugu': nufusYogunlugu,
  'kisi-basi-gelir': kisiBasiGelir,
  'gokdelen-yuksekligi': gokdelenYuksekligi,
  'kopru-uzunlugu': kopruUzunlugu,
  'bina-kat-sayisi': binaKatSayisi,
  'stadyum-kapasitesi': stadyumKapasitesi,
  'hayvan-agirligi': hayvanAgirligi,
  'hayvan-hizi': hayvanHizi,
  'hayvan-yasam-suresi': hayvanYasamSuresi,
  'kanat-acikligi': kanatAcikligi,
  'gebelik-suresi': gebelikSuresi,
  'gezegen-uydu-capi': gezegenUyduCapi,
  'element-atom-numarasi': elementAtomNumarasi,
  'element-erime-noktasi': elementErimeNoktasi,
  'yildiz-uzakligi': yildizUzakligi,
  'film-yili': filmYili,
  'film-suresi': filmSuresi,
  'gise-hasilati': giseHasilati,
  'imdb-puani': imdbPuani,
  'dizi-bolum-sayisi': diziBolumSayisi,
  'turk-dizi-film-yili': turkDiziFilmYili,
  'album-cikis-yili': albumCikisYili,
  'sarki-suresi': sarkiSuresi,
  'album-parca-sayisi': albumParcaSayisi,
  'olimpiyat-madalyasi': olimpiyatMadalyasi,
  'futbolcu-dogum-yili': futbolcuDogumYili,
  'basketbolcu-boyu': basketbolcuBoyu,
  'lig-sampiyonluklari': ligSampiyonluklari,
  'tarihi-olay-yili': tarihiOlayYili,
  'unlu-dogum-yili': unluDogumYili,
  'kitap-yayin-yili': kitapYayinYili,
  'video-oyunu-yili': videoOyunuYili,
  'yiyecek-kalorisi': yiyecekKalorisi,
  'yiyecek-seker-orani': yiyecekSekerOrani,
  'telefon-cikis-yili': telefonCikisYili,
  'internet-kullanicisi': internetKullanicisi,
};
