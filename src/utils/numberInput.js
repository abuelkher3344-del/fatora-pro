/**
 * Bulletproof numeric & decimal normalization for Arabic/English accounting inputs.
 * - Converts Arabic-Indic (٠-٩) and Extended Arabic-Indic (۰-۹) digits to Western (0-9).
 * - Converts Arabic decimal separator (٫) and comma (,) to dot (.).
 * - Never resets partial decimal input like "0.", "15.", or ".5" to 0 while typing.
 */

const ARABIC_INDIC = '٠١٢٣٤٥٦٧٨٩';
const EXTENDED_ARABIC_INDIC = '۰۱۲۳۴۵۶۷۸۹';

export function toEnglishDigits(raw) {
  if (raw === null || raw === undefined) return '';
  return String(raw)
    .replace(/[٠-٩]/g, (ch) => String(ARABIC_INDIC.indexOf(ch)))
    .replace(/[۰-۹]/g, (ch) => String(EXTENDED_ARABIC_INDIC.indexOf(ch)))
    .replace(/[٫,،]/g, '.');
}

/**
 * Sanitizes raw user typing in a numeric field while preserving partial decimal states
 * (e.g., "", "0.", "15.", ".25", "2608.70").
 */
export function sanitizeDecimalInput(raw, { allowNegative = false, maxDecimals = 6 } = {}) {
  let s = toEnglishDigits(raw).trim();
  if (!s) return '';

  const isNeg = allowNegative && s.startsWith('-');
  s = s.replace(/[^0-9.]/g, '');

  // Keep only the first decimal point
  const firstDot = s.indexOf('.');
  if (firstDot !== -1) {
    const intPart = s.slice(0, firstDot);
    let decPart = s.slice(firstDot + 1).replace(/\./g, '');
    if (typeof maxDecimals === 'number' && maxDecimals >= 0) {
      decPart = decPart.slice(0, maxDecimals);
    }
    s = `${intPart}.${decPart}`;
  }

  return isNeg ? `-${s}` : s;
}

/**
 * Safely parses any localized numeric string/number into a finite JS number.
 */
export function parseDecimal(raw, fallback = 0) {
  if (typeof raw === 'number') {
    return Number.isFinite(raw) ? raw : fallback;
  }
  const s = sanitizeDecimalInput(raw, { allowNegative: true, maxDecimals: 8 });
  if (!s || s === '.' || s === '-' || s === '-.') return fallback;
  const n = Number(s);
  return Number.isFinite(n) ? n : fallback;
}

/**
 * Rounds a number accurately to `decimals` places using Number.EPSILON to prevent binary drift.
 */
export function roundExact(value, decimals = 2) {
  const num = parseDecimal(value, 0);
  const factor = Math.pow(10, decimals);
  return Math.round((num + (num >= 0 ? Number.EPSILON : -Number.EPSILON)) * factor) / factor;
}
