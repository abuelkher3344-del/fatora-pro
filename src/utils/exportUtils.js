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
  const formatted = num.toLocaleString(lang === 'ar' ? 'en-US' : 'en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  const curr = CURRENCIES.find((c) => c.code === currency) || CURRENCIES[0];
  return lang === 'ar' ? `${formatted} ${curr.symbolAr}` : `${curr.symbolEn} ${formatted}`;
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
  // UTF-8 BOM guarantees clean Arabic rendering in Microsoft Excel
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
  const itemsText = (invoice.items || [])
    .map(
      (it, i) =>
        `${i + 1}. ${lang === 'ar' ? it.nameAr : it.nameEn || it.nameAr} (${it.qty} × ${Number(it.price).toFixed(2)})`
    )
    .join('\n');

  const isCreditNote = invoice.type === 'credit_note';

  const msgAr = [
    `مرحباً ${invoice.customerName || 'عميلنا العزيز'} 👋`,
    isCreditNote
      ? `إليك إشعار الدائن (فاتورة المرتجع) الصادر من *${companyLabelAr}*:`
      : `إليك تفاصيل المستند الصادر من *${companyLabelAr}*:`,
    `📄 رقم ${isCreditNote ? 'الإشعار الدائن' : 'المستند'}: *${invoice.number}*`,
    invoice.originalInvoiceNumber ? `🔁 مرجع الفاتورة الأصلية: #${invoice.originalInvoiceNumber}` : '',
    invoice.returnReason ? `📝 سبب الإرجاع: ${invoice.returnReason}` : '',
    `📅 التاريخ: ${new Date(invoice.date).toLocaleDateString('ar-SA')}`,
    invoice.customerPhone ? `📞 هاتف العميل: ${invoice.customerPhone}` : '',
    `-------------------`,
    itemsText,
    `-------------------`,
    `💰 الإجمالي قبل الضريبة: ${Number(invoice.subtotal || 0).toFixed(2)} ${invoice.currency}`,
    `🧾 ضريبة القيمة المضافة (${invoice.vatRate ?? 15}%): ${Number(invoice.vatAmount || 0).toFixed(2)} ${invoice.currency}`,
    isCreditNote
      ? `↩️ *إجمالي المرتجع (الإشعار الدائن): ${Number(invoice.total || 0).toFixed(2)} ${invoice.currency}*`
      : `✅ *الإجمالي المستحق: ${Number(invoice.total || 0).toFixed(2)} ${invoice.currency}*`,
    !isCreditNote && company?.iban ? `🏦 الآيبان للتحويل: ${company.iban}` : '',
    company?.footerAr || `شكراً لتعاملكم معنا!`,
  ]
    .filter(Boolean)
    .join('\n');

  const msgEn = [
    `Hello ${invoice.customerName || 'Valued Customer'} 👋`,
    isCreditNote
      ? `Here is your Credit Note (Sales Return) from *${companyLabelEn}*:`
      : `Here are the details of your document from *${companyLabelEn}*:`,
    `📄 Reference: *${invoice.number}*`,
    invoice.originalInvoiceNumber ? `🔁 Original Invoice: #${invoice.originalInvoiceNumber}` : '',
    invoice.returnReason ? `📝 Reason: ${invoice.returnReason}` : '',
    `📅 Date: ${new Date(invoice.date).toLocaleDateString('en-GB')}`,
    invoice.customerPhone ? `📞 Customer Phone: ${invoice.customerPhone}` : '',
    `-------------------`,
    itemsText,
    `-------------------`,
    `💰 Subtotal: ${Number(invoice.subtotal || 0).toFixed(2)} ${invoice.currency}`,
    `🧾 VAT (${invoice.vatRate ?? 15}%): ${Number(invoice.vatAmount || 0).toFixed(2)} ${invoice.currency}`,
    isCreditNote
      ? `↩️ *Credit Note Total: ${Number(invoice.total || 0).toFixed(2)} ${invoice.currency}*`
      : `✅ *Grand Total: ${Number(invoice.total || 0).toFixed(2)} ${invoice.currency}*`,
    !isCreditNote && company?.iban ? `🏦 Bank IBAN: ${company.iban}` : '',
    company?.footerEn || `Thank you for your business!`,
  ]
    .filter(Boolean)
    .join('\n');

  // Normalize international/local phone number cleanly for WhatsApp wa.me direct chat
  let phone = (invoice.customerPhone || '').replace(/[^\d]/g, '');
  if (phone.startsWith('00')) phone = phone.slice(2);
  const text = encodeURIComponent(lang === 'ar' ? msgAr : msgEn);
  return phone ? `https://wa.me/${phone}?text=${text}` : `https://wa.me/?text=${text}`;
}
