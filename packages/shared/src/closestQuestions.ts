export interface ClosestQuestion {
  readonly id: string;
  readonly question: string;
  readonly answer: number;
  readonly unit: string;
}

export const CLOSEST_QUESTIONS: readonly ClosestQuestion[] = [
  { id: 'cq-01', question: "Ağrı Dağı'nın yüksekliği kaç metredir?", answer: 5137, unit: 'metre' },
  {
    id: 'cq-02',
    question: 'Türkiye Cumhuriyeti hangi yılda ilan edilmiştir?',
    answer: 1923,
    unit: 'yıl',
  },
  {
    id: 'cq-03',
    question: "İstanbul'un fethi hangi yılda gerçekleşmiştir?",
    answer: 1453,
    unit: 'yıl',
  },
  { id: 'cq-04', question: "Türkiye'de toplam kaç il vardır?", answer: 81, unit: 'il' },
  {
    id: 'cq-05',
    question: 'Standart bir piyanoda toplam kaç tuş bulunur?',
    answer: 88,
    unit: 'tuş',
  },
  {
    id: 'cq-06',
    question: 'Standart bir satranç tahtasında toplam kaç kare vardır?',
    answer: 64,
    unit: 'kare',
  },
  {
    id: 'cq-07',
    question: 'Yetişkin bir insan iskeletinde normalde kaç kemik bulunur?',
    answer: 206,
    unit: 'kemik',
  },
  {
    id: 'cq-08',
    question: 'Resmi bir maraton koşusunun mesafesi kaç metredir?',
    answer: 42195,
    unit: 'metre',
  },
  {
    id: 'cq-09',
    question: 'Futbolda penaltı noktası kale çizgisinden kaç metre uzaklıktadır?',
    answer: 11,
    unit: 'metre',
  },
  {
    id: 'cq-10',
    question: 'Basketbolda çemberin yerden resmi yüksekliği kaç santimetredir?',
    answer: 305,
    unit: 'cm',
  },
  {
    id: 'cq-11',
    question: "1915 Çanakkale Köprüsü'nün orta açıklığı kaç metredir?",
    answer: 2023,
    unit: 'metre',
  },
  { id: 'cq-12', question: 'Bir günde toplam kaç dakika vardır?', answer: 1440, unit: 'dakika' },
  {
    id: 'cq-13',
    question: 'Artık olmayan bir yılda toplam kaç saat vardır?',
    answer: 8760,
    unit: 'saat',
  },
  {
    id: 'cq-14',
    question: 'Deniz seviyesinde saf su kaç santigrat derecede kaynar?',
    answer: 100,
    unit: '°C',
  },
  {
    id: 'cq-15',
    question: 'Sağlıklı bir insan hücresinde toplam kaç kromozom bulunur?',
    answer: 46,
    unit: 'kromozom',
  },
  {
    id: 'cq-16',
    question: 'Periyodik tabloda altının (Au) atom numarası kaçtır?',
    answer: 79,
    unit: 'atom no',
  },
  {
    id: 'cq-17',
    question: 'Periyodik tabloda resmi olarak adlandırılmış toplam kaç element vardır?',
    answer: 118,
    unit: 'element',
  },
  {
    id: 'cq-18',
    question: "Ay'a ilk insanlı iniş (Apollo 11) hangi yılda gerçekleşmiştir?",
    answer: 1969,
    unit: 'yıl',
  },
  { id: 'cq-19', question: 'Titanic gemisi hangi yılda batmıştır?', answer: 1912, unit: 'yıl' },
  { id: 'cq-20', question: 'Berlin Duvarı hangi yılda yıkılmıştır?', answer: 1989, unit: 'yıl' },
  {
    id: 'cq-21',
    question: 'Modern Olimpiyat Oyunları ilk kez hangi yılda (Atina) düzenlenmiştir?',
    answer: 1896,
    unit: 'yıl',
  },
  {
    id: 'cq-22',
    question: 'FIFA Dünya Kupası ilk kez hangi yılda (Uruguay) düzenlenmiştir?',
    answer: 1930,
    unit: 'yıl',
  },
  {
    id: 'cq-23',
    question: 'Mona Lisa tablosunun yüksekliği kaç santimetredir?',
    answer: 77,
    unit: 'cm',
  },
  {
    id: 'cq-24',
    question: 'Standart bir iskambil destesinde jokerler hariç kaç kart vardır?',
    answer: 52,
    unit: 'kart',
  },
  {
    id: 'cq-25',
    question: "Bir 3x3 Rubik Küpü'nün dış yüzeyinde toplam kaç küçük renkli kare vardır?",
    answer: 54,
    unit: 'kare',
  },
  {
    id: 'cq-26',
    question: "Dünya'nın ekvator çevresi yaklaşık kaç kilometredir?",
    answer: 40075,
    unit: 'km',
  },
  {
    id: 'cq-27',
    question: 'Dünya ile Ay arasındaki ortalama uzaklık yaklaşık kaç kilometredir?',
    answer: 384400,
    unit: 'km',
  },
  { id: 'cq-28', question: 'Eyfel Kulesi hangi yılda açılmıştır?', answer: 1889, unit: 'yıl' },
  {
    id: 'cq-29',
    question: '15 Temmuz Şehitler (Boğaziçi) Köprüsü hangi yılda açılmıştır?',
    answer: 1973,
    unit: 'yıl',
  },
  {
    id: 'cq-30',
    question: "Galata Kulesi'nin Cenevizliler tarafından inşası hangi yılda tamamlanmıştır?",
    answer: 1348,
    unit: 'yıl',
  },
];
