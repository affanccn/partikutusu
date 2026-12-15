export interface ThisOrThatDilemma {
  readonly id: string;
  readonly prompt: string;
  readonly optionA: string;
  readonly optionB: string;
}

export const THIS_OR_THAT_DILEMMAS: readonly ThisOrThatDilemma[] = [
  { id: 'tt-01', prompt: 'Çay mı kahve mi?', optionA: 'Çay', optionB: 'Kahve' },
  {
    id: 'tt-02',
    prompt: 'Deniz tatili mi dağ tatili mi?',
    optionA: 'Deniz Tatili',
    optionB: 'Dağ Tatili',
  },
  { id: 'tt-03', prompt: 'Kedi mi köpek mi?', optionA: 'Kedi', optionB: 'Köpek' },
  {
    id: 'tt-04',
    prompt: 'Gece kuşu mu erken kalkan mı?',
    optionA: 'Gece Kuşu',
    optionB: 'Erken Kalkan',
  },
  { id: 'tt-05', prompt: 'Yaz mı kış mı?', optionA: 'Yaz', optionB: 'Kış' },
  { id: 'tt-06', prompt: 'Tatlı mı tuzlu mu?', optionA: 'Tatlı', optionB: 'Tuzlu' },
  { id: 'tt-07', prompt: 'Film mi dizi mi?', optionA: 'Film', optionB: 'Dizi' },
  {
    id: 'tt-08',
    prompt: 'Evde parti mi dışarıda buluşma mı?',
    optionA: 'Evde Parti',
    optionB: 'Dışarıda Buluşma',
  },
  {
    id: 'tt-09',
    prompt: 'Şehir hayatı mı köy hayatı mı?',
    optionA: 'Şehir Hayatı',
    optionB: 'Köy Hayatı',
  },
  { id: 'tt-10', prompt: 'Pizza mı hamburger mi?', optionA: 'Pizza', optionB: 'Hamburger' },
  {
    id: 'tt-11',
    prompt: 'Geçmişe gitmek mi geleceğe gitmek mi?',
    optionA: 'Geçmişe Gitmek',
    optionB: 'Geleceğe Gitmek',
  },
  {
    id: 'tt-12',
    prompt: 'Görünmez olmak mı uçabilmek mi?',
    optionA: 'Görünmez Olmak',
    optionB: 'Uçabilmek',
  },
  {
    id: 'tt-13',
    prompt: 'Sesli mesaj mı yazılı mesaj mı?',
    optionA: 'Sesli Mesaj',
    optionB: 'Yazılı Mesaj',
  },
  { id: 'tt-14', prompt: 'Soğuk duş mu sıcak duş mu?', optionA: 'Soğuk Duş', optionB: 'Sıcak Duş' },
  {
    id: 'tt-15',
    prompt: 'Sinema salonu mu ev sineması mı?',
    optionA: 'Sinema Salonu',
    optionB: 'Ev Sineması',
  },
  { id: 'tt-16', prompt: 'Baklava mı künefe mi?', optionA: 'Baklava', optionB: 'Künefe' },
  { id: 'tt-17', prompt: 'Uçak yolculuğu mu tren yolculuğu mu?', optionA: 'Uçak', optionB: 'Tren' },
  { id: 'tt-18', prompt: 'Android mi iOS mu?', optionA: 'Android', optionB: 'iOS' },
  {
    id: 'tt-19',
    prompt: 'Planlı yaşamak mı doğaçlama mı?',
    optionA: 'Planlı',
    optionB: 'Doğaçlama',
  },
  {
    id: 'tt-20',
    prompt: 'Sabah kahvaltısı mı akşam yemeği mi?',
    optionA: 'Kahvaltı',
    optionB: 'Akşam Yemeği',
  },
  { id: 'tt-21', prompt: 'Korku filmi mi komedi filmi mi?', optionA: 'Korku', optionB: 'Komedi' },
  {
    id: 'tt-22',
    prompt: 'Kitap okumak mı podcast dinlemek mi?',
    optionA: 'Kitap',
    optionB: 'Podcast',
  },
  {
    id: 'tt-23',
    prompt: 'Tek başına seyahat mi kalabalık grup mu?',
    optionA: 'Tek Başına',
    optionB: 'Kalabalık Grup',
  },
  {
    id: 'tt-24',
    prompt: 'Zihin okumak mı zamanı durdurmak mı?',
    optionA: 'Zihin Okumak',
    optionB: 'Zamanı Durdurmak',
  },
  { id: 'tt-25', prompt: 'Dondurma mı waffle mı?', optionA: 'Dondurma', optionB: 'Waffle' },
  {
    id: 'tt-26',
    prompt: 'Klasik müzik mi rock/pop müzik mi?',
    optionA: 'Klasik',
    optionB: 'Rock / Pop',
  },
  {
    id: 'tt-27',
    prompt: 'Yağmurlu hava mı güneşli hava mı?',
    optionA: 'Yağmurlu',
    optionB: 'Güneşli',
  },
  { id: 'tt-28', prompt: 'Lahmacun mu pide mi?', optionA: 'Lahmacun', optionB: 'Pide' },
  {
    id: 'tt-29',
    prompt: 'Spor salonu mu açık hava yürüyüşü mü?',
    optionA: 'Spor Salonu',
    optionB: 'Açık Hava',
  },
  {
    id: 'tt-30',
    prompt: 'Zengin olmak mı ünlü olmak mı?',
    optionA: 'Zengin Olmak',
    optionB: 'Ünlü Olmak',
  },
  {
    id: 'tt-31',
    prompt: 'Sınırsız uyku mu sınırsız enerji mi?',
    optionA: 'Sınırsız Uyku',
    optionB: 'Sınırsız Enerji',
  },
  {
    id: 'tt-32',
    prompt: 'Büyük ev mi merkezde küçük daire mi?',
    optionA: 'Büyük Ev',
    optionB: 'Merkezde Küçük Daire',
  },
  { id: 'tt-33', prompt: 'Çikolata mı cips mi?', optionA: 'Çikolata', optionB: 'Cips' },
  { id: 'tt-34', prompt: 'Oyun konsolu mu PC mi?', optionA: 'Konsol', optionB: 'PC' },
  {
    id: 'tt-35',
    prompt: 'Menemen soğanlı mı soğansız mı?',
    optionA: 'Soğanlı',
    optionB: 'Soğansız',
  },
  { id: 'tt-36', prompt: 'Limonata mı ayran mı?', optionA: 'Limonata', optionB: 'Ayran' },
  {
    id: 'tt-37',
    prompt: 'Yeni dil öğrenmek mi enstrüman çalmak mı?',
    optionA: 'Yeni Dil',
    optionB: 'Enstrüman',
  },
  {
    id: 'tt-38',
    prompt: 'Süper hızlı internet mi sınırsız batarya mı?',
    optionA: 'Hızlı İnternet',
    optionB: 'Sınırsız Batarya',
  },
  { id: 'tt-39', prompt: 'Karpuz mu kavun mu?', optionA: 'Karpuz', optionB: 'Kavun' },
  {
    id: 'tt-40',
    prompt: 'Masa oyunu akşamı mı karaoke akşamı mı?',
    optionA: 'Masa Oyunu',
    optionB: 'Karaoke',
  },
];
