import type { DrawBrushSize, DrawPoint, DRAW_PALETTE, NameCityEntries } from '@parti/shared';

export const BOT_DISPLAY_NAMES: readonly string[] = [
  'Bot Ada',
  'Bot Mert',
  'Bot Ece',
  'Bot Can',
  'Bot Elif',
  'Bot Kaan',
  'Bot Zeynep',
  'Bot Arda',
  'Bot Defne',
  'Bot Ege',
  'Bot Sude',
];

export const BOT_BLUFF_LIES: readonly string[] = [
  'Kırmızı çorap',
  'Üç saat uyku',
  'Sütlü kahve',
  'Gümüş kaşık',
  'Kuru fasulye',
  'Tuzlu limon',
  'Tahta bisiklet',
  'Küçük pusula',
  'Yeşil şemsiye',
  'Mavi gözlük',
  'Sıcak simit',
  'Kâğıt uçak',
  'Bakır cezve',
  'Altın anahtar',
  'Eski takvim',
  'Yün atkı',
  'Cam kavanoz',
  'Sarı çizme',
  'Karton kutu',
  'Dört yaprak',
  'İpek mendil',
  'Beyaz tebeşir',
  'Kırık saat',
  'Demir kova',
  'Mantar şapka',
  'Taze nane',
  'Buzlu çay',
  'Kum saati',
  'Taş köprü',
  'Kırmızı fener',
];

export const BOT_WHO_SAID_ANSWERS: readonly string[] = [
  'Gece yarısı buzdolabını kontrol etmek',
  'Aynı şarkıyı on kez üst üste dinlemek',
  'Alarmı beşer dakika ertelemek',
  'Kahveyi soğuyana kadar unutmak',
  'Her yolculukta cam kenarı kapmak',
  'Çay soğuyunca yeniden demlemek',
  'Kendi kendine yüksek sesle plan yapmak',
  'Telefonu şarja takmadan uyumak',
  'Film seçerken uyuyakalmak',
  'Çorapları her zaman tek tek kaybetmek',
  'Sabah ilk iş hava durumuna bakmak',
  'Dışarı çıkmadan anahtarı üç kez kontrol etmek',
  'Tatlıyı yemekten önce yemek istemek',
  'Her deftere yalnızca ilk sayfayı yazmak',
  'Yürürken kaldırım taşlarına basmamaya çalışmak',
  'Yağmurda şemsiyeyi evde unutmak',
];

export const BOT_TWO_TRUTHS_TRIOS: readonly {
  readonly statements: readonly [string, string, string];
  readonly lieIndex: 0 | 1 | 2;
}[] = [
  {
    statements: [
      'Günde en az iki fincan çay içerim',
      'Karanlıkta gözlük takarak uyurum',
      'Hafta sonu erken kalkmayı severim',
    ],
    lieIndex: 1,
  },
  {
    statements: [
      'Deniz kenarında yürümek beni dinlendirir',
      'Mutfakta menemen yapmayı iyi bilirim',
      'İki kez aya seyahat ettim',
    ],
    lieIndex: 2,
  },
  {
    statements: [
      'Hiçbir zaman çorap kaybetmedim',
      'Kışın sıcak çorba içmeyi çok severim',
      'En sevdiğim mevsim sonbahardır',
    ],
    lieIndex: 0,
  },
  {
    statements: [
      'Sabah kahvesi olmadan uyanamam',
      'Buz pateninde dünya rekoru kırdım',
      'Masa oyunlarında kazanmayı severim',
    ],
    lieIndex: 1,
  },
  {
    statements: [
      'Kedileri görünce mutlaka severim',
      'Müzik dinlemeden yolculuk yapamam',
      'Gözlerim kapalı elli kilometre bisiklet sürdüm',
    ],
    lieIndex: 2,
  },
  {
    statements: [
      'Hayatımda hiç dondurma yemedim',
      'Yağmurlu havalarda kitap okumayı severim',
      'Sinemada patlamış mısır almadan duramam',
    ],
    lieIndex: 0,
  },
  {
    statements: [
      'Tatil bavulunu hep son gece hazırlarım',
      'Tek nefeste yüz metre derine daldım',
      'Klasik Türk yemeklerine bayılırım',
    ],
    lieIndex: 1,
  },
  {
    statements: [
      'Yeni şehirler keşfetmeyi çok severim',
      'Fotoğraf çekerken hep gülerim',
      'Tüm telefon numaralarını ezbere bilirim',
    ],
    lieIndex: 2,
  },
];

export const BOT_STORY_SENTENCES: readonly string[] = [
  'Tam o sırada kapı gıcırdayarak açıldı ve içeri konuşan bir kedi girdi.',
  'Cebinden çıkardığı eski harita birden parlamaya başladı.',
  'Kimse buna inanmadı ama gökyüzünden rengarenk şemsiyeler yağıyordu.',
  'O anda telefon çaldı ve karşıdaki ses sadece üç kelime söyledi.',
  'Köşedeki çaycı gülümseyip gizli anahtarı masaya bıraktı.',
  'Bir anda herkesin ayakkabıları kendiliğinden dans etmeye başladı.',
  'Pencereden baktıklarında bahçede dev bir sıcak hava balonu duruyordu.',
  'Defterin son sayfasında yarının tarihini taşıyan bir not buldular.',
  'Rüzgar estikçe sokak lambaları sırayla şarkı mırıldanır gibi yanıp söndü.',
  'Sandığın içinden bekledikleri hazine yerine taze simit kokusu yükseldi.',
  'Tam vazgeçmek üzereyken gizemli saat geriye doğru çalışmaya başladı.',
  'O gün herkes bunun unutulmayacak bir macera olduğunu anlamıştı.',
];

export const BOT_ONE_CLUE_HINTS: readonly string[] = [
  'Yaz',
  'Kış',
  'Mavi',
  'Sıcak',
  'Tatlı',
  'Hızlı',
  'Büyük',
  'Küçük',
  'Sesli',
  'Renkli',
  'Parlak',
  'Yumuşak',
  'Uzun',
  'Yuvarlak',
  'Lezzetli',
  'Eğlenceli',
  'Güneş',
  'Deniz',
  'Şehir',
  'Doğa',
  'Sabah',
  'Gece',
  'Müzik',
  'Yol',
  'Ev',
  'Bahçe',
  'Mutfak',
  'Okul',
  'Spor',
  'Oyun',
];

/**
 * Kelime Zinciri (tüm başlangıç harfleri) ve Bomba (tüm 46 hece) için
 * geçerli, tek kelimelik, yalnızca Türkçe harflerden oluşan kelime havuzu.
 */
export const BOT_TURKISH_WORDS: readonly string[] = [
  // A
  'araba',
  'armut',
  'aslan',
  'ayna',
  'anahtar',
  'akşam',
  'ada',
  'ağaç',
  'altın',
  'ankara',
  // B
  'balık',
  'bahar',
  'bardak',
  'bilgi',
  'bilgisayar',
  'bilet',
  'bulut',
  'bebek',
  'berber',
  'bisiklet',
  'biber',
  'baston',
  // C
  'ceviz',
  'ceket',
  'cam',
  'cadde',
  'cüzdan',
  'cetvel',
  'civciv',
  'cennet',
  // Ç
  'çaydanlık',
  'çayır',
  'çiçek',
  'çanta',
  'çekiç',
  'çilek',
  'çizgi',
  'çocuk',
  'çorba',
  // D
  'deniz',
  'defter',
  'dalga',
  'damla',
  'demir',
  'dere',
  'dolar',
  'dolap',
  'düğme',
  'dünya',
  // E
  'elma',
  'ekmek',
  'eldiven',
  'evler',
  'eşya',
  'erik',
  'etek',
  'eski',
  // F
  'fener',
  'fırça',
  'fındık',
  'fincan',
  'fil',
  'forma',
  'fırtına',
  'fosil',
  // G
  'güneş',
  'gülümseme',
  'gülbahçe',
  'gözlük',
  'gözleme',
  'gemi',
  'gece',
  'gazete',
  'galata',
  'garaj',
  'gitar',
  'gömlek',
  // H
  'halı',
  'havlu',
  'havuç',
  'harita',
  'haber',
  'hayal',
  'hediye',
  'horoz',
  // I
  'ırmak',
  'ışık',
  'ıspanak',
  'ıslık',
  'ızgara',
  // İ
  'iğne',
  'incir',
  'inek',
  'ipek',
  'insan',
  'iskele',
  'istanbul',
  'izmir',
  // J
  'jale',
  'jeton',
  'joker',
  'jüri',
  'jimnastik',
  // K
  'kalem',
  'kapı',
  'karpuz',
  'kartal',
  'karınca',
  'karne',
  'kedi',
  'kelebek',
  'kemer',
  'kitap',
  'kiraz',
  'kilit',
  'kilim',
  'kavanoz',
  'koyun',
  'köprü',
  'kulak',
  'kuşlar',
  // L
  'lamba',
  'lale',
  'limon',
  'liman',
  'liste',
  'leylek',
  'lezzet',
  'lokum',
  'lastik',
  // M
  'masa',
  'makas',
  'mandalina',
  'martı',
  'mektup',
  'merdiven',
  'meyve',
  'misafir',
  'minare',
  'mimar',
  'malzeme',
  'mavi',
  'motor',
  'mum',
  // N
  'nar',
  'nane',
  'nehir',
  'nefes',
  'nazar',
  'nota',
  'nalbur',
  'neden',
  // O
  'okul',
  'orman',
  'otobüs',
  'oyuncak',
  'ocak',
  'oda',
  'okyanus',
  'omlet',
  // Ö
  'ördek',
  'örümcek',
  'öğrenci',
  'önlük',
  'öykü',
  'özgür',
  // P
  'pencere',
  'perde',
  'pazar',
  'patates',
  'pasta',
  'peynir',
  'pelikan',
  'pilav',
  'piyano',
  'portakal',
  'pusula',
  // R
  'radyo',
  'resim',
  'renkler',
  'reçel',
  'robot',
  'roket',
  'rüzgar',
  'ring',
  'ritim',
  'roman',
  // S
  'saat',
  'sabah',
  'sabun',
  'sarımsak',
  'sarma',
  'sandal',
  'sepet',
  'sevgi',
  'sessiz',
  'simit',
  'sinema',
  'silgi',
  'sincap',
  'sözlük',
  'sözcü',
  'soğan',
  'sokak',
  // Ş
  'şapka',
  'şarkı',
  'şeker',
  'şemsiye',
  'şehir',
  'şeftali',
  'şişe',
  'şömine',
  // T
  'tabak',
  'tahta',
  'takvim',
  'tarak',
  'tarla',
  'tarih',
  'tavşan',
  'tebeşir',
  'telefon',
  'tencere',
  'terlik',
  'tilki',
  'tiyatro',
  'timsah',
  'toprak',
  'tren',
  'turuncu',
  // U
  'uçak',
  'uçurtma',
  'uyku',
  'uzay',
  'usta',
  'ufuk',
  'umut',
  // Ü
  'üzüm',
  'ütü',
  'ülke',
  'üçgen',
  'üniversite',
  // V
  'vazo',
  'vapur',
  'valiz',
  'vergi',
  'verim',
  'vişne',
  'volkan',
  // Y
  'yaprak',
  'yağmur',
  'yastık',
  'yazar',
  'yazlık',
  'yazı',
  'yemek',
  'yelken',
  'yıldız',
  'yolcu',
  'yoğurt',
  'yumurta',
  // Z
  'zeytin',
  'zaman',
  'zarf',
  'zebra',
  'zil',
  'zincir',
  'zürafa',
  // Ek hece çeşitliliği (Bomba & Kelime Zinciri)
  'malik',
  'maliyet',
  'malul',
  'mahal',
  'güleç',
  'gülünç',
  'gülüş',
  'güllük',
  'çayır',
  'çaydanlık',
  'çaylak',
  'gözlük',
  'gözlem',
  'gözyaşı',
  'sözlük',
  'sözcü',
  'sözleşme',
  'sarı',
  'sarma',
  'sarhoş',
  'sarnıç',
  'alarma',
  'dolar',
  'yular',
  'kiler',
  'biletler',
  'günler',
];

export const BOT_NAME_CITY_BY_LETTER: Record<string, readonly NameCityEntries[]> = {
  A: [
    { isim: 'Ali', sehir: 'Ankara', hayvan: 'Aslan', bitki: 'Armut', esya: 'Ayna' },
    { isim: 'Ayşe', sehir: 'Antalya', hayvan: 'At', bitki: 'Ayva', esya: 'Anahtar' },
  ],
  B: [
    { isim: 'Burak', sehir: 'Bursa', hayvan: 'Balık', bitki: 'Biber', esya: 'Bardak' },
    { isim: 'Beren', sehir: 'Bolu', hayvan: 'Baykuş', bitki: 'Bezelye', esya: 'Bavul' },
  ],
  C: [
    { isim: 'Can', sehir: 'Ceyhan', hayvan: 'Ceylan', bitki: 'Ceviz', esya: 'Cetvel' },
    { isim: 'Ceren', sehir: 'Cizre', hayvan: 'Civciv', bitki: 'Civanperçemi', esya: 'Cüzdan' },
  ],
  D: [
    { isim: 'Deniz', sehir: 'Denizli', hayvan: 'Deve', bitki: 'Dut', esya: 'Defter' },
    { isim: 'Defne', sehir: 'Düzce', hayvan: 'Domuz', bitki: 'Domates', esya: 'Dolap' },
  ],
  E: [
    { isim: 'Ece', sehir: 'Edirne', hayvan: 'Eşek', bitki: 'Elma', esya: 'Eldiven' },
    { isim: 'Emre', sehir: 'Eskişehir', hayvan: 'Engerek', bitki: 'Erik', esya: 'Etek' },
  ],
  F: [
    { isim: 'Fatma', sehir: 'Fethiye', hayvan: 'Fil', bitki: 'Fındık', esya: 'Fener' },
    { isim: 'Furkan', sehir: 'Fatsa', hayvan: 'Fare', bitki: 'Fasulye', esya: 'Fincan' },
  ],
  G: [
    { isim: 'Gamze', sehir: 'Giresun', hayvan: 'Geyik', bitki: 'Gül', esya: 'Gözlük' },
    { isim: 'Gökhan', sehir: 'Gaziantep', hayvan: 'Güvercin', bitki: 'Gelincik', esya: 'Gitar' },
  ],
  H: [
    { isim: 'Hakan', sehir: 'Hatay', hayvan: 'Horoz', bitki: 'Havuç', esya: 'Halı' },
    { isim: 'Hande', sehir: 'Hakkari', hayvan: 'Hamsi', bitki: 'Hurma', esya: 'Havlu' },
  ],
  İ: [
    { isim: 'İrem', sehir: 'İstanbul', hayvan: 'İnek', bitki: 'İncir', esya: 'İğne' },
    { isim: 'İlker', sehir: 'İzmir', hayvan: 'İguana', bitki: 'İğde', esya: 'İp' },
  ],
  K: [
    { isim: 'Kaan', sehir: 'Konya', hayvan: 'Kedi', bitki: 'Kiraz', esya: 'Kalem' },
    { isim: 'Kerem', sehir: 'Kayseri', hayvan: 'Kartal', bitki: 'Karpuz', esya: 'Kapı' },
  ],
  L: [
    { isim: 'Lale', sehir: 'Lüleburgaz', hayvan: 'Leylek', bitki: 'Limon', esya: 'Lamba' },
    { isim: 'Levent', sehir: 'Ladik', hayvan: 'Lama', bitki: 'Lahana', esya: 'Leğen' },
  ],
  M: [
    { isim: 'Mert', sehir: 'Mersin', hayvan: 'Martı', bitki: 'Muz', esya: 'Masa' },
    { isim: 'Melis', sehir: 'Muğla', hayvan: 'Maymun', bitki: 'Mısır', esya: 'Makas' },
  ],
  N: [
    { isim: 'Naz', sehir: 'Niğde', hayvan: 'Narval', bitki: 'Nane', esya: 'Nal' },
    { isim: 'Nehir', sehir: 'Nevşehir', hayvan: 'Neşterbalığı', bitki: 'Nar', esya: 'Nazarlık' },
  ],
  O: [
    { isim: 'Onur', sehir: 'Ordu', hayvan: 'Orangutan', bitki: 'Orkide', esya: 'Ok' },
    { isim: 'Ozan', sehir: 'Osmaniye', hayvan: 'Oğlak', bitki: 'Okaliptüs', esya: 'Oyuncak' },
  ],
  P: [
    { isim: 'Pelin', sehir: 'Polatlı', hayvan: 'Papağan', bitki: 'Patates', esya: 'Perde' },
    { isim: 'Poyraz', sehir: 'Pazarcık', hayvan: 'Penguen', bitki: 'Portakal', esya: 'Pusula' },
  ],
  R: [
    { isim: 'Rüzgar', sehir: 'Rize', hayvan: 'Rakun', bitki: 'Roka', esya: 'Radyo' },
    { isim: 'Rana', sehir: 'Refahiye', hayvan: 'Ren Geyiği', bitki: 'Rezene', esya: 'Raf' },
  ],
  S: [
    { isim: 'Selin', sehir: 'Samsun', hayvan: 'Sincap', bitki: 'Soğan', esya: 'Saat' },
    { isim: 'Sinan', sehir: 'Sivas', hayvan: 'Serçe', bitki: 'Sarımsak', esya: 'Sepet' },
  ],
  T: [
    { isim: 'Tolga', sehir: 'Trabzon', hayvan: 'Tilki', bitki: 'Turp', esya: 'Tabak' },
    { isim: 'Tuğçe', sehir: 'Tokat', hayvan: 'Tavşan', bitki: 'Tere', esya: 'Tarak' },
  ],
  U: [
    { isim: 'Umut', sehir: 'Uşak', hayvan: 'Uğur Böceği', bitki: 'Unutma Beni', esya: 'Uçurtma' },
    { isim: 'Uğur', sehir: 'Urla', hayvan: 'Uskumru', bitki: 'Udi Hindi', esya: 'Ustura' },
  ],
  V: [
    { isim: 'Volkan', sehir: 'Van', hayvan: 'Vaşak', bitki: 'Vişne', esya: 'Vazo' },
    { isim: 'Veli', sehir: 'Vize', hayvan: 'Vatoz', bitki: 'Vanilya', esya: 'Valiz' },
  ],
  Y: [
    { isim: 'Yusuf', sehir: 'Yalova', hayvan: 'Yunus', bitki: 'Yulaf', esya: 'Yastık' },
    { isim: 'Yağmur', sehir: 'Yozgat', hayvan: 'Yılan', bitki: 'Yasemin', esya: 'Yorgan' },
  ],
  Z: [
    { isim: 'Zeynep', sehir: 'Zonguldak', hayvan: 'Zebra', bitki: 'Zeytin', esya: 'Zarf' },
    { isim: 'Zeki', sehir: 'Zile', hayvan: 'Zürafa', bitki: 'Zambak', esya: 'Zil' },
  ],
};

export interface BotDoodleStroke {
  readonly color: (typeof DRAW_PALETTE)[number];
  readonly size: DrawBrushSize;
  readonly points: readonly DrawPoint[];
}

function circlePoints(cx: number, cy: number, r: number, steps = 16): DrawPoint[] {
  const pts: DrawPoint[] = [];
  for (let i = 0; i <= steps; i += 1) {
    const a = (i / steps) * Math.PI * 2;
    pts.push({
      x: Math.max(20, Math.min(980, Math.round(cx + Math.cos(a) * r))),
      y: Math.max(20, Math.min(980, Math.round(cy + Math.sin(a) * r))),
    });
  }
  return pts;
}

export const BOT_DOODLE_TEMPLATES: readonly (readonly BotDoodleStroke[])[] = [
  // Güneş
  [
    { color: '#eab308', size: 'lg', points: circlePoints(500, 480, 140) },
    {
      color: '#f97316',
      size: 'md',
      points: [
        { x: 500, y: 200 },
        { x: 500, y: 310 },
      ],
    },
    {
      color: '#f97316',
      size: 'md',
      points: [
        { x: 500, y: 650 },
        { x: 500, y: 760 },
      ],
    },
    {
      color: '#f97316',
      size: 'md',
      points: [
        { x: 240, y: 480 },
        { x: 330, y: 480 },
      ],
    },
    {
      color: '#f97316',
      size: 'md',
      points: [
        { x: 670, y: 480 },
        { x: 760, y: 480 },
      ],
    },
  ],
  // Ev
  [
    {
      color: '#3b82f6',
      size: 'md',
      points: [
        { x: 300, y: 450 },
        { x: 700, y: 450 },
        { x: 700, y: 800 },
        { x: 300, y: 800 },
        { x: 300, y: 450 },
      ],
    },
    {
      color: '#ef4444',
      size: 'lg',
      points: [
        { x: 260, y: 460 },
        { x: 500, y: 220 },
        { x: 740, y: 460 },
      ],
    },
    {
      color: '#111827',
      size: 'md',
      points: [
        { x: 450, y: 800 },
        { x: 450, y: 620 },
        { x: 550, y: 620 },
        { x: 550, y: 800 },
      ],
    },
  ],
  // Gülen yüz
  [
    { color: '#eab308', size: 'lg', points: circlePoints(500, 500, 220) },
    {
      color: '#111827',
      size: 'lg',
      points: [
        { x: 420, y: 430 },
        { x: 425, y: 435 },
      ],
    },
    {
      color: '#111827',
      size: 'lg',
      points: [
        { x: 580, y: 430 },
        { x: 585, y: 435 },
      ],
    },
    {
      color: '#111827',
      size: 'md',
      points: [
        { x: 400, y: 560 },
        { x: 460, y: 620 },
        { x: 540, y: 620 },
        { x: 600, y: 560 },
      ],
    },
  ],
  // Ağaç
  [
    {
      color: '#f97316',
      size: 'lg',
      points: [
        { x: 470, y: 820 },
        { x: 470, y: 520 },
        { x: 530, y: 520 },
        { x: 530, y: 820 },
      ],
    },
    { color: '#22c55e', size: 'lg', points: circlePoints(500, 380, 170) },
    {
      color: '#ef4444',
      size: 'md',
      points: [
        { x: 440, y: 360 },
        { x: 445, y: 365 },
      ],
    },
    {
      color: '#ef4444',
      size: 'md',
      points: [
        { x: 555, y: 410 },
        { x: 560, y: 415 },
      ],
    },
  ],
  // Tekne
  [
    {
      color: '#3b82f6',
      size: 'md',
      points: [
        { x: 140, y: 740 },
        { x: 320, y: 710 },
        { x: 500, y: 750 },
        { x: 680, y: 710 },
        { x: 860, y: 740 },
      ],
    },
    {
      color: '#111827',
      size: 'lg',
      points: [
        { x: 280, y: 620 },
        { x: 720, y: 620 },
        { x: 650, y: 710 },
        { x: 350, y: 710 },
        { x: 280, y: 620 },
      ],
    },
    {
      color: '#ef4444',
      size: 'md',
      points: [
        { x: 500, y: 610 },
        { x: 500, y: 270 },
        { x: 660, y: 550 },
        { x: 500, y: 550 },
      ],
    },
  ],
];
