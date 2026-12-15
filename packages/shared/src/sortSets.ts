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
    criteria: 'Eskiden yeniye: Türkiye Tarihi',
    items: [
      { id: 'ss02-1', label: 'TBMM Açılışı', sortValue: 1920, displayValue: '1920' },
      { id: 'ss02-2', label: 'Cumhuriyetin İlanı', sortValue: 1923, displayValue: '1923' },
      { id: 'ss02-3', label: 'Harf İnkılabı', sortValue: 1928, displayValue: '1928' },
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
      { id: 'ss03-3', label: 'TRT İlk TV Yayını', sortValue: 1968, displayValue: '1968' },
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
    criteria: "Güneş'e yakından uzağa: Gezegenler",
    items: [
      { id: 'ss05-1', label: 'Merkür', sortValue: 1, displayValue: '1. sıra' },
      { id: 'ss05-2', label: 'Venüs', sortValue: 2, displayValue: '2. sıra' },
      { id: 'ss05-3', label: 'Dünya', sortValue: 3, displayValue: '3. sıra' },
      { id: 'ss05-4', label: 'Mars', sortValue: 4, displayValue: '4. sıra' },
      { id: 'ss05-5', label: 'Jüpiter', sortValue: 5, displayValue: '5. sıra' },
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
    criteria: 'Kısadan uzuna: Zaman Dilimleri',
    items: [
      { id: 'ss07-1', label: '1 Saat', sortValue: 60, displayValue: '60 dk' },
      { id: 'ss07-2', label: '1 Gün', sortValue: 1440, displayValue: '1.440 dk' },
      { id: 'ss07-3', label: '1 Hafta', sortValue: 10080, displayValue: '10.080 dk' },
      { id: 'ss07-4', label: '30 Günlük Ay', sortValue: 43200, displayValue: '43.200 dk' },
      { id: 'ss07-5', label: '1 Yıl (365 gün)', sortValue: 525600, displayValue: '525.600 dk' },
    ],
  },
  {
    id: 'ss-08',
    criteria: 'Küçükten büyüğe: İl Plaka Kodları (1)',
    items: [
      { id: 'ss08-1', label: 'Adana', sortValue: 1, displayValue: '01' },
      { id: 'ss08-2', label: 'Ankara', sortValue: 6, displayValue: '06' },
      { id: 'ss08-3', label: 'Antalya', sortValue: 7, displayValue: '07' },
      { id: 'ss08-4', label: 'Bursa', sortValue: 16, displayValue: '16' },
      { id: 'ss08-5', label: 'İstanbul', sortValue: 34, displayValue: '34' },
    ],
  },
  {
    id: 'ss-09',
    criteria: 'Küçükten büyüğe: İl Plaka Kodları (2)',
    items: [
      { id: 'ss09-1', label: 'İzmir', sortValue: 35, displayValue: '35' },
      { id: 'ss09-2', label: 'Kayseri', sortValue: 38, displayValue: '38' },
      { id: 'ss09-3', label: 'Konya', sortValue: 42, displayValue: '42' },
      { id: 'ss09-4', label: 'Samsun', sortValue: 55, displayValue: '55' },
      { id: 'ss09-5', label: 'Trabzon', sortValue: 61, displayValue: '61' },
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
    criteria: 'Azdan çoka: Çokgen Kenar Sayısı',
    items: [
      { id: 'ss15-1', label: 'Üçgen', sortValue: 3, displayValue: '3 kenar' },
      { id: 'ss15-2', label: 'Kare', sortValue: 4, displayValue: '4 kenar' },
      { id: 'ss15-3', label: 'Beşgen', sortValue: 5, displayValue: '5 kenar' },
      { id: 'ss15-4', label: 'Altıgen', sortValue: 6, displayValue: '6 kenar' },
      { id: 'ss15-5', label: 'Sekizgen', sortValue: 8, displayValue: '8 kenar' },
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
    criteria: 'Küçükten büyüğe: Dijital Veri Birimleri',
    items: [
      { id: 'ss18-1', label: 'Byte', sortValue: 1, displayValue: '1 B' },
      { id: 'ss18-2', label: 'Kilobyte (KB)', sortValue: 2, displayValue: '10³ B' },
      { id: 'ss18-3', label: 'Megabyte (MB)', sortValue: 3, displayValue: '10⁶ B' },
      { id: 'ss18-4', label: 'Gigabyte (GB)', sortValue: 4, displayValue: '10⁹ B' },
      { id: 'ss18-5', label: 'Terabyte (TB)', sortValue: 5, displayValue: '10¹² B' },
    ],
  },
  {
    id: 'ss-19',
    criteria: 'Soğuktan sıcağa: Sıcaklık Değerleri',
    items: [
      { id: 'ss19-1', label: 'Mutlak Sıfır', sortValue: -273, displayValue: '-273 °C' },
      { id: 'ss19-2', label: 'Suyun Donması', sortValue: 0, displayValue: '0 °C' },
      { id: 'ss19-3', label: 'Oda Sıcaklığı', sortValue: 22, displayValue: '22 °C' },
      { id: 'ss19-4', label: 'İnsan Vücut Sıcaklığı', sortValue: 37, displayValue: '37 °C' },
      { id: 'ss19-5', label: 'Suyun Kaynaması', sortValue: 100, displayValue: '100 °C' },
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
];
