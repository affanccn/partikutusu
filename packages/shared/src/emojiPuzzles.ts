export type EmojiPuzzleCategory = 'Film' | 'Dizi' | 'Şarkı' | 'Atasözü';

export interface EmojiPuzzle {
  readonly id: string;
  readonly emojis: string;
  readonly category: EmojiPuzzleCategory;
  readonly answer: string;
  readonly acceptedAnswers?: readonly string[];
}

export const EMOJI_PUZZLES: readonly EmojiPuzzle[] = [
  // Film (10 adet)
  { id: 'ep-01', emojis: '🚢🧊💔', category: 'Film', answer: 'Titanic' },
  { id: 'ep-02', emojis: '🦁👑🌅', category: 'Film', answer: 'Aslan Kral' },
  { id: 'ep-03', emojis: '🧙‍♂️💍🌋', category: 'Film', answer: 'Yüzüklerin Efendisi' },
  { id: 'ep-04', emojis: '🕷️🧑🏙️', category: 'Film', answer: 'Örümcek Adam' },
  { id: 'ep-05', emojis: '🐠🔍🌊', category: 'Film', answer: 'Kayıp Balık Nemo' },
  { id: 'ep-06', emojis: '🎈🏠👴', category: 'Film', answer: 'Yukarı Bak' },
  { id: 'ep-07', emojis: '🕶️💊🟢', category: 'Film', answer: 'Matrix' },
  { id: 'ep-08', emojis: '🦖🌴🚙', category: 'Film', answer: 'Jurassic Park' },
  { id: 'ep-09', emojis: '🛸👽🌌', category: 'Film', answer: 'GORA' },
  { id: 'ep-10', emojis: '❄️👸⛄', category: 'Film', answer: 'Karlar Ülkesi' },

  // Dizi (10 adet)
  { id: 'ep-11', emojis: '☕🛋️👫', category: 'Dizi', answer: 'Friends' },
  { id: 'ep-12', emojis: '🧪🚐💎', category: 'Dizi', answer: 'Breaking Bad' },
  { id: 'ep-13', emojis: '🎭🏦💰', category: 'Dizi', answer: 'La Casa de Papel' },
  { id: 'ep-14', emojis: '🐉👑❄️', category: 'Dizi', answer: 'Game of Thrones' },
  { id: 'ep-15', emojis: '🚲🔦👾', category: 'Dizi', answer: 'Stranger Things' },
  { id: 'ep-16', emojis: '🔴🟢🦑', category: 'Dizi', answer: 'Squid Game' },
  { id: 'ep-17', emojis: '🕵️‍♂️🔍🇬🇧', category: 'Dizi', answer: 'Sherlock' },
  {
    id: 'ep-18',
    emojis: '💍🎻🏠',
    category: 'Dizi',
    answer: 'Aşk-ı Memnu',
    acceptedAnswers: ['aski memnu'],
  },
  { id: 'ep-19', emojis: '☕🕌🚐', category: 'Dizi', answer: 'Leyla ile Mecnun' },
  {
    id: 'ep-20',
    emojis: '🔪🕵️‍♂️🇹🇷',
    category: 'Dizi',
    answer: 'Behzat Ç',
    acceptedAnswers: ['behzat c', 'behzat ç.'],
  },

  // Şarkı (10 adet)
  { id: 'ep-21', emojis: '💋🍒💃', category: 'Şarkı', answer: 'Şımarık' },
  { id: 'ep-22', emojis: '🐺🌙🎸', category: 'Şarkı', answer: 'Kuzu Kuzu' },
  { id: 'ep-23', emojis: '🌞🌻🎶', category: 'Şarkı', answer: 'Sarı Çizmeli Mehmet Ağa' },
  { id: 'ep-24', emojis: '🌧️☔💔', category: 'Şarkı', answer: 'Yağmur' },
  { id: 'ep-25', emojis: '⛵🌊🐟', category: 'Şarkı', answer: 'Mavi Boncuk' },
  { id: 'ep-26', emojis: '🎂🎈🎉', category: 'Şarkı', answer: 'İyi Ki Doğdun' },
  { id: 'ep-27', emojis: '👑💃🪩', category: 'Şarkı', answer: 'Dancing Queen' },
  { id: 'ep-28', emojis: '🔥❤️‍🔥🎤', category: 'Şarkı', answer: 'Ateşe Düştüm' },
  { id: 'ep-29', emojis: '🚂🛤️🎶', category: 'Şarkı', answer: 'Kara Tren' },
  { id: 'ep-30', emojis: '🌹💔😢', category: 'Şarkı', answer: 'Gülümse' },

  // Atasözü (10 adet)
  { id: 'ep-31', emojis: '💧💧🌊', category: 'Atasözü', answer: 'Damlaya damlaya göl olur' },
  { id: 'ep-32', emojis: '🌹🪡😔', category: 'Atasözü', answer: 'Dikensiz gül olmaz' },
  {
    id: 'ep-33',
    emojis: '🐦✋🌲',
    category: 'Atasözü',
    answer: 'Bir elin nesi var iki elin sesi var',
  },
  { id: 'ep-34', emojis: '🦁🛌🕳️', category: 'Atasözü', answer: 'Aslan yattığı yerden belli olur' },
  { id: 'ep-35', emojis: '🍇👀⚫', category: 'Atasözü', answer: 'Üzüm üzüme baka baka kararır' },
  {
    id: 'ep-36',
    emojis: '🔥💨❌',
    category: 'Atasözü',
    answer: 'Ateş olmayan yerden duman çıkmaz',
  },
  { id: 'ep-37', emojis: '🐎🎁🦷', category: 'Atasözü', answer: 'Beleş atın dişine bakılmaz' },
  { id: 'ep-38', emojis: '❄️🐺🌫️', category: 'Atasözü', answer: 'Kurt dumanlı havayı sever' },
  { id: 'ep-39', emojis: '🗣️🥈🤫🥇', category: 'Atasözü', answer: 'Söz gümüşse sükut altındır' },
  { id: 'ep-40', emojis: '⏰🐦🪱', category: 'Atasözü', answer: 'Erken kalkan yol alır' },
];
