export interface BluffQuestion {
  id: string;
  text: string;
  answer: string;
  category: string;
}

export const BLUFF_QUESTIONS: readonly BluffQuestion[] = [
  {
    id: 'q1',
    category: 'Hayvanlar',
    text: 'Ahtapotların vücudunda toplam ___ adet kalp bulunur.',
    answer: '3',
  },
  {
    id: 'q2',
    category: 'Hayvanlar',
    text: 'Zürafaların boynunda insanlarla aynı sayıda, yani ___ adet omur kemiği vardır.',
    answer: '7',
  },
  {
    id: 'q3',
    category: 'Hayvanlar',
    text: 'Kutup ayılarının beyaz tüylerinin altındaki derileri aslında ___ renktedir.',
    answer: 'siyah',
  },
  {
    id: 'q4',
    category: 'Hayvanlar',
    text: 'Bal arılarının başında toplam ___ adet göz bulunur.',
    answer: '5',
  },
  {
    id: 'q5',
    category: 'Hayvanlar',
    text: 'Denizatı yavrularını karnındaki kesede taşıyıp doğuran ebeveyn ___ olandır.',
    answer: 'erkek',
  },
  {
    id: 'q6',
    category: 'Hayvanlar',
    text: 'Köpekbalıklarının iskeleti kemikten değil, tamamen ___ dokusundan oluşur.',
    answer: 'kıkırdak',
  },
  {
    id: 'q7',
    category: 'Hayvanlar',
    text: 'Vombat adlı keseli memelinin dışkısı doğada benzersiz şekilde ___ biçimindedir.',
    answer: 'küp',
  },
  {
    id: 'q8',
    category: 'Hayvanlar',
    text: 'Ahtapotların kanı demir değil bakır bazlı hemosiyanin içerdiği için ___ renktedir.',
    answer: 'mavi',
  },
  {
    id: 'q9',
    category: 'Bilim',
    text: 'İnsan vücudundaki en sert madde dişlerin dışını kaplayan ___ tabakasıdır.',
    answer: 'mine',
  },
  {
    id: 'q10',
    category: 'Bilim',
    text: 'Güneş ışığının Dünya’ya ulaşması yaklaşık ___ dakika sürer.',
    answer: '8',
  },
  {
    id: 'q11',
    category: 'Bilim',
    text: 'İnsan vücudundaki en küçük kemik olan üzengi kemiği ___ organında bulunur.',
    answer: 'kulak',
  },
  {
    id: 'q12',
    category: 'Tarih',
    text: 'Modern olimpiyat oyunları ilk kez 1896 yılında ___ şehrinde düzenlenmiştir.',
    answer: 'Atina',
  },
  {
    id: 'q13',
    category: 'Tarih',
    text: 'İnsanlığın Ay’a ilk kez ayak bastığı yıl ___ yılıdır.',
    answer: '1969',
  },
  {
    id: 'q14',
    category: 'Tarih',
    text: 'Berlin Duvarı ___ yılında yıkılmıştır.',
    answer: '1989',
  },
  {
    id: 'q15',
    category: 'Tarih',
    text: 'Titanik gemisi ilk seferinde ___ yılında buzdağına çarparak batmıştır.',
    answer: '1912',
  },
  {
    id: 'q16',
    category: 'Tarih',
    text: 'Avrupa’da hareketli metal harfli matbaayı geliştiren mucit Johannes ___ adlı ustadır.',
    answer: 'Gutenberg',
  },
  {
    id: 'q17',
    category: 'Tarih',
    text: '1932 yılında Avustralya ordusunun tarım arazilerini koruma amacıyla mücadele başlattığı kuş türü ___ kuşudur.',
    answer: 'emu',
  },
  {
    id: 'q18',
    category: 'Türkiye',
    text: 'Türkiye’nin yüzölçümü bakımından en büyük ili ___ ilidir.',
    answer: 'Konya',
  },
  {
    id: 'q19',
    category: 'Türkiye',
    text: 'Türkiye’nin en büyük gölü ___ Gölü’dür.',
    answer: 'Van',
  },
  {
    id: 'q20',
    category: 'Türkiye',
    text: 'Türkiye’nin sınırları içindeki en uzun nehri ___ nehridir.',
    answer: 'Kızılırmak',
  },
  {
    id: 'q21',
    category: 'Türkiye',
    text: 'Türkiye’nin 1958’de ilan edilen ilk millî parkı ___ Çamlığı’dır.',
    answer: 'Yozgat',
  },
  {
    id: 'q22',
    category: 'Türkiye',
    text: 'Türkiye’nin hem Avrupa’da hem Asya’da toprağı olan iki ilinden biri İstanbul, diğeri ___ ilidir.',
    answer: 'Çanakkale',
  },
  {
    id: 'q23',
    category: 'Türkiye',
    text: 'İstanbul’da 1875 yılında açılan ve dünyanın en eski ikinci metrosu sayılan yeraltı hattı ___ olarak bilinir.',
    answer: 'Tünel',
  },
  {
    id: 'q24',
    category: 'Yemek',
    text: 'Uygun koşullarda binlerce yıl bozulmadan kalabilen doğal gıda ___ olarak bilinir.',
    answer: 'bal',
  },
  {
    id: 'q25',
    category: 'Yemek',
    text: 'Yer fıstığı botanik olarak bir kuruyemiş değil, ___ ailesinden bir bitkidir.',
    answer: 'baklagil',
  },
  {
    id: 'q26',
    category: 'Günlük Hayat',
    text: 'Standart bir piyano klavyesinde toplam ___ adet tuş bulunur.',
    answer: '88',
  },
  {
    id: 'q27',
    category: 'Günlük Hayat',
    text: 'Standart bir zarın karşılıklı iki yüzündeki sayıların toplamı daima ___ eder.',
    answer: '7',
  },
  {
    id: 'q28',
    category: 'Günlük Hayat',
    text: 'Ayakkabı bağcıklarının uçlarındaki plastik veya metal koruyucu kılıfa İngilizce kökenli ___ adı verilir.',
    answer: 'aglet',
  },
];
