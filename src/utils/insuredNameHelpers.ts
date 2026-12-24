import type { ClaimNotificationFormData } from '../types/claim.ts';

const ETHIOPIC_CHAR_RE = /[\u1200-\u137F\u1380-\u139F\u2D80-\u2DDF]/;

export function containsEthiopicScript(value?: string | null): boolean {
  if (!value) return false;
  return ETHIOPIC_CHAR_RE.test(value);
}

export interface NormalizedInsuredNames {
  insuredName: string;
  insuredNameEnglish: string;
  insuredNameAmharic: string;
}

export function normalizeInsuredNamesInput(input?: {
  insuredName?: string | null;
  insuredNameEnglish?: string | null;
  insuredNameAmharic?: string | null;
}): NormalizedInsuredNames {
  const rawLegacy = String(input?.insuredName ?? '').trim().slice(0, 160);
  let english = String(input?.insuredNameEnglish ?? '').trim().slice(0, 160);
  let amharic = String(input?.insuredNameAmharic ?? '').trim().slice(0, 160);

  if (rawLegacy) {
    if (containsEthiopicScript(rawLegacy)) {
      if (!amharic) amharic = rawLegacy;
    } else if (!english) {
      english = rawLegacy;
    }
  }

  const insuredName = english || amharic || rawLegacy;
  return {
    insuredName,
    insuredNameEnglish: english,
    insuredNameAmharic: amharic,
  };
}

export interface ResolvedInsuredNames {
  english: string;
  amharic: string;
  primary: string;
  bilingual: string;
  amharicFirst: string;
  englishFirst: string;
  missingEnglish: boolean;
  missingAmharic: boolean;
}

export function resolveInsuredNames(
  form?: Partial<
    Pick<
      ClaimNotificationFormData,
      'insuredName' | 'insuredNameEnglish' | 'insuredNameAmharic'
    >
  > | null
): ResolvedInsuredNames {
  const normalized = normalizeInsuredNamesInput(form || undefined);
  const english = normalized.insuredNameEnglish;
  const amharic = normalized.insuredNameAmharic;
  const primary = normalized.insuredName;

  const bilingual =
    english && amharic && english !== amharic
      ? `${english} / ${amharic}`
      : english || amharic || primary;

  return {
    english,
    amharic,
    primary,
    bilingual,
    amharicFirst: amharic || english || primary,
    englishFirst: english || amharic || primary,
    missingEnglish: Boolean(amharic && !english),
    missingAmharic: Boolean(english && !amharic),
  };
}
