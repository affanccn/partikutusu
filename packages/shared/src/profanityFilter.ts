import { normalizeTurkishText } from './textUtils';

// ASCII-katlanmış Türkçe küfür / hakaret kelime kökleri (tam kelime sınırı eşleşmesiyle)
const BLOCKED_WORDS = [
  'amk',
  'aq',
  'amcik',
  'amq',
  'ananisikeyim',
  'gerizekali',
  'gotveren',
  'ibne',
  'kahpe',
  'kaltak',
  'kavat',
  'orospu',
  'pezevenk',
  'pic',
  'pust',
  'siktir',
  'sikik',
  'sikeyim',
  'yarrak',
  'yavsak',
] as const;

const BLOCKED_WORD_SET = new Set<string>(BLOCKED_WORDS);

function tokenizeAsciiWords(raw: string): string[] {
  const normalized = normalizeTurkishText(raw);
  if (!normalized) {
    return [];
  }
  return normalized
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .split(/\s+/)
    .filter((token) => token.length > 0);
}

/**
 * Verilen metinde kelime sınırı bazlı uygunsuz/küfürlü içerik olup olmadığını kontrol eder.
 */
export function containsProfanity(raw: string): boolean {
  const tokens = tokenizeAsciiWords(raw);
  return tokens.some((token) => BLOCKED_WORD_SET.has(token));
}

/**
 * Metindeki uygunsuz kelimeleri yıldızlayarak maskeler.
 */
export function maskProfanity(raw: string): string {
  return raw
    .split(/(\s+)/)
    .map((part) => {
      if (/^\s+$/.test(part)) {
        return part;
      }
      const tokens = tokenizeAsciiWords(part);
      if (tokens.some((token) => BLOCKED_WORD_SET.has(token))) {
        return '*'.repeat(Math.max(3, Math.min(part.length, 8)));
      }
      return part;
    })
    .join('');
}
