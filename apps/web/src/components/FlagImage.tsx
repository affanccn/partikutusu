'use client';

import { flagEmojiToIsoCode } from '@parti/shared';
import Image from 'next/image';

export interface FlagImageProps {
  /** Küçük harfli 2 harfli ISO-3166-1 alpha-2 ülke kodu (ör. "tr", "de") */
  isoCode: string;
  /** Soru bayrağıysa ülke adını SIZDIRMAMAK için true bırakılır */
  hideCountryName?: boolean;
  /** Bilgilendirici gösterimlerde kullanılacak ülke adı */
  countryName?: string;
  width?: number;
  height?: number;
  priority?: boolean;
  className?: string;
}

/**
 * Self-hosted MIT lisanslı SVG bayrak bileşeni (`/flags/<iso>.svg`).
 * Windows tarayıcılarında "TR" harf olarak görünen bayrak emojisi sorununu çözer.
 * Açık genişlik/yükseklik ile sıfır CLS garanti eder.
 */
export function FlagImage({
  isoCode,
  hideCountryName = false,
  countryName,
  width = 160,
  height = 120,
  priority = false,
  className = '',
}: FlagImageProps) {
  const safeCode = isoCode
    .trim()
    .toLowerCase()
    .replace(/[^a-z]/g, '')
    .slice(0, 2);
  const altText = hideCountryName
    ? 'Bir ülkenin bayrağı'
    : countryName
      ? `${countryName} bayrağı`
      : 'Ülke bayrağı';

  return (
    <Image
      src={`/flags/${safeCode}.svg`}
      alt={altText}
      width={width}
      height={height}
      priority={priority}
      unoptimized
      decoding="async"
      className={`aspect-[4/3] rounded-lg border border-white/15 object-cover shadow-md ${className}`}
    />
  );
}

/**
 * Değer iki harfli bayrak emojisi (ör. "🇹🇷") ise self-hosted `FlagImage` olarak,
 * değilse normal emoji/metin olarak render eder.
 */
export function FlagOrEmoji({
  value,
  countryName,
  width = 36,
  height = 27,
  className = '',
  decorative = true,
}: {
  value?: string | null;
  countryName?: string;
  width?: number;
  height?: number;
  className?: string;
  decorative?: boolean;
}) {
  if (!value) {
    return null;
  }
  const iso = flagEmojiToIsoCode(value);
  if (iso) {
    return (
      <FlagImage
        isoCode={iso}
        hideCountryName={decorative && !countryName}
        countryName={countryName}
        width={width}
        height={height}
        className={className}
      />
    );
  }
  return (
    <span aria-hidden={decorative ? 'true' : undefined} className={className}>
      {value}
    </span>
  );
}
