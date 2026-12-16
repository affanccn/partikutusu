import type {
  FlagCapitalConcreteQuestionType,
  FlagCapitalCountry,
  FlagCapitalDifficulty,
  FlagCapitalOption,
  FlagCapitalQuestion,
  FlagCapitalQuestionType,
  FlagCapitalRegion,
} from './types';

export type FlagCapitalRng = () => number;

const CONCRETE_TYPES: readonly FlagCapitalConcreteQuestionType[] = [
  'flag-to-country',
  'country-to-capital',
  'capital-to-country',
  'flag-to-capital',
];

function shuffle<T>(items: readonly T[], rng: FlagCapitalRng): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = arr[i]!;
    arr[i] = arr[j]!;
    arr[j] = tmp;
  }
  return arr;
}

export function filterCountriesByRegion(
  countries: readonly FlagCapitalCountry[],
  region: FlagCapitalRegion,
): FlagCapitalCountry[] {
  if (region === 'dunya') {
    return [...countries];
  }
  return countries.filter((c) => c.continent === region);
}

function requiresCapital(qType: FlagCapitalConcreteQuestionType): boolean {
  return qType !== 'flag-to-country';
}

function resolveConcreteQuestionType(
  requested: FlagCapitalQuestionType,
  rng: FlagCapitalRng,
): FlagCapitalConcreteQuestionType {
  if (requested !== 'mixed') {
    return requested;
  }
  const idx = Math.floor(rng() * CONCRETE_TYPES.length);
  return CONCRETE_TYPES[idx] ?? 'flag-to-country';
}

function getOptionLabel(
  country: FlagCapitalCountry,
  qType: FlagCapitalConcreteQuestionType,
): string {
  if (qType === 'country-to-capital' || qType === 'flag-to-capital') {
    return country.capital ?? country.name;
  }
  return country.name;
}

function buildPromptText(
  target: FlagCapitalCountry,
  qType: FlagCapitalConcreteQuestionType,
): { promptText: string; flagIsoCode: string | null } {
  switch (qType) {
    case 'flag-to-country':
      return {
        promptText: 'Bu bayrak hangi ülkeye ait?',
        flagIsoCode: target.isoCode,
      };
    case 'country-to-capital':
      return {
        promptText: `${target.name} ülkesinin başkenti neresidir?`,
        flagIsoCode: null,
      };
    case 'capital-to-country':
      return {
        promptText: `${target.capital ?? ''} hangi ülkenin başkentidir?`,
        flagIsoCode: null,
      };
    case 'flag-to-capital':
      return {
        promptText: 'Bu bayrağa sahip ülkenin başkenti neresidir?',
        flagIsoCode: target.isoCode,
      };
  }
}

function pickDistractors(
  target: FlagCapitalCountry,
  allCountries: readonly FlagCapitalCountry[],
  regionCountries: readonly FlagCapitalCountry[],
  qType: FlagCapitalConcreteQuestionType,
  difficulty: FlagCapitalDifficulty,
  rng: FlagCapitalRng,
): FlagCapitalCountry[] {
  const needsCap = requiresCapital(qType);
  const targetLabel = getOptionLabel(target, qType);
  const isUsable = (c: FlagCapitalCountry) =>
    c.id !== target.id &&
    (!needsCap || c.capital !== null) &&
    getOptionLabel(c, qType) !== targetLabel;

  const byIso = new Map(allCountries.map((c) => [c.isoCode, c]));
  const chosen: FlagCapitalCountry[] = [];
  const chosenIds = new Set<string>([target.id]);
  const chosenLabels = new Set<string>([targetLabel]);

  const addFromPool = (pool: readonly FlagCapitalCountry[]) => {
    for (const candidate of shuffle(pool, rng)) {
      if (chosen.length >= 3) break;
      if (!isUsable(candidate)) continue;
      const lbl = getOptionLabel(candidate, qType);
      if (chosenIds.has(candidate.id) || chosenLabels.has(lbl)) continue;
      chosen.push(candidate);
      chosenIds.add(candidate.id);
      chosenLabels.add(lbl);
    }
  };

  if (difficulty === 'hard') {
    const similar = target.similarFlags
      .map((iso) => byIso.get(iso))
      .filter((c): c is FlagCapitalCountry => c !== undefined);
    addFromPool(similar);
    addFromPool(allCountries.filter((c) => c.continent === target.continent));
    addFromPool(regionCountries);
    addFromPool(allCountries);
  } else if (difficulty === 'medium') {
    addFromPool(allCountries.filter((c) => c.continent === target.continent));
    addFromPool(regionCountries);
    addFromPool(allCountries);
  } else {
    addFromPool(regionCountries.length >= 8 ? regionCountries : allCountries);
    addFromPool(allCountries);
  }

  return chosen.slice(0, 3);
}

export function generateFlagCapitalQuestion(
  allCountries: readonly FlagCapitalCountry[],
  options: {
    questionType: FlagCapitalQuestionType;
    difficulty: FlagCapitalDifficulty;
    region: FlagCapitalRegion;
    excludeCountryIds?: ReadonlySet<string>;
    rng?: FlagCapitalRng;
  },
): FlagCapitalQuestion {
  const rng = options.rng ?? Math.random;
  const qType = resolveConcreteQuestionType(options.questionType, rng);
  const needsCap = requiresCapital(qType);

  const regionPool = filterCountriesByRegion(allCountries, options.region);
  const eligibleBase = (regionPool.length >= 4 ? regionPool : allCountries).filter(
    (c) => !needsCap || c.capital !== null,
  );
  const freshPool = options.excludeCountryIds
    ? eligibleBase.filter((c) => !options.excludeCountryIds!.has(c.id))
    : eligibleBase;
  const targetPool = freshPool.length > 0 ? freshPool : eligibleBase;

  const target = targetPool[Math.floor(rng() * targetPool.length)] ?? allCountries[0]!;
  const distractors = pickDistractors(
    target,
    allCountries,
    regionPool,
    qType,
    options.difficulty,
    rng,
  );

  const shuffledEntries = shuffle([target, ...distractors], rng);
  let correctOptionId = 'opt-0';
  const correctLabel = getOptionLabel(target, qType);

  const questionOptions: FlagCapitalOption[] = shuffledEntries.map((country, idx) => {
    const id = `opt-${idx}`;
    if (country.id === target.id) {
      correctOptionId = id;
    }
    return {
      id,
      label: getOptionLabel(country, qType),
    };
  });

  const { promptText, flagIsoCode } = buildPromptText(target, qType);

  return {
    questionType: qType,
    promptText,
    flagIsoCode,
    countryId: target.id,
    countryName: target.name,
    capitalName: target.capital,
    options: questionOptions,
    correctOptionId,
    correctLabel,
  };
}

/**
 * Doğru cevap puanı: 10 taban + kalan süre oranına göre en fazla 5 hız bonusu.
 */
export function calculateFlagCapitalScore(
  isCorrect: boolean,
  remainingMs: number,
  totalDurationMs: number,
): number {
  if (!isCorrect) {
    return 0;
  }
  const safeTotal = Math.max(1, totalDurationMs);
  const ratio = Math.max(0, Math.min(1, remainingMs / safeTotal));
  const speedBonus = Math.round(ratio * 5);
  return 10 + speedBonus;
}
