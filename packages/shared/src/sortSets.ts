export interface SortItem {
  readonly id: string;
  readonly label: string;
  readonly sortValue: number;
  readonly displayValue: string;
}

export interface SortSet {
  readonly id: string;
  readonly criteria: string;
  readonly items: readonly [SortItem, SortItem, SortItem, SortItem, SortItem];
}

export const SORT_SETS: readonly SortSet[] = [
  {
    id: 'ss-01',
    criteria: 'Eskiden yeniye: Dünya Tarihi',
    items: [
      { id: 'ss01-1', label: 'Gutenberg Matbaası', sortValue: 1440, displayValue: '1440' },
      { id: 'ss01-2', label: "İstanbul'un Fethi", sortValue: 1453, displayValue: '1453' },
      { id: 'ss01-3', label: 'Fransız İhtilali', sortValue: 1789, displayValue: '1789' },
      { id: 'ss01-4', label: "Titanic'in Batışı", sortValue: 1912, displayValue: '1912' },
      { id: 'ss01-5', label: "Ay'a İlk İniş", sortValue: 1969, displayValue: '1969' },
    ],
  },
  {
    id: 'ss-02',
    criteria: 'Eskiden yeniye: Türkiye Cumhuriyeti & Yakın Tarih',
    items: [
      { id: 'ss02-1', label: 'Harf İnkılabı', sortValue: 1928, displayValue: '1928' },
      { id: 'ss02-2', label: 'Anıtkabir Açılışı', sortValue: 1953, displayValue: '1953' },
      { id: 'ss02-3', label: 'TRT İlk TV Yayını', sortValue: 1968, displayValue: '1968' },
      { id: 'ss02-4', label: 'Boğaziçi Köprüsü Açılışı', sortValue: 1973, displayValue: '1973' },
      { id: 'ss02-5', label: 'Marmaray Açılışı', sortValue: 2013, displayValue: '2013' },
    ],
  },
  {
    id: 'ss-03',
    criteria: 'Eskiden yeniye: Teknoloji ve İcatlar',
    items: [
      { id: 'ss03-1', label: 'Telefonun Patenti', sortValue: 1876, displayValue: '1876' },
      { id: 'ss03-2', label: 'İlk Motorlu Uçuş', sortValue: 1903, displayValue: '1903' },
      {
        id: 'ss03-3',
        label: 'İlk Mikroişlemci (Intel 4004)',
        sortValue: 1971,
        displayValue: '1971',
      },
      { id: 'ss03-4', label: 'World Wide Web (WWW)', sortValue: 1991, displayValue: '1991' },
      { id: 'ss03-5', label: 'İlk iPhone Çıkışı', sortValue: 2007, displayValue: '2007' },
    ],
  },
  {
    id: 'ss-04',
    criteria: 'Eskiden yeniye: İnternet Platformları',
    items: [
      { id: 'ss04-1', label: 'Google', sortValue: 1998, displayValue: '1998' },
      { id: 'ss04-2', label: 'Wikipedia', sortValue: 2001, displayValue: '2001' },
      { id: 'ss04-3', label: 'Facebook', sortValue: 2004, displayValue: '2004' },
      { id: 'ss04-4', label: 'YouTube', sortValue: 2005, displayValue: '2005' },
      { id: 'ss04-5', label: 'Instagram', sortValue: 2010, displayValue: '2010' },
    ],
  },
  {
    id: 'ss-05',
    criteria: 'Eskiden yeniye: Efsane Video Oyunları',
    items: [
      { id: 'ss05-1', label: 'Pac-Man', sortValue: 1980, displayValue: '1980' },
      { id: 'ss05-2', label: 'Tetris', sortValue: 1984, displayValue: '1984' },
      { id: 'ss05-3', label: 'Super Mario Bros.', sortValue: 1985, displayValue: '1985' },
      { id: 'ss05-4', label: 'Doom', sortValue: 1993, displayValue: '1993' },
      { id: 'ss05-5', label: 'Minecraft', sortValue: 2009, displayValue: '2009' },
    ],
  },
  {
    id: 'ss-06',
    criteria: 'Küçükten büyüğe: Gezegen Çapları',
    items: [
      { id: 'ss06-1', label: 'Merkür', sortValue: 4879, displayValue: '4.879 km' },
      { id: 'ss06-2', label: 'Mars', sortValue: 6779, displayValue: '6.779 km' },
      { id: 'ss06-3', label: 'Dünya', sortValue: 12742, displayValue: '12.742 km' },
      { id: 'ss06-4', label: 'Neptün', sortValue: 49244, displayValue: '49.244 km' },
      { id: 'ss06-5', label: 'Jüpiter', sortValue: 139820, displayValue: '139.820 km' },
    ],
  },
  {
    id: 'ss-07',
    criteria: "Küçükten büyüğe: Türkiye'nin Büyük Gölleri",
    items: [
      { id: 'ss07-1', label: 'Sapanca Gölü', sortValue: 45, displayValue: '45 km²' },
      { id: 'ss07-2', label: 'Eğirdir Gölü', sortValue: 482, displayValue: '482 km²' },
      { id: 'ss07-3', label: 'Beyşehir Gölü', sortValue: 656, displayValue: '656 km²' },
      { id: 'ss07-4', label: 'Tuz Gölü', sortValue: 1665, displayValue: '1.665 km²' },
      { id: 'ss07-5', label: 'Van Gölü', sortValue: 3755, displayValue: '3.755 km²' },
    ],
  },
  {
    id: 'ss-08',
    criteria: 'Küçükten büyüğe: İl Plaka Kodları (Karışık 1)',
    items: [
      { id: 'ss08-1', label: 'Edirne', sortValue: 22, displayValue: '22' },
      { id: 'ss08-2', label: 'Hatay', sortValue: 31, displayValue: '31' },
      { id: 'ss08-3', label: 'Kocaeli', sortValue: 41, displayValue: '41' },
      { id: 'ss08-4', label: 'Muğla', sortValue: 48, displayValue: '48' },
      { id: 'ss08-5', label: 'Zonguldak', sortValue: 67, displayValue: '67' },
    ],
  },
  {
    id: 'ss-09',
    criteria: 'Küçükten büyüğe: İl Plaka Kodları (Karışık 2)',
    items: [
      { id: 'ss09-1', label: 'Kars', sortValue: 36, displayValue: '36' },
      { id: 'ss09-2', label: 'Mardin', sortValue: 47, displayValue: '47' },
      { id: 'ss09-3', label: 'Sivas', sortValue: 58, displayValue: '58' },
      { id: 'ss09-4', label: 'Şanlıurfa', sortValue: 63, displayValue: '63' },
      { id: 'ss09-5', label: 'Yalova', sortValue: 77, displayValue: '77' },
    ],
  },
  {
    id: 'ss-10',
    criteria: 'Alçaktan yükseğe: Ünlü Dağlar',
    items: [
      { id: 'ss10-1', label: 'Uludağ', sortValue: 2543, displayValue: '2.543 m' },
      { id: 'ss10-2', label: 'Erciyes Dağı', sortValue: 3917, displayValue: '3.917 m' },
      { id: 'ss10-3', label: 'Ağrı Dağı', sortValue: 5137, displayValue: '5.137 m' },
      { id: 'ss10-4', label: 'Kilimanjaro', sortValue: 5895, displayValue: '5.895 m' },
      { id: 'ss10-5', label: 'Everest', sortValue: 8849, displayValue: '8.849 m' },
    ],
  },
  {
    id: 'ss-11',
    criteria: 'Kısadan uzuna: Ünlü Yapılar',
    items: [
      {
        id: 'ss11-1',
        label: 'Özgürlük Heykeli (kaide dahil)',
        sortValue: 93,
        displayValue: '93 m',
      },
      { id: 'ss11-2', label: 'Keops (Giza) Piramidi', sortValue: 139, displayValue: '139 m' },
      { id: 'ss11-3', label: 'Eyfel Kulesi', sortValue: 330, displayValue: '330 m' },
      { id: 'ss11-4', label: 'Empire State Binası', sortValue: 443, displayValue: '443 m' },
      { id: 'ss11-5', label: 'Burj Khalifa', sortValue: 828, displayValue: '828 m' },
    ],
  },
  {
    id: 'ss-12',
    criteria: 'Azdan çoka: Sahadaki Oyuncu Sayısı (bir takım)',
    items: [
      { id: 'ss12-1', label: 'Basketbol', sortValue: 5, displayValue: '5 kişi' },
      { id: 'ss12-2', label: 'Voleybol', sortValue: 6, displayValue: '6 kişi' },
      { id: 'ss12-3', label: 'Hentbol', sortValue: 7, displayValue: '7 kişi' },
      { id: 'ss12-4', label: 'Futbol', sortValue: 11, displayValue: '11 kişi' },
      {
        id: 'ss12-5',
        label: 'Ragbi Birliği (Rugby Union)',
        sortValue: 15,
        displayValue: '15 kişi',
      },
    ],
  },
  {
    id: 'ss-13',
    criteria: 'Küçükten büyüğe: Kıta Yüzölçümleri',
    items: [
      { id: 'ss13-1', label: 'Okyanusya', sortValue: 85, displayValue: '~8,5M km²' },
      { id: 'ss13-2', label: 'Avrupa', sortValue: 102, displayValue: '~10,2M km²' },
      { id: 'ss13-3', label: 'Kuzey Amerika', sortValue: 247, displayValue: '~24,7M km²' },
      { id: 'ss13-4', label: 'Afrika', sortValue: 303, displayValue: '~30,3M km²' },
      { id: 'ss13-5', label: 'Asya', sortValue: 446, displayValue: '~44,6M km²' },
    ],
  },
  {
    id: 'ss-14',
    criteria: 'Hafiften ağıra: Yetişkin Hayvan Ağırlıkları',
    items: [
      { id: 'ss14-1', label: 'Ev Kedisi', sortValue: 4, displayValue: '~4 kg' },
      { id: 'ss14-2', label: 'Golden Retriever Köpek', sortValue: 30, displayValue: '~30 kg' },
      { id: 'ss14-3', label: 'Bengal Kaplanı', sortValue: 200, displayValue: '~200 kg' },
      { id: 'ss14-4', label: 'Afrika Fili', sortValue: 5000, displayValue: '~5.000 kg' },
      { id: 'ss14-5', label: 'Mavi Balina', sortValue: 130000, displayValue: '~130.000 kg' },
    ],
  },
  {
    id: 'ss-15',
    criteria: 'Eskiden yeniye: Türk Edebiyatı Klasikleri (İlk Baskı)',
    items: [
      { id: 'ss15-1', label: 'Aşk-ı Memnu', sortValue: 1900, displayValue: '1900' },
      { id: 'ss15-2', label: 'Çalıkuşu', sortValue: 1922, displayValue: '1922' },
      { id: 'ss15-3', label: 'Kürk Mantolu Madonna', sortValue: 1943, displayValue: '1943' },
      { id: 'ss15-4', label: 'Saatleri Ayarlama Enstitüsü', sortValue: 1961, displayValue: '1961' },
      { id: 'ss15-5', label: 'Tutunamayanlar', sortValue: 1972, displayValue: '1972' },
    ],
  },
  {
    id: 'ss-16',
    criteria: 'Küçükten büyüğe: Atom Numaraları',
    items: [
      { id: 'ss16-1', label: 'Hidrojen (H)', sortValue: 1, displayValue: '1' },
      { id: 'ss16-2', label: 'Karbon (C)', sortValue: 6, displayValue: '6' },
      { id: 'ss16-3', label: 'Oksijen (O)', sortValue: 8, displayValue: '8' },
      { id: 'ss16-4', label: 'Demir (Fe)', sortValue: 26, displayValue: '26' },
      { id: 'ss16-5', label: 'Altın (Au)', sortValue: 79, displayValue: '79' },
    ],
  },
  {
    id: 'ss-17',
    criteria: 'Yavaştan hızlıya: Tipik Hızlar',
    items: [
      { id: 'ss17-1', label: 'İnsan Yürüyüşü', sortValue: 5, displayValue: '~5 km/s' },
      { id: 'ss17-2', label: 'Bisiklet Sürüşü', sortValue: 30, displayValue: '~30 km/s' },
      { id: 'ss17-3', label: 'Çita (koşarken)', sortValue: 110, displayValue: '~110 km/s' },
      { id: 'ss17-4', label: 'Yüksek Hızlı Tren', sortValue: 250, displayValue: '~250 km/s' },
      { id: 'ss17-5', label: 'Yolcu Uçağı (seyir)', sortValue: 900, displayValue: '~900 km/s' },
    ],
  },
  {
    id: 'ss-18',
    criteria: 'Düşükten yükseğe: Metallerin Erime Noktaları',
    items: [
      { id: 'ss18-1', label: 'Cıva', sortValue: -39, displayValue: '-39 °C' },
      { id: 'ss18-2', label: 'Kurşun', sortValue: 327, displayValue: '327 °C' },
      { id: 'ss18-3', label: 'Alüminyum', sortValue: 660, displayValue: '660 °C' },
      { id: 'ss18-4', label: 'Altın', sortValue: 1064, displayValue: '1.064 °C' },
      { id: 'ss18-5', label: 'Demir', sortValue: 1538, displayValue: '1.538 °C' },
    ],
  },
  {
    id: 'ss-19',
    criteria: 'Eskiden yeniye: Ünlü Markaların Kuruluş Yılları',
    items: [
      { id: 'ss19-1', label: 'Nintendo', sortValue: 1889, displayValue: '1889' },
      { id: 'ss19-2', label: 'Ford', sortValue: 1903, displayValue: '1903' },
      { id: 'ss19-3', label: 'LEGO', sortValue: 1932, displayValue: '1932' },
      { id: 'ss19-4', label: 'IKEA', sortValue: 1943, displayValue: '1943' },
      { id: 'ss19-5', label: 'Sony', sortValue: 1946, displayValue: '1946' },
    ],
  },
  {
    id: 'ss-20',
    criteria: 'Azdan çoka: Oyun Parçaları',
    items: [
      { id: 'ss20-1', label: 'Standart Zar Yüzeyi', sortValue: 6, displayValue: '6 yüz' },
      { id: 'ss20-2', label: 'Amerikan Bilardo Topları', sortValue: 16, displayValue: '16 top' },
      { id: 'ss20-3', label: 'Tavla Pulları Toplamı', sortValue: 30, displayValue: '30 pul' },
      {
        id: 'ss20-4',
        label: 'İskambil Destesi (jokersiz)',
        sortValue: 52,
        displayValue: '52 kart',
      },
      { id: 'ss20-5', label: 'Satranç Tahtası Kareleri', sortValue: 64, displayValue: '64 kare' },
    ],
  },
  {
    id: 'ss-21',
    criteria: 'Eskiden yeniye: Ünlü Köprülerin Açılışı',
    items: [
      { id: 'ss21-1', label: 'Brooklyn Köprüsü', sortValue: 1883, displayValue: '1883' },
      { id: 'ss21-2', label: 'Golden Gate Köprüsü', sortValue: 1937, displayValue: '1937' },
      { id: 'ss21-3', label: 'Boğaziçi Köprüsü', sortValue: 1973, displayValue: '1973' },
      { id: 'ss21-4', label: 'Akashi Kaikyo Köprüsü', sortValue: 1998, displayValue: '1998' },
      { id: 'ss21-5', label: '1915 Çanakkale Köprüsü', sortValue: 2022, displayValue: '2022' },
    ],
  },
  {
    id: 'ss-22',
    criteria: 'Eskiden yeniye: Osmanlı Padişahları (Tahta Çıkış)',
    items: [
      { id: 'ss22-1', label: 'Kanuni Sultan Süleyman', sortValue: 1520, displayValue: '1520' },
      { id: 'ss22-2', label: 'IV. Murat', sortValue: 1623, displayValue: '1623' },
      { id: 'ss22-3', label: 'III. Ahmet', sortValue: 1703, displayValue: '1703' },
      { id: 'ss22-4', label: 'II. Mahmut', sortValue: 1808, displayValue: '1808' },
      { id: 'ss22-5', label: 'II. Abdülhamid', sortValue: 1876, displayValue: '1876' },
    ],
  },
  {
    id: 'ss-23',
    criteria: 'Kısadan uzuna: Nehir Uzunlukları',
    items: [
      { id: 'ss23-1', label: 'Küçük Menderes', sortValue: 129, displayValue: '129 km' },
      { id: 'ss23-2', label: 'Büyük Menderes', sortValue: 548, displayValue: '548 km' },
      { id: 'ss23-3', label: 'Sakarya Nehri', sortValue: 824, displayValue: '824 km' },
      { id: 'ss23-4', label: 'Kızılırmak', sortValue: 1355, displayValue: '1.355 km' },
      { id: 'ss23-5', label: 'Nil Nehri', sortValue: 6650, displayValue: '6.650 km' },
    ],
  },
  {
    id: 'ss-24',
    criteria: 'Eskiden yeniye: Dünya Edebiyatı Klasikleri',
    items: [
      { id: 'ss24-1', label: 'Don Kişot (1. Bölüm)', sortValue: 1605, displayValue: '1605' },
      { id: 'ss24-2', label: 'Sefiller', sortValue: 1862, displayValue: '1862' },
      { id: 'ss24-3', label: 'Suç ve Ceza', sortValue: 1866, displayValue: '1866' },
      { id: 'ss24-4', label: 'Küçük Prens', sortValue: 1943, displayValue: '1943' },
      {
        id: 'ss24-5',
        label: '1984 (Bin Dokuz Yüz Seksen Dört)',
        sortValue: 1949,
        displayValue: '1949',
      },
    ],
  },
  {
    id: 'ss-25',
    criteria: 'Eskiden yeniye: Türk Sineması Klasikleri',
    items: [
      { id: 'ss25-1', label: 'Susuz Yaz', sortValue: 1963, displayValue: '1963' },
      { id: 'ss25-2', label: 'Hababam Sınıfı', sortValue: 1975, displayValue: '1975' },
      { id: 'ss25-3', label: 'Selvi Boylum Al Yazmalım', sortValue: 1977, displayValue: '1977' },
      { id: 'ss25-4', label: 'Eşkıya', sortValue: 1996, displayValue: '1996' },
      { id: 'ss25-5', label: 'G.O.R.A.', sortValue: 2004, displayValue: '2004' },
    ],
  },
  {
    id: 'ss-26',
    criteria: 'Eskiden yeniye: Uzay Keşifleri',
    items: [
      { id: 'ss26-1', label: 'Sputnik 1 (İlk Yapay Uydu)', sortValue: 1957, displayValue: '1957' },
      {
        id: 'ss26-2',
        label: 'Yuri Gagarin (Uzaya İlk İnsan)',
        sortValue: 1961,
        displayValue: '1961',
      },
      { id: 'ss26-3', label: 'Apollo 11 (Ay İnişi)', sortValue: 1969, displayValue: '1969' },
      {
        id: 'ss26-4',
        label: 'Hubble Uzay Teleskobu Fırlatılışı',
        sortValue: 1990,
        displayValue: '1990',
      },
      {
        id: 'ss26-5',
        label: 'James Webb Uzay Teleskobu Fırlatılışı',
        sortValue: 2021,
        displayValue: '2021',
      },
    ],
  },
  {
    id: 'ss-27',
    criteria: 'Eskiden yeniye: İtalya / Dünya Stadyum ve Yapıları',
    items: [
      { id: 'ss27-1', label: 'Kolezyum (Roma)', sortValue: 80, displayValue: 'MS 80' },
      { id: 'ss27-2', label: 'Ayasofya (Mevcut Yapı)', sortValue: 537, displayValue: '537' },
      { id: 'ss27-3', label: 'Topkapı Sarayı İnşası', sortValue: 1478, displayValue: '1478' },
      { id: 'ss27-4', label: 'Tac Mahal', sortValue: 1648, displayValue: '1648' },
      { id: 'ss27-5', label: 'Sidney Opera Evi', sortValue: 1973, displayValue: '1973' },
    ],
  },
  {
    id: 'ss-28',
    criteria: 'Azdan çoka: Futbol Dünya Kupası Şampiyonluk Sayısı',
    items: [
      { id: 'ss28-1', label: 'İngiltere', sortValue: 1, displayValue: '1 kupa' },
      { id: 'ss28-2', label: 'Fransa', sortValue: 2, displayValue: '2 kupa' },
      { id: 'ss28-3', label: 'Arjantin', sortValue: 3, displayValue: '3 kupa' },
      { id: 'ss28-4', label: 'İtalya', sortValue: 4, displayValue: '4 kupa' },
      { id: 'ss28-5', label: 'Brezilya', sortValue: 5, displayValue: '5 kupa' },
    ],
  },
  {
    id: 'ss-29',
    criteria: 'Azdan çoka: Hayvanların Kalp / Göz / Bacak Sayıları',
    items: [
      { id: 'ss29-1', label: 'Ahtapottaki kalp sayısı', sortValue: 3, displayValue: '3 kalp' },
      { id: 'ss29-2', label: 'Bal arısındaki göz sayısı', sortValue: 5, displayValue: '5 göz' },
      { id: 'ss29-3', label: 'Karıncadaki bacak sayısı', sortValue: 6, displayValue: '6 bacak' },
      { id: 'ss29-4', label: 'Örümcekteki bacak sayısı', sortValue: 8, displayValue: '8 bacak' },
      {
        id: 'ss29-5',
        label: 'Solucandaki kalp halkası sayısı',
        sortValue: 10,
        displayValue: '10 kalp',
      },
    ],
  },
  {
    id: 'ss-30',
    criteria: 'Küçükten büyüğe: Ünlü Müzik ve Spor Ölçüleri',
    items: [
      { id: 'ss30-1', label: 'Standart Klasik Gitar Teli', sortValue: 6, displayValue: '6 tel' },
      {
        id: 'ss30-2',
        label: 'Piyano Oktavındaki Nota (kromatik)',
        sortValue: 12,
        displayValue: '12 nota',
      },
      {
        id: 'ss30-3',
        label: 'Dart Tahtasındaki Sayı Dilimi',
        sortValue: 20,
        displayValue: '20 dilim',
      },
      {
        id: 'ss30-4',
        label: 'Futbol Topu Klasik Panel Sayısı',
        sortValue: 32,
        displayValue: '32 panel',
      },
      {
        id: 'ss30-5',
        label: 'Keman ve Viyolonselde Toplam Yayın Boyu (yaklaşık cm)',
        sortValue: 74,
        displayValue: '~74 cm',
      },
    ],
  },
];
