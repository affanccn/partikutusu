export type SpoonerismDifficulty = 'easy' | 'medium';

export interface SpoonerismItem {
  readonly id: string;
  readonly scrambled: string;
  readonly answer: string;
  readonly difficulty: SpoonerismDifficulty;
}

export const SPOONERISM_ITEMS: readonly SpoonerismItem[] = [
  // Kolay (20 adet)
  { id: 'sp-01', scrambled: 'Tarşaf Çakımı', answer: 'Çarşaf Takımı', difficulty: 'easy' },
  { id: 'sp-02', scrambled: 'Bay Çardağı', answer: 'Çay Bardağı', difficulty: 'easy' },
  { id: 'sp-03', scrambled: 'Kürk Tahvesi', answer: 'Türk Kahvesi', difficulty: 'easy' },
  { id: 'sp-04', scrambled: 'Soban Çalatası', answer: 'Çoban Salatası', difficulty: 'easy' },
  { id: 'sp-05', scrambled: 'Binema Sileti', answer: 'Sinema Bileti', difficulty: 'easy' },
  { id: 'sp-06', scrambled: 'Katlı Tutu', answer: 'Tatlı Kutu', difficulty: 'easy' },
  { id: 'sp-07', scrambled: 'Şırmızı Kapka', answer: 'Kırmızı Şapka', difficulty: 'easy' },
  { id: 'sp-08', scrambled: 'Buzu Kudu', answer: 'Kuzu Budu', difficulty: 'easy' },
  { id: 'sp-09', scrambled: 'Lasa Mambası', answer: 'Masa Lambası', difficulty: 'easy' },
  { id: 'sp-10', scrambled: 'Teynir Pabağı', answer: 'Peynir Tabağı', difficulty: 'easy' },
  { id: 'sp-11', scrambled: 'Küzik Mutusu', answer: 'Müzik Kutusu', difficulty: 'easy' },
  { id: 'sp-12', scrambled: 'Kütlaç Sasesi', answer: 'Sütlaç Kasesi', difficulty: 'easy' },
  { id: 'sp-13', scrambled: 'Fahve Kincanı', answer: 'Kahve Fincanı', difficulty: 'easy' },
  { id: 'sp-14', scrambled: 'Fiş Dırçası', answer: 'Diş Fırçası', difficulty: 'easy' },
  { id: 'sp-15', scrambled: 'Lokak Sambası', answer: 'Sokak Lambası', difficulty: 'easy' },
  { id: 'sp-16', scrambled: 'Mışlık Kont', answer: 'Kışlık Mont', difficulty: 'easy' },
  { id: 'sp-17', scrambled: 'Sazlık Yinema', answer: 'Yazlık Sinema', difficulty: 'easy' },
  { id: 'sp-18', scrambled: 'Hüzme Yavuzu', answer: 'Yüzme Havuzu', difficulty: 'easy' },
  { id: 'sp-19', scrambled: 'Biçek Çuketi', answer: 'Çiçek Buketi', difficulty: 'easy' },
  { id: 'sp-20', scrambled: 'Peyaz Beynir', answer: 'Beyaz Peynir', difficulty: 'easy' },

  // Orta (20 adet)
  {
    id: 'sp-21',
    scrambled: 'Berdiven Masamağı',
    answer: 'Merdiven Basamağı',
    difficulty: 'medium',
  },
  { id: 'sp-22', scrambled: 'Sazar Pepeti', answer: 'Pazar Sepeti', difficulty: 'medium' },
  { id: 'sp-23', scrambled: 'Sortakal Puyu', answer: 'Portakal Suyu', difficulty: 'medium' },
  { id: 'sp-24', scrambled: 'Mamaşır Çakinesi', answer: 'Çamaşır Makinesi', difficulty: 'medium' },
  { id: 'sp-25', scrambled: 'Sulaşık Büngeri', answer: 'Bulaşık Süngeri', difficulty: 'medium' },
  {
    id: 'sp-26',
    scrambled: 'Faradeniz Kırtınası',
    answer: 'Karadeniz Fırtınası',
    difficulty: 'medium',
  },
  { id: 'sp-27', scrambled: 'Mütüphane Kasası', answer: 'Kütüphane Masası', difficulty: 'medium' },
  { id: 'sp-28', scrambled: 'Çercimek Morbası', answer: 'Mercimek Çorbası', difficulty: 'medium' },
  { id: 'sp-29', scrambled: 'Kabah Sahvaltısı', answer: 'Sabah Kahvaltısı', difficulty: 'medium' },
  { id: 'sp-30', scrambled: 'Kondurma Dülahı', answer: 'Dondurma Külahı', difficulty: 'medium' },
  { id: 'sp-31', scrambled: 'Sutbol Fahası', answer: 'Futbol Sahası', difficulty: 'medium' },
  { id: 'sp-32', scrambled: 'Bimonata Lardağı', answer: 'Limonata Bardağı', difficulty: 'medium' },
  { id: 'sp-33', scrambled: 'Pikolata Çastası', answer: 'Çikolata Pastası', difficulty: 'medium' },
  { id: 'sp-34', scrambled: 'Tahvaltı Kabağı', answer: 'Kahvaltı Tabağı', difficulty: 'medium' },
  { id: 'sp-35', scrambled: 'Tutfak Mezgahı', answer: 'Mutfak Tezgahı', difficulty: 'medium' },
  { id: 'sp-36', scrambled: 'Daksi Turağı', answer: 'Taksi Durağı', difficulty: 'medium' },
  { id: 'sp-37', scrambled: 'Keniz Denarı', answer: 'Deniz Kenarı', difficulty: 'medium' },
  { id: 'sp-38', scrambled: 'Yece Garısı', answer: 'Gece Yarısı', difficulty: 'medium' },
  { id: 'sp-39', scrambled: 'Tayram Batili', answer: 'Bayram Tatili', difficulty: 'medium' },
  { id: 'sp-40', scrambled: 'Goğum Dünü', answer: 'Doğum Günü', difficulty: 'medium' },
];
