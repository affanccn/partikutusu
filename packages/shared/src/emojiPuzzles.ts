export const EMOJI_PUZZLE_CATEGORIES = [
  'Film',
  'Dizi',
  'Şarkı',
  'Atasözü',
  'Yemek & Tatlı',
  'Şehir & Mekan',
  'Oyun & Spor',
  'Meslek & Kavram',
] as const;

export type EmojiPuzzleCategory = (typeof EMOJI_PUZZLE_CATEGORIES)[number];

export interface EmojiPuzzle {
  readonly id: string;
  readonly emojis: string;
  readonly category: EmojiPuzzleCategory;
  readonly answer: string;
  readonly acceptedAnswers?: readonly string[];
}

export const EMOJI_PUZZLES: readonly EmojiPuzzle[] = [
  // Film (12 adet)
  {
    id: 'ep-01',
    emojis: '🚢🧊💔',
    category: 'Film',
    answer: 'Titanic',
    acceptedAnswers: ['titanik'],
  },
  { id: 'ep-02', emojis: '🦁👑🌅', category: 'Film', answer: 'Aslan Kral' },
  { id: 'ep-03', emojis: '🧙‍♂️💍🌋', category: 'Film', answer: 'Yüzüklerin Efendisi' },
  { id: 'ep-04', emojis: '🕷️🧑🏙️', category: 'Film', answer: 'Örümcek Adam' },
  { id: 'ep-05', emojis: '🐠🔍🌊', category: 'Film', answer: 'Kayıp Balık Nemo' },
  { id: 'ep-06', emojis: '🎈🏠👴', category: 'Film', answer: 'Yukarı Bak' },
  { id: 'ep-07', emojis: '🕶️💊🟢', category: 'Film', answer: 'Matrix' },
  { id: 'ep-08', emojis: '🦖🌴🚙', category: 'Film', answer: 'Jurassic Park' },
  { id: 'ep-09', emojis: '🛸👽🌌', category: 'Film', answer: 'GORA', acceptedAnswers: ['g.o.r.a'] },
  { id: 'ep-10', emojis: '❄️👸⛄', category: 'Film', answer: 'Karlar Ülkesi' },
  { id: 'ep-11', emojis: '🚗⚡⏰', category: 'Film', answer: 'Geleceğe Dönüş' },
  { id: 'ep-12', emojis: '🦇🌃🃏', category: 'Film', answer: 'Kara Şövalye' },

  // Dizi (11 adet)
  { id: 'ep-13', emojis: '☕🛋️👫', category: 'Dizi', answer: 'Friends' },
  { id: 'ep-14', emojis: '🧪🚐💎', category: 'Dizi', answer: 'Breaking Bad' },
  { id: 'ep-15', emojis: '🎭🏦💰', category: 'Dizi', answer: 'La Casa de Papel' },
  { id: 'ep-16', emojis: '🐉👑❄️', category: 'Dizi', answer: 'Game of Thrones' },
  { id: 'ep-17', emojis: '🚲🔦👾', category: 'Dizi', answer: 'Stranger Things' },
  { id: 'ep-18', emojis: '🔴🟢🦑', category: 'Dizi', answer: 'Squid Game' },
  { id: 'ep-19', emojis: '🕵️‍♂️🔍🇬🇧', category: 'Dizi', answer: 'Sherlock' },
  {
    id: 'ep-20',
    emojis: '💍🎻🏠',
    category: 'Dizi',
    answer: 'Aşk-ı Memnu',
    acceptedAnswers: ['aski memnu'],
  },
  { id: 'ep-21', emojis: '☕🕌🚐', category: 'Dizi', answer: 'Leyla ile Mecnun' },
  {
    id: 'ep-22',
    emojis: '🔪🕵️‍♂️🇹🇷',
    category: 'Dizi',
    answer: 'Behzat Ç',
    acceptedAnswers: ['behzat c', 'behzat ç.'],
  },
  { id: 'ep-23', emojis: '🖤👧🏫🎻', category: 'Dizi', answer: 'Wednesday' },
  { id: 'ep-89', emojis: '🩺🏥💔', category: 'Dizi', answer: 'Mucize Doktor' },

  // Şarkı (11 adet)
  { id: 'ep-24', emojis: '💋🍒💃', category: 'Şarkı', answer: 'Şımarık' },
  { id: 'ep-25', emojis: '🐑🐑🎵', category: 'Şarkı', answer: 'Kuzu Kuzu' },
  { id: 'ep-26', emojis: '🟡👢👨🎶', category: 'Şarkı', answer: 'Sarı Çizmeli Mehmet Ağa' },
  { id: 'ep-27', emojis: '🌧️☔💔', category: 'Şarkı', answer: 'Yağmur' },
  { id: 'ep-28', emojis: '🔵📿💎', category: 'Şarkı', answer: 'Mavi Boncuk' },
  { id: 'ep-29', emojis: '👑💃🪩', category: 'Şarkı', answer: 'Dancing Queen' },
  { id: 'ep-30', emojis: '🔥❤️‍🔥🎤', category: 'Şarkı', answer: 'Ateşe Düştüm' },
  { id: 'ep-31', emojis: '🚂🛤️🖤', category: 'Şarkı', answer: 'Kara Tren' },
  { id: 'ep-32', emojis: '🌹🙂🎶', category: 'Şarkı', answer: 'Gülümse' },
  { id: 'ep-33', emojis: '🏙️💔😔', category: 'Şarkı', answer: 'Ağlama Yar' },
  { id: 'ep-34', emojis: '🍉☀️🏖️', category: 'Şarkı', answer: 'Yaz Yaz Yaz' },
  { id: 'ep-90', emojis: '🌙✨🛶🎶', category: 'Şarkı', answer: 'Mekanın Sahibi' },

  // Atasözü (11 adet)
  { id: 'ep-35', emojis: '💧💧🌊', category: 'Atasözü', answer: 'Damlaya damlaya göl olur' },
  { id: 'ep-36', emojis: '🌹🪡😔', category: 'Atasözü', answer: 'Dikensiz gül olmaz' },
  {
    id: 'ep-37',
    emojis: '✋➕✋🎶',
    category: 'Atasözü',
    answer: 'Bir elin nesi var iki elin sesi var',
  },
  { id: 'ep-38', emojis: '🦁🛌🕳️', category: 'Atasözü', answer: 'Aslan yattığı yerden belli olur' },
  { id: 'ep-39', emojis: '🍇👀⚫', category: 'Atasözü', answer: 'Üzüm üzüme baka baka kararır' },
  {
    id: 'ep-40',
    emojis: '🔥💨❌',
    category: 'Atasözü',
    answer: 'Ateş olmayan yerden duman çıkmaz',
  },
  { id: 'ep-41', emojis: '🐎🎁🦷', category: 'Atasözü', answer: 'Beleş atın dişine bakılmaz' },
  { id: 'ep-42', emojis: '❄️🐺🌫️', category: 'Atasözü', answer: 'Kurt dumanlı havayı sever' },
  { id: 'ep-43', emojis: '🗣️🥈🤫🥇', category: 'Atasözü', answer: 'Söz gümüşse sükut altındır' },
  { id: 'ep-44', emojis: '⏰🐦🪱', category: 'Atasözü', answer: 'Erken kalkan yol alır' },
  { id: 'ep-45', emojis: '🐜☀️🌾', category: 'Atasözü', answer: 'Ağustos böceği ile karınca' },
  { id: 'ep-91', emojis: '🪝🐟🌊', category: 'Atasözü', answer: 'Sabreden derviş muradına ermiş' },

  // Yemek & Tatlı (11 adet)
  { id: 'ep-46', emojis: '🥩🍅🌶️🔥', category: 'Yemek & Tatlı', answer: 'Adana Kebap' },
  { id: 'ep-47', emojis: '🫓🥩🍋🌿', category: 'Yemek & Tatlı', answer: 'Lahmacun' },
  { id: 'ep-48', emojis: '🍯🌰🥧', category: 'Yemek & Tatlı', answer: 'Baklava' },
  { id: 'ep-49', emojis: '🧀🍯🔥', category: 'Yemek & Tatlı', answer: 'Künefe' },
  { id: 'ep-50', emojis: '🥣🍚🥛✨', category: 'Yemek & Tatlı', answer: 'Sütlaç' },
  { id: 'ep-51', emojis: '🌶️🍋🥬🫓', category: 'Yemek & Tatlı', answer: 'Çiğ Köfte' },
  { id: 'ep-52', emojis: '🥟🧄🍅🥛', category: 'Yemek & Tatlı', answer: 'Mantı' },
  { id: 'ep-53', emojis: '🍆🥩🍅🧅', category: 'Yemek & Tatlı', answer: 'Karnıyarık' },
  { id: 'ep-54', emojis: '🥯☕🧀', category: 'Yemek & Tatlı', answer: 'Simit Kahvaltı' },
  { id: 'ep-55', emojis: '🫘🍚🥄', category: 'Yemek & Tatlı', answer: 'Kuru Fasulye Pilav' },
  { id: 'ep-56', emojis: '🥔🧈🧀🌽', category: 'Yemek & Tatlı', answer: 'Kumpir' },
  { id: 'ep-92', emojis: '🍲🧄🍋', category: 'Yemek & Tatlı', answer: 'Mercimek Çorbası' },

  // Şehir & Mekan (11 adet)
  { id: 'ep-57', emojis: '🎈🪨🌄', category: 'Şehir & Mekan', answer: 'Kapadokya' },
  { id: 'ep-58', emojis: '🤍💧⛰️', category: 'Şehir & Mekan', answer: 'Pamukkale' },
  { id: 'ep-59', emojis: '🗼🥐🎨', category: 'Şehir & Mekan', answer: 'Paris' },
  { id: 'ep-60', emojis: '🍕🏟️🛵', category: 'Şehir & Mekan', answer: 'Roma' },
  { id: 'ep-61', emojis: '🎡☎️👑', category: 'Şehir & Mekan', answer: 'Londra' },
  { id: 'ep-62', emojis: '🗽🍎🚕', category: 'Şehir & Mekan', answer: 'New York' },
  { id: 'ep-63', emojis: '🏯🍣🚅', category: 'Şehir & Mekan', answer: 'Tokyo' },
  { id: 'ep-64', emojis: '🌉🛳️🕌', category: 'Şehir & Mekan', answer: 'İstanbul' },
  { id: 'ep-65', emojis: '🐫🔺☀️', category: 'Şehir & Mekan', answer: 'Mısır Piramitleri' },
  { id: 'ep-66', emojis: '🏖️🍊☀️', category: 'Şehir & Mekan', answer: 'Antalya' },
  { id: 'ep-67', emojis: '⏰🐦🌊', category: 'Şehir & Mekan', answer: 'İzmir' },
  { id: 'ep-93', emojis: '⛰️🏰🌿', category: 'Şehir & Mekan', answer: 'Trabzon' },

  // Oyun & Spor (11 adet)
  { id: 'ep-68', emojis: '⚽🥅🏆', category: 'Oyun & Spor', answer: 'Futbol' },
  { id: 'ep-69', emojis: '🏀⛹️‍♂️🗑️', category: 'Oyun & Spor', answer: 'Basketbol' },
  { id: 'ep-70', emojis: '♟️👑🐎', category: 'Oyun & Spor', answer: 'Satranç' },
  { id: 'ep-71', emojis: '🎲🟤⚪', category: 'Oyun & Spor', answer: 'Tavla' },
  { id: 'ep-72', emojis: '🎾🟡🟩', category: 'Oyun & Spor', answer: 'Tenis' },
  { id: 'ep-73', emojis: '🧱⛏️🟩', category: 'Oyun & Spor', answer: 'Minecraft' },
  {
    id: 'ep-74',
    emojis: '🟡👻🍒',
    category: 'Oyun & Spor',
    answer: 'Pac-Man',
    acceptedAnswers: ['pacman'],
  },
  { id: 'ep-75', emojis: '🍄⭐🐢', category: 'Oyun & Spor', answer: 'Super Mario' },
  { id: 'ep-76', emojis: '🥊🔔🥋', category: 'Oyun & Spor', answer: 'Boks' },
  { id: 'ep-77', emojis: '🏊‍♂️⏱️🏅', category: 'Oyun & Spor', answer: 'Yüzme' },
  { id: 'ep-78', emojis: '🏐🖐️🏖️', category: 'Oyun & Spor', answer: 'Plaj Voleybolu' },
  { id: 'ep-94', emojis: '🎯🏹🥇', category: 'Oyun & Spor', answer: 'Okçuluk' },

  // Meslek & Kavram (10 adet)
  { id: 'ep-79', emojis: '🚀👨‍🚀🌕', category: 'Meslek & Kavram', answer: 'Astronot' },
  { id: 'ep-80', emojis: '🔥🚒💧', category: 'Meslek & Kavram', answer: 'İtfaiyeci' },
  { id: 'ep-81', emojis: '🩺💊🏥', category: 'Meslek & Kavram', answer: 'Doktor' },
  { id: 'ep-82', emojis: '⚖️👨‍⚖️🔨', category: 'Meslek & Kavram', answer: 'Hakim' },
  { id: 'ep-83', emojis: '🧠💡⏰', category: 'Meslek & Kavram', answer: 'Beyin Fırtınası' },
  { id: 'ep-84', emojis: '🌈🌧️☀️', category: 'Meslek & Kavram', answer: 'Gökkuşağı' },
  { id: 'ep-85', emojis: '🕵️‍♂️🔍🗝️', category: 'Meslek & Kavram', answer: 'Dedektif' },
  { id: 'ep-86', emojis: '✈️👩‍✈️☁️', category: 'Meslek & Kavram', answer: 'Pilot' },
  { id: 'ep-87', emojis: '📸🎬🎥', category: 'Meslek & Kavram', answer: 'Yönetmen' },
  {
    id: 'ep-88',
    emojis: '🧁👨‍🍳🔥',
    category: 'Meslek & Kavram',
    answer: 'Aşçı',
    acceptedAnswers: ['şef'],
  },
  { id: 'ep-95', emojis: '🎸🎤🎶', category: 'Meslek & Kavram', answer: 'Müzisyen' },
  { id: 'ep-96', emojis: '📐✏️🏛️', category: 'Meslek & Kavram', answer: 'Mimar' },
];
