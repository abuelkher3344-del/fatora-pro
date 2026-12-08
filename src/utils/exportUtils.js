import { formatAmountInWords } from './tafqeet.js';

export const CURRENCIES = [
  { code: 'SAR', symbolAr: 'ر.س', symbolEn: 'SAR', nameAr: 'ريال سعودي', nameEn: 'Saudi Riyal' },
  { code: 'EGP', symbolAr: 'ج.م', symbolEn: 'EGP', nameAr: 'جنيه مصري', nameEn: 'Egyptian Pound' },
  { code: 'AED', symbolAr: 'د.إ', symbolEn: 'AED', nameAr: 'درهم إماراتي', nameEn: 'UAE Dirham' },
  { code: 'KWD', symbolAr: 'د.ك', symbolEn: 'KWD', nameAr: 'دينار كويتي', nameEn: 'Kuwaiti Dinar' },
  { code: 'QAR', symbolAr: 'ر.ق', symbolEn: 'QAR', nameAr: 'ريال قطري', nameEn: 'Qatari Riyal' },
  { code: 'USD', symbolAr: '$', symbolEn: 'USD', nameAr: 'دولار أمريكي', nameEn: 'US Dollar' },
  { code: 'EUR', symbolAr: '€', symbolEn: 'EUR', nameAr: 'يورو', nameEn: 'Euro' },
];

export function formatMoney(amount, currency = 'SAR', lang = 'ar') {
  const num = Number(amount || 0);
  const formatted = num.toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  const curr = CURRENCIES.find((c) => c.code === currency) || CURRENCIES[0];
  return lang === 'ar' ? `${formatted} ${curr.symbolAr}` : `${curr.symbolEn} ${formatted}`;
}

/**
 * Formats Date & Time strictly with English/Latin digits and seconds: YYYY/MM/DD - hh:mm:ss AM/PM
 * Example: 2026/08/06 - 02:14:37 AM
 */
export function formatEnglishDateTime(dateInput) {
  const d = dateInput ? new Date(dateInput) : new Date();
  if (Number.isNaN(d.getTime())) return '';
  const dd = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const yyyy = d.getFullYear();
  let hours = d.getHours();
  const ampm = hours >= 12 ? 'PM' : 'AM';
  hours = hours % 12;
  if (hours === 0) hours = 12;
  const hh = String(hours).padStart(2, '0');
  const min = String(d.getMinutes()).padStart(2, '0');
  const sec = String(d.getSeconds()).padStart(2, '0');
  return `${yyyy}/${mm}/${dd} - ${hh}:${min}:${sec} ${ampm}`;
}

export function formatEnglishDateOnly(dateInput) {
  const d = dateInput ? new Date(dateInput) : new Date();
  if (Number.isNaN(d.getTime())) return '';
  const dd = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const yyyy = d.getFullYear();
  return `${yyyy}/${mm}/${dd}`;
}

/**
 * Computes per-item paid amount cleanly for the 6-column Tax Invoice table.
 * Uses explicit item.paid when provided, otherwise derives proportionally from invoice payment state.
 */
export function computeItemPaidAmount(item, lineTotal, invoice) {
  if (item && item.paid !== undefined && item.paid !== null && item.paid !== '') {
    return Math.max(0, Number(item.paid) || 0);
  }
  const invTotal = Number(invoice?.total || 0);
  const invPaid = Number(invoice?.paidAmount ?? (invoice?.status === 'credit' ? 0 : invTotal));
  if (invoice?.type === 'credit_note') return lineTotal;
  if (invoice?.status === 'credit' || invPaid <= 0.001) return 0;
  if (invTotal <= 0.001 || invPaid >= invTotal - 0.01) return lineTotal;
  const ratio = Math.max(0, Math.min(1, invPaid / invTotal));
  return Number((lineTotal * ratio).toFixed(2));
}

/**
 * Normalizes phone numbers for WhatsApp wa.me links:
 * - Converts Arabic-Indic & Persian numerals to Western digits
 * - Strips spaces, dashes, parentheses, and leading '+' or '00'
 * - Auto-formats Saudi local mobile (05xxxxxxxx / 5xxxxxxxx -> 9665xxxxxxxx)
 * - Auto-formats Egyptian local mobile (01xxxxxxxxx -> 201xxxxxxxxx)
 * - Preserves any valid international number with country code
 */
export function normalizeWhatsAppPhone(rawPhone, defaultCountryCode = '966') {
  if (!rawPhone) return '';
  const western = String(rawPhone)
    .replace(/[٠-٩]/g, (ch) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(ch)))
    .replace(/[۰-۹]/g, (ch) => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(ch)));
  let digits = western.replace(/[^\d]/g, '');
  if (!digits) return '';
  if (digits.startsWith('00')) digits = digits.slice(2);
  // Saudi local mobile (05xxxxxxxx -> 9665xxxxxxxx)
  if (digits.length === 10 && digits.startsWith('05')) {
    return `${defaultCountryCode === '971' ? '971' : '966'}${digits.slice(1)}`;
  }
  // 9-digit Saudi mobile without leading zero (5xxxxxxxx -> 9665xxxxxxxx)
  if (digits.length === 9 && digits.startsWith('5')) {
    return `${defaultCountryCode === '971' ? '971' : '966'}${digits}`;
  }
  // Egyptian local mobile (01xxxxxxxxx -> 201xxxxxxxxx)
  if (digits.length === 11 && digits.startsWith('01')) {
    return `20${digits.slice(1)}`;
  }
  return digits;
}

export function exportToExcelCSV(filename, headers, rows) {
  const escapeCell = (val) => {
    const s = String(val ?? '').replace(/"/g, '""');
    return `"${s}"`;
  };
  const csvLines = [
    headers.map(escapeCell).join(','),
    ...rows.map((row) => row.map(escapeCell).join(',')),
  ];
  const blob = new Blob(['\uFEFF' + csvLines.join('\r\n')], {
    type: 'text/csv;charset=utf-8;',
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename.endsWith('.csv') ? filename : `${filename}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

export function buildWhatsAppInvoiceUrl(invoice, company, lang = 'ar') {
  const companyLabelAr = company?.nameAr?.trim() || company?.nameEn?.trim() || 'فاتورة برو';
  const companyLabelEn = company?.nameEn?.trim() || company?.nameAr?.trim() || 'Fatora Pro';
  const isCreditNote = invoice.type === 'credit_note';
  const payLabelAr = invoice.paymentMethod === 'credit' ? 'آجل (ذمم)' : 'نقدي / مدفوعة';
  const payLabelEn = invoice.paymentMethod === 'credit' ? 'Credit' : 'Cash / Paid';
  const engDate = formatEnglishDateTime(invoice.date);
  const wordsLine = formatAmountInWords(invoice.total, invoice.currency || 'SAR', lang);

  const itemsText = (invoice.items || [])
    .map(
      (it, i) =>
        `${i + 1}. ${lang === 'ar' ? it.nameAr : it.nameEn || it.nameAr} (${it.qty} × ${Number(it.price).toFixed(2)})`
    )
    .join('\n');

  const msgAr = [
    `مرحباً ${invoice.customerName || 'عميلنا العزيز'} 👋`,
    isCreditNote
      ? `إليك إشعار الدائن (فاتورة المرتجع) الصادر من *${companyLabelAr}*:`
      : `إليك تفاصيل الفاتورة الصادرة من *${companyLabelAr}*:`,
    `📄 رقم ${isCreditNote ? 'الإشعار الدائن' : 'الفاتورة'}: *${invoice.number}*`,
    invoice.originalInvoiceNumber ? `🔁 مرجع الفاتورة الأصلية: #${invoice.originalInvoiceNumber}` : '',
    invoice.returnReason ? `📝 سبب الإرجاع: ${invoice.returnReason}` : '',
    `📅 التاريخ: ${engDate}`,
    `💳 نوع الدفع: ${payLabelAr}`,
    invoice.customerPhone ? `📞 هاتف العميل: ${invoice.customerPhone}` : '',
    `-------------------`,
    itemsText,
    `-------------------`,
    `💰 قبل الضريبة: ${Number(invoice.subtotal || 0).toFixed(2)} ${invoice.currency}`,
    `🧾 ضريبة القيمة المضافة (${invoice.vatRate ?? 15}%): ${Number(invoice.vatAmount || 0).toFixed(2)} ${invoice.currency}`,
    isCreditNote
      ? `↩️ *إجمالي المرتجع (الإشعار الدائن): ${Number(invoice.total || 0).toFixed(2)} ${invoice.currency}*`
      : `✅ *الإجمالي المستحق: ${Number(invoice.total || 0).toFixed(2)} ${invoice.currency}*`,
    `✍️ ${wordsLine}`,
    !isCreditNote && company?.iban ? `🏦 الآيبان للتحويل: ${company.iban}` : '',
    company?.customFooterNotes?.trim() || company?.footerAr || `شكراً لتعاملكم معنا!`,
  ]
    .filter(Boolean)
    .join('\n');

  const msgEn = [
    `Hello ${invoice.customerName || 'Valued Customer'} 👋`,
    isCreditNote
      ? `Here is your Credit Note (Sales Return) from *${companyLabelEn}*:`
      : `Here are the details of your invoice from *${companyLabelEn}*:`,
    `📄 Invoice No: *${invoice.number}*`,
    invoice.originalInvoiceNumber ? `🔁 Original Invoice: #${invoice.originalInvoiceNumber}` : '',
    invoice.returnReason ? `📝 Reason: ${invoice.returnReason}` : '',
    `📅 Date: ${engDate}`,
    `💳 Payment: ${payLabelEn}`,
    invoice.customerPhone ? `📞 Customer Phone: ${invoice.customerPhone}` : '',
    `-------------------`,
    itemsText,
    `-------------------`,
    `💰 Subtotal: ${Number(invoice.subtotal || 0).toFixed(2)} ${invoice.currency}`,
    `🧾 VAT (${invoice.vatRate ?? 15}%): ${Number(invoice.vatAmount || 0).toFixed(2)} ${invoice.currency}`,
    isCreditNote
      ? `↩️ *Credit Note Total: ${Number(invoice.total || 0).toFixed(2)} ${invoice.currency}*`
      : `✅ *Grand Total: ${Number(invoice.total || 0).toFixed(2)} ${invoice.currency}*`,
    `✍️ ${wordsLine}`,
    !isCreditNote && company?.iban ? `🏦 Bank IBAN: ${company.iban}` : '',
    company?.customFooterNotes?.trim() || company?.footerEn || `Thank you for your business!`,
  ]
    .filter(Boolean)
    .join('\n');

  const phone = normalizeWhatsAppPhone(invoice.customerPhone);
  const text = encodeURIComponent(lang === 'ar' ? msgAr : msgEn);
  return phone ? `https://wa.me/${phone}?text=${text}` : `https://wa.me/?text=${text}`;
}
