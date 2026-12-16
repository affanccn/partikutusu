export const WHO_AM_I_CATEGORIES = [
  'Ünlü & Tarihi',
  'Kurgusal Karakter',
  'Meslek & Hayvan',
  'Günlük Nesne',
] as const;

export type WhoAmICategory = (typeof WHO_AM_I_CATEGORIES)[number];

export interface WhoAmICharacter {
  readonly id: string;
  readonly name: string;
  readonly aliases?: readonly string[];
  readonly category: WhoAmICategory;
}

export const WHO_AM_I_CHARACTERS: readonly WhoAmICharacter[] = [
  // Ünlü & Tarihi (15)
  {
    id: 'wai-01',
    name: 'Mustafa Kemal Atatürk',
    aliases: ['Atatürk', 'Kemal Atatürk'],
    category: 'Ünlü & Tarihi',
  },
  { id: 'wai-02', name: 'Barış Manço', aliases: ['Manço'], category: 'Ünlü & Tarihi' },
  {
    id: 'wai-03',
    name: 'Kemal Sunal',
    aliases: ['İnek Şaban', 'Şaban'],
    category: 'Ünlü & Tarihi',
  },
  { id: 'wai-04', name: 'Tarkan', category: 'Ünlü & Tarihi' },
  { id: 'wai-05', name: 'Sezen Aksu', category: 'Ünlü & Tarihi' },
  { id: 'wai-06', name: 'Mimar Sinan', category: 'Ünlü & Tarihi' },
  {
    id: 'wai-07',
    name: 'Albert Einstein',
    aliases: ['Einstein'],
    category: 'Ünlü & Tarihi',
  },
  {
    id: 'wai-08',
    name: 'Leonardo da Vinci',
    aliases: ['Da Vinci'],
    category: 'Ünlü & Tarihi',
  },
  {
    id: 'wai-09',
    name: 'Cristiano Ronaldo',
    aliases: ['Ronaldo'],
    category: 'Ünlü & Tarihi',
  },
  {
    id: 'wai-10',
    name: 'Lionel Messi',
    aliases: ['Messi'],
    category: 'Ünlü & Tarihi',
  },
  {
    id: 'wai-11',
    name: 'Cem Yılmaz',
    category: 'Ünlü & Tarihi',
  },
  {
    id: 'wai-12',
    name: 'Haluk Bilginer',
    category: 'Ünlü & Tarihi',
  },
  {
    id: 'wai-13',
    name: 'Kleopatra',
    aliases: ['Cleopatra'],
    category: 'Ünlü & Tarihi',
  },
  {
    id: 'wai-14',
    name: 'Nikola Tesla',
    aliases: ['Tesla'],
    category: 'Ünlü & Tarihi',
  },
  {
    id: 'wai-15',
    name: 'Müslüm Gürses',
    aliases: ['Müslüm Baba'],
    category: 'Ünlü & Tarihi',
  },

  // Kurgusal Karakter (15)
  {
    id: 'wai-16',
    name: 'Örümcek Adam',
    aliases: ['Spider-Man', 'Spiderman'],
    category: 'Kurgusal Karakter',
  },
  { id: 'wai-17', name: 'Batman', category: 'Kurgusal Karakter' },
  { id: 'wai-18', name: 'Harry Potter', category: 'Kurgusal Karakter' },
  { id: 'wai-19', name: 'Nasreddin Hoca', category: 'Kurgusal Karakter' },
  { id: 'wai-20', name: 'Keloğlan', category: 'Kurgusal Karakter' },
  { id: 'wai-21', name: 'SüngerBob', aliases: ['SpongeBob'], category: 'Kurgusal Karakter' },
  { id: 'wai-22', name: 'Shrek', category: 'Kurgusal Karakter' },
  { id: 'wai-23', name: 'Sherlock Holmes', aliases: ['Sherlock'], category: 'Kurgusal Karakter' },
  { id: 'wai-24', name: 'Darth Vader', category: 'Kurgusal Karakter' },
  { id: 'wai-25', name: 'Mario', aliases: ['Süper Mario'], category: 'Kurgusal Karakter' },
  { id: 'wai-26', name: 'Pikachu', category: 'Kurgusal Karakter' },
  { id: 'wai-27', name: 'Pinokyo', category: 'Kurgusal Karakter' },
  { id: 'wai-28', name: 'Gandalf', category: 'Kurgusal Karakter' },
  { id: 'wai-29', name: 'Polat Alemdar', category: 'Kurgusal Karakter' },
  { id: 'wai-30', name: 'Elsa', category: 'Kurgusal Karakter' },

  // Meslek & Hayvan (15)
  { id: 'wai-31', name: 'Astronot', category: 'Meslek & Hayvan' },
  { id: 'wai-32', name: 'İtfaiyeci', category: 'Meslek & Hayvan' },
  { id: 'wai-33', name: 'Aşçı', aliases: ['Şef'], category: 'Meslek & Hayvan' },
  { id: 'wai-34', name: 'Korsan', category: 'Meslek & Hayvan' },
  { id: 'wai-35', name: 'Doktor', category: 'Meslek & Hayvan' },
  { id: 'wai-36', name: 'Dedektif', category: 'Meslek & Hayvan' },
  { id: 'wai-37', name: 'Penguen', category: 'Meslek & Hayvan' },
  { id: 'wai-38', name: 'Zürafa', category: 'Meslek & Hayvan' },
  { id: 'wai-39', name: 'Ahtapot', category: 'Meslek & Hayvan' },
  { id: 'wai-40', name: 'Bukalemun', category: 'Meslek & Hayvan' },
  { id: 'wai-41', name: 'Flamingo', category: 'Meslek & Hayvan' },
  { id: 'wai-42', name: 'Kaplumbağa', category: 'Meslek & Hayvan' },
  { id: 'wai-43', name: 'Pilot', category: 'Meslek & Hayvan' },
  { id: 'wai-44', name: 'Berber', aliases: ['Kuaför'], category: 'Meslek & Hayvan' },
  { id: 'wai-45', name: 'Kanguru', category: 'Meslek & Hayvan' },

  // Günlük Nesne (15)
  { id: 'wai-46', name: 'Çaydanlık', category: 'Günlük Nesne' },
  { id: 'wai-47', name: 'Şemsiye', category: 'Günlük Nesne' },
  { id: 'wai-48', name: 'Pusula', category: 'Günlük Nesne' },
  { id: 'wai-49', name: 'Çalar Saat', category: 'Günlük Nesne' },
  { id: 'wai-50', name: 'Mikrodalga', aliases: ['Mikrodalga Fırın'], category: 'Günlük Nesne' },
  { id: 'wai-51', name: 'Gitar', category: 'Günlük Nesne' },
  { id: 'wai-52', name: 'Buzdolabı', category: 'Günlük Nesne' },
  { id: 'wai-53', name: 'Süpürge', aliases: ['Elektrik Süpürgesi'], category: 'Günlük Nesne' },
  { id: 'wai-54', name: 'Kulaklık', category: 'Günlük Nesne' },
  { id: 'wai-55', name: 'Gözlük', category: 'Günlük Nesne' },
  { id: 'wai-56', name: 'Tost Makinesi', category: 'Günlük Nesne' },
  { id: 'wai-57', name: 'Ayna', category: 'Günlük Nesne' },
  { id: 'wai-58', name: 'Termos', category: 'Günlük Nesne' },
  { id: 'wai-59', name: 'Merdiven', category: 'Günlük Nesne' },
  { id: 'wai-60', name: 'Fotoğraf Makinesi', aliases: ['Kamera'], category: 'Günlük Nesne' },
];
