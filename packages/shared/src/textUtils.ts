export const FORBIDDEN_TEXT_CHARS_RE =
  // eslint-disable-next-line no-control-regex
  /[\u0000-\u001F\u007F-\u009F\u200B-\u200F\u202A-\u202E\u2060-\u206F\uFEFF\u00AD]/;

const TURKISH_ASCII_MAP: Record<string, string> = {
  ç: 'c',
  ğ: 'g',
  ı: 'i',
  ö: 'o',
  ş: 's',
  ü: 'u',
};

export function normalizeTurkishText(raw: string): string {
  const collapsed = raw.trim().replace(/\s+/g, ' ');
  const edgeTrimmed = collapsed.replace(/^[\p{P}\p{S}\s]+|[\p{P}\p{S}\s]+$/gu, '');
  const lowered = edgeTrimmed.toLocaleLowerCase('tr-TR').replace(/\u0307/g, '');
  return lowered.replace(/[çğıöşü]/g, (ch) => TURKISH_ASCII_MAP[ch] ?? ch);
}

export function normalizeCompactTurkishText(raw: string): string {
  return normalizeTurkishText(raw).replace(/\s+/g, '');
}

/**
 * Kelime Zinciri başlangıç harfi havuzu (26 harf: ğ, j, ı, q, w, x hariç).
 */
export const WORD_CHAIN_STARTING_LETTERS = [
  'a',
  'b',
  'c',
  'ç',
  'd',
  'e',
  'f',
  'g',
  'h',
  'i',
  'k',
  'l',
  'm',
  'n',
  'o',
  'ö',
  'p',
  'r',
  's',
  'ş',
  't',
  'u',
  'ü',
  'v',
  'y',
  'z',
] as const;

export type WordChainNormalizeResult =
  { ok: true; displayWord: string; normalizedWord: string } | { ok: false; reason: string };

/**
 * Kelime Zinciri normalizasyonu:
 * - tr-TR küçük harf dönüşümü (I -> ı, İ -> i)
 * - Şapkalı harf katlaması (â -> a, î -> i, û -> u)
 * - ASCII katlaması YAPILMAZ (ç/c, ş/s, ı/i, ö/o, ü/u, ğ/g ayrı tutulur)
 * - Sadece harflerden oluşan tek kelime (2-30 karakter) kabul edilir
 */
export function normalizeWordChainWord(raw: string): WordChainNormalizeResult {
  if (FORBIDDEN_TEXT_CHARS_RE.test(raw)) {
    return { ok: false, reason: 'Kelime geçersiz veya görünmez karakter içeremez.' };
  }

  const trimmed = raw.trim();
  if (trimmed.length < 2 || trimmed.length > 30) {
    return { ok: false, reason: 'Kelime 2 ile 30 harf arasında olmalıdır.' };
  }

  const lowered = trimmed
    .toLocaleLowerCase('tr-TR')
    .replace(/\u0307/g, '')
    .replace(/â/g, 'a')
    .replace(/î/g, 'i')
    .replace(/û/g, 'u');

  if (!/^[a-zçğıöşü]{2,30}$/.test(lowered)) {
    return {
      ok: false,
      reason: 'Kelime boşluk, rakam veya noktalama olmadan yalnızca harflerden oluşmalıdır.',
    };
  }

  if (/^ğ+$/.test(lowered)) {
    return { ok: false, reason: 'Kelime yalnızca "ğ" harfinden oluşamaz.' };
  }

  return {
    ok: true,
    displayWord: trimmed,
    normalizedWord: lowered,
  };
}

/**
 * Normalize edilmiş kelimeden bir sonraki geçerli başlangıç harfini döndürür.
 * Sondaki 'ğ' harfleri atlanarak 'ğ' olmayan son harf alınır.
 */
export function getNextRequiredLetter(normalizedWord: string): string {
  for (let i = normalizedWord.length - 1; i >= 0; i -= 1) {
    const ch = normalizedWord[i]!;
    if (ch !== 'ğ') {
      return ch;
    }
  }
  return normalizedWord[0] ?? 'a';
}
