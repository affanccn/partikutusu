export interface HerdQuestion {
  readonly id: string;
  readonly question: string;
  readonly options: readonly string[];
}

export const HERD_QUESTIONS: readonly HerdQuestion[] = [
  {
    id: 'hq-01',
    question: 'En iyi tatil hangisi?',
    options: ['Deniz ve güneş', 'Doğa kampı', 'Avrupa kültür turu', 'Evde pijamayla yatış'],
  },
  {
    id: 'hq-02',
    question: 'Sabah kahvaltısının olmazsa olmazı nedir?',
    options: ['Çay ve simit', 'Menemen', 'Peynir ve zeytin', 'Kahve yeter'],
  },
  {
    id: 'hq-03',
    question: 'Pizzada ananas olur mu?',
    options: ['Kesinlikle hayır', 'Bayılırım', 'Fark etmez'],
  },
  {
    id: 'hq-04',
    question: 'En iyi mevsim hangisi?',
    options: ['İlkbahar', 'Yaz', 'Sonbahar', 'Kış'],
  },
  {
    id: 'hq-05',
    question: 'Issız adaya tek bir şey götürsen hangisini seçersin?',
    options: ['Çakmak', 'Çadır', 'Büyük bıçak', 'Şişme bot'],
  },
  {
    id: 'hq-06',
    question: 'Süper gücün olsa hangisini isterdin?',
    options: ['Görünmezlik', 'Uçmak', 'Zamanı durdurmak', 'Zihin okumak'],
  },
  {
    id: 'hq-07',
    question: 'Gece yarısı acıkınca ilk ne yenir?',
    options: ['Tost', 'Kokoreç / Tantuni', 'Bisküvi', 'Çorba'],
  },
  {
    id: 'hq-08',
    question: 'Evde beslenecek en iyi evcil hayvan hangisi?',
    options: ['Kedi', 'Köpek', 'Muhabbet kuşu', 'Akvaryum balığı'],
  },
  {
    id: 'hq-09',
    question: 'Hafta sonu arkadaşlarla en iyi aktivite nedir?',
    options: ['Kutu / parti oyunu', 'Kafede sohbet', 'Halı saha / spor', 'Sinema'],
  },
  {
    id: 'hq-10',
    question: 'Bir restoranda en çok neye dikkat edersin?',
    options: ['Lezzet', 'Temizlik', 'Fiyat', 'Hızlı servis'],
  },
  {
    id: 'hq-11',
    question: 'Sabah uyanınca ilk ne yaparsın?',
    options: ['Telefona bakarım', 'Alarmı ertelerim', 'Su içerim', 'Yüzümü yıkarım'],
  },
  {
    id: 'hq-12',
    question: 'En iyi Türk tatlısı hangisi?',
    options: ['Baklava', 'Künefe', 'Sütlaç', 'Profiterol'],
  },
  {
    id: 'hq-13',
    question: 'Uzun yolculukta en keyifli şey nedir?',
    options: ['Müzik dinlemek', 'Uyumak', 'Manzara izlemek', 'Atıştırmak'],
  },
  {
    id: 'hq-14',
    question: 'Sinemada vazgeçilmez ikili hangisi?',
    options: ['Patlamış mısır + kola', 'Sadece kahve', 'Çikolata', 'Hiçbir şey almam'],
  },
  {
    id: 'hq-15',
    question: 'Telefonun şarjı %1 kalsa son ne yaparsın?',
    options: [
      'Birine haber veririm',
      'Haritayı kontrol ederim',
      'Müzik açarım',
      'Uçak moduna alırım',
    ],
  },
  {
    id: 'hq-16',
    question: 'Bir günlüğüne hangi çağda yaşamak isterdin?',
    options: ['Antik Çağ', 'Osmanlı Dönemi', '1990’lar', '2150 Gelecek'],
  },
  {
    id: 'hq-17',
    question: 'Menemen nasıl yenir?',
    options: ['Soğanlı', 'Soğansız', 'Fark etmez, ekmek banılır'],
  },
  {
    id: 'hq-18',
    question: 'En sinir bozucu küçük dert hangisi?',
    options: ['Yavaş internet', 'Trafikte kalmak', 'Şarjın bitmesi', 'Sabah erken kalkmak'],
  },
  {
    id: 'hq-19',
    question: 'Hangisinden kesinlikle vazgeçemezsin?',
    options: ['Çay', 'Kahve', 'İkisi de aynı', 'Hiçbiri'],
  },
  {
    id: 'hq-20',
    question: 'Grup sohbetinde en çok kimsin?',
    options: [
      'Sürekli espri yapan',
      'Sadece okuyup gülen',
      'Planları organize eden',
      'Geç cevap veren',
    ],
  },
  {
    id: 'hq-21',
    question: 'Yağmurlu bir Pazar gününün hakkı nedir?',
    options: ['Dizi maratonu', 'Kitap ve sıcak içecek', 'Uzun uyku', 'Dışarıda yürüyüş'],
  },
  {
    id: 'hq-22',
    question: 'Sokak lezzetlerinin kralı hangisi?',
    options: ['Islak hamburger', 'Midye dolma', 'Döner dürüm', 'Simit'],
  },
  {
    id: 'hq-23',
    question: 'Piyangodan para çıksa ilk tercihin ne olur?',
    options: ['Ev almak', 'Dünya turu', 'Yatırım / iş kurmak', 'Borçları kapatmak'],
  },
  {
    id: 'hq-24',
    question: 'Düğünde pistte ne zaman yerini alırsın?',
    options: [
      'İlk müzikle beraber',
      'Halay başlarsa',
      'Sadece zorla kaldırılırsam',
      'Asla, masadan izlerim',
    ],
  },
  {
    id: 'hq-25',
    question: 'Hangi tür film veya dizi daha çok sarar?',
    options: ['Komedi', 'Bilim kurgu', 'Polisiye / Gerilim', 'Belgesel'],
  },
  {
    id: 'hq-26',
    question: 'Bir işe hazırlanırken genelde nasılsındır?',
    options: [
      'Her zaman erken giderim',
      'Tam saatinde varırım',
      '5-10 dk gecikirim',
      'Son dakika koşarım',
    ],
  },
  {
    id: 'hq-27',
    question: 'Alışverişte en çok nereye para gider?',
    options: ['Yemek ve kafe', 'Giyim', 'Teknoloji', 'Oyun ve hobi'],
  },
  {
    id: 'hq-28',
    question: 'En güzel masa oyunu türü hangisi?',
    options: ['Blöf ve gizli rol', 'Kelime oyunu', 'Çizim oyunu', 'Strateji'],
  },
  {
    id: 'hq-29',
    question: 'Yabancı bir ülkede ilk neyi denersin?',
    options: [
      'Yerel sokak yemekleri',
      'Tarihi müzeler',
      'Şehir meydanı ve kafeler',
      'Doğa parkları',
    ],
  },
  {
    id: 'hq-30',
    question: 'Karpuzun yanına en iyi ne gider?',
    options: ['Beyaz peynir', 'Hiçbir şey, sade', 'Dondurma'],
  },
];
