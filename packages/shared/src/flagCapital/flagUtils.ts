const REGIONAL_INDICATOR_A = 0x1f1e6;
const REGIONAL_INDICATOR_Z = 0x1f1ff;

/**
 * İki bölgesel gösterge harfinden oluşan bayrak emojisini (ör. "🇹🇷")
 * küçük harfli 2 harfli ISO-3166-1 alpha-2 koduna (ör. "tr") çevirir.
 */
export function flagEmojiToIsoCode(value: string | undefined | null): string | null {
  if (!value) {
    return null;
  }
  const chars = Array.from(value.trim());
  if (chars.length !== 2) {
    return null;
  }
  const first = chars[0]!.codePointAt(0);
  const second = chars[1]!.codePointAt(0);
  if (
    first === undefined ||
    second === undefined ||
    first < REGIONAL_INDICATOR_A ||
    first > REGIONAL_INDICATOR_Z ||
    second < REGIONAL_INDICATOR_A ||
    second > REGIONAL_INDICATOR_Z
  ) {
    return null;
  }
  const c1 = String.fromCharCode(97 + (first - REGIONAL_INDICATOR_A));
  const c2 = String.fromCharCode(97 + (second - REGIONAL_INDICATOR_A));
  return `${c1}${c2}`;
}
