import {
  HIGHER_LOWER_CATEGORIES_META,
  HIGHER_LOWER_GROUPS,
  HIGHER_LOWER_MIN_ITEMS_PER_CATEGORY,
  countValidPairs,
  formatHigherLowerValue,
  higherLowerItemSchema,
  meetsCategorySeparation,
} from '@parti/shared';
import { HIGHER_LOWER_ALL_ITEMS } from '@parti/shared/higher-lower/all';

function main(): void {
  const errors: string[] = [];
  const warnings: string[] = [];

  const validGroupIds = new Set<string>(HIGHER_LOWER_GROUPS.map((g) => g.id));
  const seenCategoryIds = new Set<string>();
  const seenCategoryTitles = new Set<string>();

  if (HIGHER_LOWER_CATEGORIES_META.length < 35) {
    errors.push(
      `En az 35 kategori gerekli, mevcut: ${HIGHER_LOWER_CATEGORIES_META.length}`,
    );
  }

  const allKeys = new Set(Object.keys(HIGHER_LOWER_ALL_ITEMS));
  let totalItems = 0;
  let totalValidPairs = 0;
  let minItemCount = Number.POSITIVE_INFINITY;
  let maxItemCount = 0;

  for (const meta of HIGHER_LOWER_CATEGORIES_META) {
    if (seenCategoryIds.has(meta.id)) {
      errors.push(`Tekrar eden kategori id: ${meta.id}`);
    }
    seenCategoryIds.add(meta.id);

    const normalizedTitle = meta.title.trim().toLocaleLowerCase('tr-TR');
    if (seenCategoryTitles.has(normalizedTitle)) {
      errors.push(`Tekrar eden kategori başlığı: ${meta.title}`);
    }
    seenCategoryTitles.add(normalizedTitle);

    if (!validGroupIds.has(meta.group)) {
      errors.push(`[${meta.id}] Geçersiz grup: ${meta.group}`);
    }
    if (!meta.sourceLabel.trim()) {
      errors.push(`[${meta.id}] sourceLabel boş olamaz.`);
    }
    if (!Number.isInteger(meta.asOf) || meta.asOf < 2020 || meta.asOf > 2030) {
      errors.push(`[${meta.id}] Geçersiz asOf yılı: ${meta.asOf}`);
    }
    if (meta.minItems < HIGHER_LOWER_MIN_ITEMS_PER_CATEGORY) {
      errors.push(`[${meta.id}] minItems en az ${HIGHER_LOWER_MIN_ITEMS_PER_CATEGORY} olmalı.`);
    }
    if (meta.minRatio < 1.25 && (!meta.minDiff || meta.minDiff <= 0)) {
      errors.push(
        `[${meta.id}] minRatio >= 1.25 veya pozitif minDiff tanımlanmalıdır (mevcut: ratio=${meta.minRatio}, diff=${meta.minDiff ?? 0}).`,
      );
    }

    const items = HIGHER_LOWER_ALL_ITEMS[meta.id];
    allKeys.delete(meta.id);
    if (!items) {
      errors.push(`[${meta.id}] HIGHER_LOWER_ALL_ITEMS içinde bulunamadı.`);
      continue;
    }

    if (items.length !== meta.itemCount) {
      errors.push(
        `[${meta.id}] meta.itemCount (${meta.itemCount}) ile gerçek öğe sayısı (${items.length}) uyuşmuyor.`,
      );
    }
    if (items.length < meta.minItems) {
      errors.push(
        `[${meta.id}] Öğe sayısı (${items.length}) minimum eşiğin (${meta.minItems}) altında.`,
      );
    }

    totalItems += items.length;
    minItemCount = Math.min(minItemCount, items.length);
    maxItemCount = Math.max(maxItemCount, items.length);

    const seenItemIds = new Set<string>();
    const seenItemNames = new Set<string>();
    const valueCounts = new Map<number, number>();

    for (const item of items) {
      const parsed = higherLowerItemSchema.safeParse(item);
      if (!parsed.success) {
        errors.push(
          `[${meta.id}/${item.id}] Şema hatası: ${parsed.error.issues.map((i) => i.message).join(', ')}`,
        );
      }
      if (seenItemIds.has(item.id)) {
        errors.push(`[${meta.id}] Tekrar eden öğe id: ${item.id}`);
      }
      seenItemIds.add(item.id);

      const normName = item.name.trim().toLocaleLowerCase('tr-TR');
      if (seenItemNames.has(normName)) {
        errors.push(`[${meta.id}] Tekrar eden öğe adı: ${item.name}`);
      }
      seenItemNames.add(normName);

      valueCounts.set(item.value, (valueCounts.get(item.value) ?? 0) + 1);

      const formatted = formatHigherLowerValue(item.value, meta);
      if (!formatted || formatted.includes('NaN') || formatted.includes('undefined')) {
        errors.push(`[${meta.id}/${item.id}] Biçimlendirme hatası: "${formatted}"`);
      }

      const hasValidPartner = items.some(
        (other) => other.id !== item.id && meetsCategorySeparation(item.value, other.value, meta),
      );
      if (!hasValidPartner) {
        errors.push(
          `[${meta.id}/${item.id}] Kategori ayrım eşiğine uyan hiçbir eşleşen öğe bulunamadı.`,
        );
      }
    }

    for (const [val, count] of valueCounts.entries()) {
      if (count > 5) {
        warnings.push(`[${meta.id}] Aynı değer (${val}) ${count} öğede tekrar ediyor.`);
      }
    }

    const validPairs = countValidPairs(items, meta);
    totalValidPairs += validPairs;
    if (validPairs < 50) {
      errors.push(
        `[${meta.id}] Geçerli çift sayısı çok düşük: ${validPairs} (en az 50 olmalı).`,
      );
    }
  }

  if (allKeys.size > 0) {
    errors.push(`Metadata kaydı olmayan yetim veri dosyaları: ${Array.from(allKeys).join(', ')}`);
  }

  console.log(
    `[data:check] ${HIGHER_LOWER_CATEGORIES_META.length} kategori | ${totalItems} öğe (min ${minItemCount}, maks ${maxItemCount}) | ${totalValidPairs} geçerli çift`,
  );

  if (warnings.length > 0) {
    console.warn(`[data:check] ${warnings.length} uyarı:`);
    for (const w of warnings) {
      console.warn(`  - ${w}`);
    }
  }

  if (errors.length > 0) {
    console.error(`[data:check] ${errors.length} hata bulundu:`);
    for (const err of errors) {
      console.error(`  ✗ ${err}`);
    }
    process.exit(1);
  }

  console.log('[data:check] Tüm Yüksek mi Düşük mü? kategori verileri doğrulandı.');
}

main();
