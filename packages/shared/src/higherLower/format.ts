import type { HigherLowerCategoryMeta } from './types';

function formatTrInt(value: number): string {
  const rounded = Math.round(value);
  const abs = Math.abs(rounded);
  const parts = abs.toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return rounded < 0 ? `-${parts}` : parts;
}

function formatTrDecimal(value: number, maxDecimals = 1): string {
  const fixed = value.toFixed(maxDecimals);
  const [intPart, decPart] = fixed.split('.');
  const formattedInt = intPart!.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  if (!decPart || /^0+$/.test(decPart)) {
    return formattedInt;
  }
  return `${formattedInt},${decPart.replace(/0+$/, '')}`;
}

export function formatHigherLowerValue(
  value: number,
  meta: Pick<HigherLowerCategoryMeta, 'formatStyle' | 'unit'>,
): string {
  const unitSuffix = meta.unit ? ` ${meta.unit}` : '';

  switch (meta.formatStyle) {
    case 'year':
      return String(Math.round(value));

    case 'imdb':
      return `${value.toFixed(1).replace('.', ',')} / 10`;

    case 'duration-sec': {
      const totalSec = Math.max(0, Math.round(value));
      const min = Math.floor(totalSec / 60);
      const sec = totalSec % 60;
      return `${min} dk ${sec.toString().padStart(2, '0')} sn`;
    }

    case 'currency-usd':
      return `$${formatTrInt(value)}`;

    case 'currency-millions-usd': {
      if (value >= 1_000) {
        return `$${formatTrDecimal(value / 1_000, 2)} milyar`;
      }
      return `$${formatTrInt(value)} milyon`;
    }

    case 'decimal1':
      return `${formatTrDecimal(value, 1)}${unitSuffix}`;

    case 'compact': {
      if (value >= 1_000_000_000) {
        return `${formatTrDecimal(value / 1_000_000_000, 2)} milyar${unitSuffix}`;
      }
      if (value >= 1_000_000) {
        return `${formatTrDecimal(value / 1_000_000, 1)} milyon${unitSuffix}`;
      }
      if (value >= 10_000) {
        return `${formatTrInt(value)}${unitSuffix}`;
      }
      return `${formatTrDecimal(value, 1)}${unitSuffix}`;
    }

    case 'integer':
    default:
      return `${formatTrInt(value)}${unitSuffix}`;
  }
}
