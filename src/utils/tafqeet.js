/**
 * Precision Arabic & English Currency Tafqeet (Number-to-Words) Engine
 * Supports SAR, EGP, AED, KWD, QAR, USD, EUR with accurate Arabic grammar.
 */

const CURRENCY_TAFQEET = {
  SAR: {
    ar: { s: 'ريال سعودي', d: 'ريالان سعوديان', p: 'ريالات سعودية', acc: 'ريالاً سعودياً', fs: 'هللة', fd: 'هللتان', fp: 'هللات', facc: 'هللة' },
    en: { main: 'Saudi Riyal', mainP: 'Saudi Riyals', sub: 'Halala', subP: 'Halalas' },
  },
  EGP: {
    ar: { s: 'جنيه مصري', d: 'جنيهان مصريان', p: 'جنيهات مصرية', acc: 'جنيهاً مصرياً', fs: 'قرش', fd: 'قرشان', fp: 'قروش', facc: 'قرشاً' },
    en: { main: 'Egyptian Pound', mainP: 'Egyptian Pounds', sub: 'Piaster', subP: 'Piasters' },
  },
  AED: {
    ar: { s: 'درهم إماراتي', d: 'درهمان إماراتيان', p: 'دراهم إماراتية', acc: 'درهماً إماراتياً', fs: 'فلس', fd: 'فلسان', fp: 'فلوس', facc: 'فلساً' },
    en: { main: 'UAE Dirham', mainP: 'UAE Dirhams', sub: 'Fils', subP: 'Fils' },
  },
  KWD: {
    ar: { s: 'دينار كويتي', d: 'ديناران كويتيان', p: 'دنانير كويتية', acc: 'ديناراً كويتياً', fs: 'فلس', fd: 'فلسان', fp: 'فلوس', facc: 'فلساً' },
    en: { main: 'Kuwaiti Dinar', mainP: 'Kuwaiti Dinars', sub: 'Fils', subP: 'Fils' },
  },
  QAR: {
    ar: { s: 'ريال قطري', d: 'ريالان قطريان', p: 'ريالات قطرية', acc: 'ريالاً قطرياً', fs: 'درهم', fd: 'درهمان', fp: 'دراهم', facc: 'درهماً' },
    en: { main: 'Qatari Riyal', mainP: 'Qatari Riyals', sub: 'Dirham', subP: 'Dirhams' },
  },
  USD: {
    ar: { s: 'دولار أمريكي', d: 'دولاران أمريكيان', p: 'دولارات أمريكية', acc: 'دولاراً أمريكياً', fs: 'سنت', fd: 'سنتان', fp: 'سنتات', facc: 'سنتاً' },
    en: { main: 'US Dollar', mainP: 'US Dollars', sub: 'Cent', subP: 'Cents' },
  },
  EUR: {
    ar: { s: 'يورو', d: 'يورو', p: 'يورو', acc: 'يورو', fs: 'سنت', fd: 'سنتان', fp: 'سنتات', facc: 'سنتاً' },
    en: { main: 'Euro', mainP: 'Euros', sub: 'Cent', subP: 'Cents' },
  },
};

const AR_ONES_M = ['', 'واحد', 'اثنان', 'ثلاثة', 'أربعة', 'خمسة', 'ستة', 'سبعة', 'ثمانية', 'تسعة'];
const AR_ONES_F = ['', 'واحدة', 'اثنتان', 'ثلاث', 'أربع', 'خمس', 'ست', 'سبع', 'ثماني', 'تسع'];
const AR_TEENS_M = [
  'عشرة',
  'أحد عشر',
  'اثنا عشر',
  'ثلاثة عشر',
  'أربعة عشر',
  'خمسة عشر',
  'ستة عشر',
  'سبعة عشر',
  'ثمانية عشر',
  'تسعة عشر',
];
const AR_TEENS_F = [
  'عشر',
  'إحدى عشرة',
  'اثنتا عشرة',
  'ثلاث عشرة',
  'أربع عشرة',
  'خمس عشرة',
  'ست عشرة',
  'سبع عشرة',
  'ثماني عشرة',
  'تسع عشرة',
];
const AR_TENS = ['', 'عشرة', 'عشرون', 'ثلاثون', 'أربعون', 'خمسون', 'ستون', 'سبعون', 'ثمانون', 'تسعون'];
const AR_HUNDREDS = ['', 'مائة', 'مائتان', 'ثلاثمائة', 'أربعمائة', 'خمسمائة', 'ستمائة', 'سبعمائة', 'ثمانمائة', 'تسعمائة'];

function convertTripletAr(num, feminine = false) {
  const n = num % 1000;
  if (n === 0) return '';
  const h = Math.floor(n / 100);
  const rem = n % 100;
  const parts = [];
  if (h > 0) parts.push(AR_HUNDREDS[h]);

  if (rem > 0) {
    if (rem < 10) {
      parts.push(feminine ? AR_ONES_F[rem] : AR_ONES_M[rem]);
    } else if (rem === 10) {
      parts.push(feminine ? 'عشر' : 'عشرة');
    } else if (rem < 20) {
      parts.push(feminine ? AR_TEENS_F[rem - 10] : AR_TEENS_M[rem - 10]);
    } else {
      const ones = rem % 10;
      const tens = Math.floor(rem / 10);
      if (ones > 0) {
        parts.push(`${feminine ? AR_ONES_F[ones] : AR_ONES_M[ones]} و${AR_TENS[tens]}`);
      } else {
        parts.push(AR_TENS[tens]);
      }
    }
  }
  return parts.join(' و');
}

function convertIntegerAr(num, feminine = false) {
  const n = Math.floor(Math.abs(num));
  if (n === 0) return 'صفر';

  const millions = Math.floor(n / 1_000_000);
  const thousands = Math.floor((n % 1_000_000) / 1000);
  const rest = n % 1000;
  const parts = [];

  if (millions > 0) {
    if (millions === 1) parts.push('مليون');
    else if (millions === 2) parts.push('مليونان');
    else if (millions >= 3 && millions <= 10) parts.push(`${convertTripletAr(millions, false)} ملايين`);
    else parts.push(`${convertTripletAr(millions, false)} مليوناً`);
  }

  if (thousands > 0) {
    if (thousands === 1) parts.push('ألف');
    else if (thousands === 2) parts.push('ألفان');
    else if (thousands >= 3 && thousands <= 10) parts.push(`${convertTripletAr(thousands, false)} آلاف`);
    else parts.push(`${convertTripletAr(thousands, false)} ${rest === 0 ? 'ألف' : 'ألفاً'}`);
  }

  if (rest > 0) {
    parts.push(convertTripletAr(rest, feminine));
  }

  return parts.join(' و');
}

function pickUnitAr(n, forms, isSub = false) {
  const mod100 = n % 100;
  if (isSub) {
    if (n === 1) return forms.fs;
    if (n === 2) return forms.fd;
    if (mod100 >= 3 && mod100 <= 10) return forms.fp;
    if (mod100 >= 11 && mod100 <= 99) return forms.facc;
    return forms.fs;
  }
  if (n === 1) return forms.s;
  if (n === 2) return forms.d;
  if (mod100 >= 3 && mod100 <= 10) return forms.p;
  if (mod100 >= 11 && mod100 <= 99) return forms.acc;
  return forms.s;
}

export function tafqeetArabic(amount, currencyCode = 'SAR') {
  const safeVal = Math.max(0, Number(amount || 0));
  const rounded = Math.round(safeVal * 100) / 100;
  const intPart = Math.floor(rounded);
  const fracPart = Math.round((rounded - intPart) * 100);
  const cur = (CURRENCY_TAFQEET[currencyCode] || CURRENCY_TAFQEET.SAR).ar;
  const isFracFeminine = currencyCode === 'SAR'; // هللة مؤنثة

  if (intPart === 0 && fracPart === 0) {
    return `فقط صفر ${cur.s} لا غير`;
  }

  const segments = [];
  if (intPart > 0) {
    if (intPart === 1) segments.push(`${cur.s} واحد`);
    else if (intPart === 2) segments.push(cur.d);
    else segments.push(`${convertIntegerAr(intPart, false)} ${pickUnitAr(intPart, cur, false)}`);
  }

  if (fracPart > 0) {
    if (fracPart === 1) segments.push(`${cur.fs} واحدة`);
    else if (fracPart === 2) segments.push(cur.fd);
    else segments.push(`${convertIntegerAr(fracPart, isFracFeminine)} ${pickUnitAr(fracPart, cur, true)}`);
  }

  return `فقط ${segments.join(' و')} لا غير`;
}

// English fallback tafqeet
const EN_ONES = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen'];
const EN_TENS = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];

function convertTripletEn(n) {
  const parts = [];
  if (n >= 100) {
    parts.push(`${EN_ONES[Math.floor(n / 100)]} Hundred`);
    n %= 100;
  }
  if (n >= 20) {
    parts.push(`${EN_TENS[Math.floor(n / 10)]}${n % 10 ? '-' + EN_ONES[n % 10] : ''}`);
  } else if (n > 0) {
    parts.push(EN_ONES[n]);
  }
  return parts.join(' ');
}

function convertIntegerEn(n) {
  if (n === 0) return 'Zero';
  const parts = [];
  if (n >= 1_000_000) {
    parts.push(`${convertTripletEn(Math.floor(n / 1_000_000))} Million`);
    n %= 1_000_000;
  }
  if (n >= 1000) {
    parts.push(`${convertTripletEn(Math.floor(n / 1000))} Thousand`);
    n %= 1000;
  }
  if (n > 0) parts.push(convertTripletEn(n));
  return parts.join(' ');
}

export function tafqeetEnglish(amount, currencyCode = 'SAR') {
  const safeVal = Math.max(0, Number(amount || 0));
  const rounded = Math.round(safeVal * 100) / 100;
  const intPart = Math.floor(rounded);
  const fracPart = Math.round((rounded - intPart) * 100);
  const cur = (CURRENCY_TAFQEET[currencyCode] || CURRENCY_TAFQEET.SAR).en;

  const mainText = `${convertIntegerEn(intPart)} ${intPart === 1 ? cur.main : cur.mainP}`;
  if (fracPart > 0) {
    return `Only ${mainText} and ${convertIntegerEn(fracPart)} ${fracPart === 1 ? cur.sub : cur.subP}`;
  }
  return `Only ${mainText}`;
}

export function formatAmountInWords(amount, currencyCode = 'SAR', lang = 'ar') {
  return lang === 'ar' ? tafqeetArabic(amount, currencyCode) : tafqeetEnglish(amount, currencyCode);
}
