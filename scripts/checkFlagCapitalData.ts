import fs from 'node:fs';
import path from 'node:path';
import {
  FLAG_CAPITAL_CONTINENTS,
  FLAG_CAPITAL_COUNTRIES,
  flagEmojiToIsoCode,
} from '@parti/shared/flag-capital';
import { HIGHER_LOWER_ALL_ITEMS } from '@parti/shared/higher-lower/all';
import { HIGHER_LOWER_CATEGORIES_META } from '@parti/shared';

const ROOT_DIR = path.resolve(import.meta.dirname, '..');
const PUBLIC_FLAGS_DIR = path.join(ROOT_DIR, 'apps', 'web', 'public', 'flags');
const VALID_CONTINENTS = new Set<string>(FLAG_CAPITAL_CONTINENTS);
const TURKISH_NAME_PATTERN = /^[A-Za-zÇçĞğİıÖöŞşÜüÂâÎîÛû\s.,'\-()]+$/;

const errors: string[] = [];

const seenIds = new Set<string>();
const seenIso = new Set<string>();
const seenNames = new Set<string>();
const allIso = new Set(FLAG_CAPITAL_COUNTRIES.map((c) => c.isoCode));

for (const country of FLAG_CAPITAL_COUNTRIES) {
  if (seenIds.has(country.id)) {
    errors.push(`Tekrarlanan ülke id: ${country.id}`);
  }
  seenIds.add(country.id);

  if (!/^[a-z]{2}$/.test(country.isoCode)) {
    errors.push(`Geçersiz ISO kodu (${country.id}): ${country.isoCode}`);
  }
  if (seenIso.has(country.isoCode)) {
    errors.push(`Tekrarlanan ISO kodu: ${country.isoCode}`);
  }
  seenIso.add(country.isoCode);

  const normalizedName = country.name.trim().toLocaleLowerCase('tr-TR');
  if (seenNames.has(normalizedName)) {
    errors.push(`Tekrarlanan ülke adı: ${country.name}`);
  }
  seenNames.add(normalizedName);

  if (!TURKISH_NAME_PATTERN.test(country.name)) {
    errors.push(`Geçersiz karakter içeren ülke adı (${country.id}): ${country.name}`);
  }

  if (country.capital !== null) {
    if (country.capital.trim().length < 2 || !TURKISH_NAME_PATTERN.test(country.capital)) {
      errors.push(`Geçersiz başkent adı (${country.id}): ${country.capital}`);
    }
  }

  if (!VALID_CONTINENTS.has(country.continent)) {
    errors.push(`Geçersiz kıta (${country.id}): ${country.continent}`);
  }

  const svgPath = path.join(PUBLIC_FLAGS_DIR, `${country.isoCode}.svg`);
  if (!fs.existsSync(svgPath)) {
    errors.push(`Eksik bayrak SVG dosyası: apps/web/public/flags/${country.isoCode}.svg`);
  }

  for (const sim of country.similarFlags) {
    if (sim === country.isoCode) {
      errors.push(`Ülke kendi kendisini similarFlags içinde gösteriyor: ${country.id}`);
    }
    if (!allIso.has(sim)) {
      errors.push(`Tanımsız similarFlags hedefi (${country.id}): ${sim}`);
    }
  }
}

// Yüksek mi Düşük mü? verilerinde geçen tüm bayrak emojilerinin SVG karşılıklarını doğrula
const higherLowerIsos = new Set<string>();
for (const meta of HIGHER_LOWER_CATEGORIES_META) {
  const iso = flagEmojiToIsoCode(meta.emoji);
  if (iso) higherLowerIsos.add(iso);
}
for (const items of Object.values(HIGHER_LOWER_ALL_ITEMS)) {
  for (const item of items) {
    const isoFlag = flagEmojiToIsoCode(item.flag);
    if (isoFlag) higherLowerIsos.add(isoFlag);
    const isoEmoji = flagEmojiToIsoCode(item.emoji);
    if (isoEmoji) higherLowerIsos.add(isoEmoji);
  }
}
for (const iso of higherLowerIsos) {
  const svgPath = path.join(PUBLIC_FLAGS_DIR, `${iso}.svg`);
  if (!fs.existsSync(svgPath)) {
    errors.push(`Higher/Lower bayrak SVG dosyası eksik: apps/web/public/flags/${iso}.svg`);
  }
}

if (errors.length > 0) {
  console.error(`[data:check:flags] ${errors.length} hata bulundu:`);
  for (const err of errors) {
    console.error(`  - ${err}`);
  }
  process.exit(1);
}

const withCapitalCount = FLAG_CAPITAL_COUNTRIES.filter((c) => c.capital !== null).length;
const byContinent = Object.fromEntries(
  FLAG_CAPITAL_CONTINENTS.map((cont) => [
    cont,
    FLAG_CAPITAL_COUNTRIES.filter((c) => c.continent === cont).length,
  ]),
);

console.log(
  `[data:check:flags] OK — ${FLAG_CAPITAL_COUNTRIES.length} ülke (${withCapitalCount} başkentli), kıtalar: ${JSON.stringify(byContinent)}, Higher/Lower bayrak SVG: ${higherLowerIsos.size} doğrulandı.`,
);
