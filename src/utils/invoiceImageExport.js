/**
 * 100% Offline High-Resolution Invoice Canvas & PNG Exporter.
 * - Soft, refined gray palette (zero heavy black fills — comfortable for eyes & printing)
 * - Compehensively enlarged, crisp typography across every label, date, time, customer detail,
 *   table cell, totals, tafqeet, QR label, barcode, and footer.
 */
import { DOC_TYPES, PAYMENT_METHODS, INVOICE_STATUS } from '../i18n/translations';
import { formatMoney, formatEnglishDateTime, computeItemPaidAmount } from './exportUtils';
import { formatAmountInWords } from './tafqeet';

function loadImage(src) {
  return new Promise((resolve) => {
    if (!src) return resolve(null);
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

export async function renderInvoiceToCanvas({ invoice, company, printerSettings, qrDataUrl, lang = 'ar' }) {
  const isAr = lang === 'ar';
  const isCreditNote = invoice.type === 'credit_note';
  const docMeta = DOC_TYPES[invoice.type] || DOC_TYPES.tax_invoice;
  const payMeta = PAYMENT_METHODS[invoice.paymentMethod] || PAYMENT_METHODS.cash;
  const statusMeta = INVOICE_STATUS[invoice.status] || INVOICE_STATUS.paid;

  const items = invoice.items || [];
  const W = 1240;
  const H = Math.max(1754, 1480 + items.length * 68);

  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  ctx.direction = isAr ? 'rtl' : 'ltr';

  // Light soft gray palette (zero heavy black fills — comfortable for eyes & printing)
  const PALETTE = {
    outerBorder: isCreditNote ? '#FB7185' : '#94A3B8',
    innerBorder: isCreditNote ? '#E11D48' : '#0D9488',
    accentBar: isCreditNote ? '#E11D48' : '#64748B',
    boxBorder: '#94A3B8',
    gridLine: '#CBD5E1',
    headerBg: '#E2E8F0', // Light refined gray
    headerText: '#1E293B',
    subHeaderBg: '#F1F5F9', // Very soft gray
    zebraBg: '#F8FAFC',
    textPrimary: '#1E293B', // Soft dark slate
    textSecondary: '#334155',
    textMuted: '#475569',
    totalBoxBg: isCreditNote ? '#FFE4E6' : '#E2E8F0',
    totalBoxLabel: isCreditNote ? '#9F1239' : '#334155',
    totalBoxValue: isCreditNote ? '#881337' : '#1E293B',
  };

  // White paper background
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, W, H);

  // 1. Complete Outer Double Geometric Border (Soft Gray)
  ctx.strokeStyle = PALETTE.outerBorder;
  ctx.lineWidth = 3;
  ctx.strokeRect(24, 24, W - 48, H - 48);
  ctx.strokeStyle = PALETTE.innerBorder;
  ctx.lineWidth = 1.5;
  ctx.strokeRect(34, 34, W - 68, H - 68);

  // Top accent bar
  ctx.fillStyle = PALETTE.accentBar;
  ctx.fillRect(36, 36, W - 72, 12);

  const [logoImg, qrImg] = await Promise.all([
    printerSettings?.showLogo && company?.logoDataUrl ? loadImage(company.logoDataUrl) : Promise.resolve(null),
    printerSettings?.showQR && qrDataUrl ? loadImage(qrDataUrl) : Promise.resolve(null),
  ]);

  const padX = 56;
  const contentW = W - padX * 2;
  let y = 68;

  // 2. Top Header: Framed Organization Box + Independent Invoice Meta Box
  const gap = 18;
  const orgW = Math.round(contentW * 0.54);
  const metaW = contentW - orgW - gap;
  const orgX = isAr ? W - padX - orgW : padX;
  const metaX = isAr ? padX : W - padX - metaW;
  const headerH = 248;

  // Organization Box
  ctx.strokeStyle = PALETTE.boxBorder;
  ctx.lineWidth = 2;
  ctx.strokeRect(orgX, y, orgW, headerH);
  ctx.fillStyle = PALETTE.zebraBg;
  ctx.fillRect(orgX + 1, y + 1, orgW - 2, 124);
  ctx.strokeStyle = PALETTE.gridLine;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(orgX, y + 125);
  ctx.lineTo(orgX + orgW, y + 125);
  ctx.stroke();

  if (logoImg) {
    const lx = isAr ? orgX + orgW - 104 : orgX + 16;
    ctx.drawImage(logoImg, lx, y + 18, 86, 86);
  }
  const compName = company?.nameAr?.trim() || company?.nameEn?.trim() || (isAr ? 'فاتورة برو' : 'Fatora Pro');
  const orgTextX = isAr ? orgX + orgW - (logoImg ? 118 : 20) : orgX + (logoImg ? 118 : 20);
  ctx.textAlign = isAr ? 'right' : 'left';
  ctx.fillStyle = '#0F766E';
  ctx.font = 'bold 20px Cairo, sans-serif';
  ctx.fillText(isAr ? 'بيانات المؤسسة / المنشأة' : 'Organization Details', orgTextX, y + 36);
  ctx.fillStyle = PALETTE.textPrimary;
  ctx.font = 'bold 34px Cairo, sans-serif';
  ctx.fillText(compName, orgTextX, y + 80);
  if (company?.nameEn) {
    ctx.fillStyle = PALETTE.textSecondary;
    ctx.font = 'bold 21px Cairo, sans-serif';
    ctx.fillText(company.nameEn, orgTextX, y + 112);
  }

  // CR & Phone sub-grid
  const halfOrg = orgW / 2;
  ctx.strokeStyle = PALETTE.gridLine;
  ctx.beginPath();
  ctx.moveTo(orgX + halfOrg, y + 125);
  ctx.lineTo(orgX + halfOrg, y + 188);
  ctx.moveTo(orgX, y + 188);
  ctx.lineTo(orgX + orgW, y + 188);
  ctx.stroke();

  ctx.textAlign = isAr ? 'right' : 'left';
  ctx.fillStyle = PALETTE.textMuted;
  ctx.font = 'bold 19px Cairo, sans-serif';
  ctx.fillText(isAr ? 'السجل التجاري (س.ت)' : 'CR Number', orgX + orgW - 16, y + 150);
  ctx.fillText(isAr ? 'رقم الهاتف' : 'Phone', orgX + halfOrg - 16, y + 150);

  ctx.fillStyle = PALETTE.textPrimary;
  ctx.font = 'bold 22px monospace';
  ctx.fillText(company?.crNumber || '—', orgX + orgW - 16, y + 180);
  ctx.fillText(company?.phone || '—', orgX + halfOrg - 16, y + 180);

  ctx.fillStyle = PALETTE.textSecondary;
  ctx.font = 'bold 22px Cairo, sans-serif';
  ctx.fillText(`${isAr ? 'الرقم الضريبي (VAT):' : 'VAT:'} ${company?.vatNumber || '—'}`, orgX + orgW - 16, y + 224);

  // Invoice Metadata Box
  ctx.strokeStyle = PALETTE.boxBorder;
  ctx.lineWidth = 2;
  ctx.strokeRect(metaX, y, metaW, headerH);
  ctx.fillStyle = isCreditNote ? '#FFE4E6' : PALETTE.headerBg;
  ctx.fillRect(metaX + 1, y + 1, metaW - 2, 54);
  ctx.fillStyle = isCreditNote ? '#9F1239' : PALETTE.headerText;
  ctx.textAlign = 'center';
  ctx.font = 'bold 24px Cairo, sans-serif';
  ctx.fillText(`${docMeta.ar} | ${docMeta.en}`, metaX + metaW / 2, y + 36);

  const metaRows = [
    [isAr ? 'رقم الفاتورة' : 'Invoice No', `#${invoice.number}`],
    [isAr ? 'التاريخ والوقت' : 'Date & Time', formatEnglishDateTime(invoice.date)],
    [isAr ? 'طريقة الدفع' : 'Payment', `${payMeta[lang]} • ${statusMeta[lang]}`],
  ];
  const splitX = isAr ? metaX + metaW * 0.64 : metaX + metaW * 0.36;
  const metaRowH = (headerH - 54) / 3;
  metaRows.forEach((row, i) => {
    const ry = y + 54 + i * metaRowH;
    ctx.strokeStyle = PALETTE.gridLine;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(metaX, ry);
    ctx.lineTo(metaX + metaW, ry);
    ctx.stroke();

    ctx.fillStyle = PALETTE.subHeaderBg;
    ctx.fillRect(isAr ? splitX : metaX + 1, ry + 1, isAr ? metaX + metaW - splitX - 1 : splitX - metaX - 1, metaRowH - 2);
    ctx.beginPath();
    ctx.moveTo(splitX, ry);
    ctx.lineTo(splitX, ry + metaRowH);
    ctx.stroke();

    ctx.fillStyle = PALETTE.textSecondary;
    ctx.font = 'bold 21px Cairo, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(row[0], isAr ? (splitX + metaX + metaW) / 2 : (metaX + splitX) / 2, ry + metaRowH / 2 + 8);

    ctx.fillStyle = PALETTE.textPrimary;
    ctx.font = i === 0 ? 'bold 24px monospace' : i === 1 ? 'bold 20px monospace' : 'bold 21px Cairo, sans-serif';
    ctx.fillText(row[1], isAr ? (metaX + splitX) / 2 : (splitX + metaX + metaW) / 2, ry + metaRowH / 2 + 8);
  });

  // 3. Customer Details 4-Cell Ruled Frame (Light Soft Gray Header + Larger Fonts)
  y += headerH + 20;
  const custH = 172;
  ctx.strokeStyle = PALETTE.boxBorder;
  ctx.lineWidth = 2;
  ctx.strokeRect(padX, y, contentW, custH);
  ctx.fillStyle = PALETTE.headerBg;
  ctx.fillRect(padX + 1, y + 1, contentW - 2, 46);
  ctx.strokeStyle = PALETTE.gridLine;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(padX, y + 47);
  ctx.lineTo(padX + contentW, y + 47);
  ctx.stroke();
  ctx.fillStyle = PALETTE.headerText;
  ctx.textAlign = isAr ? 'right' : 'left';
  ctx.font = 'bold 22px Cairo, sans-serif';
  ctx.fillText(isAr ? 'بيانات العميل | Customer Details' : 'Customer Details', isAr ? W - padX - 18 : padX + 18, y + 31);

  const custGrid = [
    [isAr ? 'اسم العميل' : 'Customer Name', invoice.customerName || '—', isAr ? 'رقم الهاتف' : 'Phone', invoice.customerPhone || '—'],
    [isAr ? 'العنوان والحي' : 'Address', invoice.customerAddress || '—', isAr ? 'الرمز البريدي' : 'Postal Code', invoice.customerPostalCode || '—'],
  ];
  const colWidths = [contentW * 0.17, contentW * 0.39, contentW * 0.17, contentW * 0.27];
  custGrid.forEach((rVals, rIdx) => {
    const ry = y + 46 + rIdx * 63;
    let cx = isAr ? W - padX : padX;
    rVals.forEach((val, cIdx) => {
      const cw = colWidths[cIdx];
      const cellX = isAr ? cx - cw : cx;
      const isLabel = cIdx % 2 === 0;
      ctx.fillStyle = isLabel ? PALETTE.subHeaderBg : '#FFFFFF';
      ctx.fillRect(cellX, ry, cw, 63);
      ctx.strokeStyle = PALETTE.gridLine;
      ctx.lineWidth = 1.2;
      ctx.strokeRect(cellX, ry, cw, 63);

      ctx.fillStyle = isLabel ? PALETTE.textSecondary : PALETTE.textPrimary;
      ctx.font = isLabel ? 'bold 21px Cairo, sans-serif' : cIdx === 3 ? 'bold 22px monospace' : 'bold 22px Cairo, sans-serif';
      ctx.textAlign = isAr ? 'right' : 'left';
      ctx.fillText(String(val), isAr ? cellX + cw - 14 : cellX + 14, ry + 39);
      cx = isAr ? cx - cw : cx + cw;
    });
  });

  // 4. 6-Column Full-Grid Items Table (Light Soft Gray Header + Larger Crisp Fonts)
  y += custH + 20;
  const colSpecs = [
    { label: isAr ? 'م' : '#', w: 62, align: 'center' },
    { label: isAr ? 'البيان / الصنف' : 'Description / Item', w: contentW - 62 - 96 - 146 - 146 - 160, align: isAr ? 'right' : 'left' },
    { label: isAr ? 'الكمية' : 'Qty', w: 96, align: 'center' },
    { label: isAr ? 'السعر' : 'Price', w: 146, align: 'center' },
    { label: isAr ? 'المدفوع' : 'Paid', w: 146, align: 'center' },
    { label: isAr ? 'المجموع' : 'Total', w: 160, align: 'center' },
  ];

  const headH = 56;
  let hx = isAr ? W - padX : padX;
  colSpecs.forEach((c) => {
    const cellX = isAr ? hx - c.w : hx;
    ctx.fillStyle = PALETTE.headerBg;
    ctx.fillRect(cellX, y, c.w, headH);
    ctx.strokeStyle = PALETTE.boxBorder;
    ctx.lineWidth = 1.2;
    ctx.strokeRect(cellX, y, c.w, headH);
    ctx.fillStyle = PALETTE.headerText;
    ctx.font = 'bold 22px Cairo, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(c.label, cellX + c.w / 2, y + 36);
    hx = isAr ? hx - c.w : hx + c.w;
  });

  y += headH;
  items.forEach((item, idx) => {
    const rowH = 60;
    const lineTotal = Math.max(0, Number(item.qty) * Number(item.price) - Number(item.discount || 0));
    const linePaid = computeItemPaidAmount(item, lineTotal, invoice);
    const vals = [
      String(idx + 1),
      isAr ? item.nameAr : item.nameEn || item.nameAr,
      String(item.qty),
      Number(item.price).toFixed(2),
      linePaid.toFixed(2),
      lineTotal.toFixed(2),
    ];
    let rx = isAr ? W - padX : padX;
    colSpecs.forEach((c, ci) => {
      const cellX = isAr ? rx - c.w : rx;
      ctx.fillStyle = idx % 2 === 1 ? PALETTE.zebraBg : '#FFFFFF';
      ctx.fillRect(cellX, y, c.w, rowH);
      ctx.strokeStyle = PALETTE.gridLine;
      ctx.lineWidth = 1.2;
      ctx.strokeRect(cellX, y, c.w, rowH);

      ctx.fillStyle = ci === 4 ? '#047857' : PALETTE.textPrimary;
      ctx.font = ci === 1 ? 'bold 22px Cairo, sans-serif' : 'bold 22px monospace';
      ctx.textAlign = c.align;
      const tx = c.align === 'center' ? cellX + c.w / 2 : c.align === 'right' ? cellX + c.w - 14 : cellX + 14;
      ctx.fillText(vals[ci], tx, y + 38);
      rx = isAr ? rx - c.w : rx + c.w;
    });
    y += rowH;
  });

  // 5A. Totals Breakdown + ZATCA QR
  y += 20;
  const qrBoxW = 248;
  const totBoxW = contentW - qrBoxW - 18;
  const totBoxX = isAr ? W - padX - totBoxW : padX;
  const qrBoxX = isAr ? padX : W - padX - qrBoxW;
  const paidAmt = Number(invoice.paidAmount ?? (invoice.status === 'credit' ? 0 : invoice.total ?? 0));
  const dueAmt = Math.max(0, Number((Number(invoice.total || 0) - paidAmt).toFixed(2)));
  const summaryRows = [
    [isAr ? 'المجموع قبل الضريبة' : 'Subtotal (Excl. VAT)', formatMoney(invoice.subtotal, invoice.currency, lang)],
    ...(Number(invoice.discountTotal || 0) > 0
      ? [[isAr ? 'إجمالي الخصم' : 'Total Discount', `-${formatMoney(invoice.discountTotal, invoice.currency, lang)}`]]
      : []),
    [isAr ? `ضريبة القيمة المضافة (${invoice.vatRate ?? 15}%)` : `VAT (${invoice.vatRate ?? 15}%)`, formatMoney(invoice.vatAmount, invoice.currency, lang)],
    [isAr ? 'إجمالي المدفوع' : 'Total Paid', formatMoney(paidAmt, invoice.currency, lang)],
    ...(dueAmt > 0.01 && !isCreditNote
      ? [[isAr ? 'المتبقي (ذمم آجلة)' : 'Balance Due', formatMoney(dueAmt, invoice.currency, lang)]]
      : []),
  ];
  const sumH = Math.max(228, summaryRows.length * 60);

  if (qrImg) {
    ctx.strokeStyle = PALETTE.boxBorder;
    ctx.lineWidth = 2;
    ctx.strokeRect(qrBoxX, y, qrBoxW, sumH);
    const qrSize = 172;
    ctx.drawImage(qrImg, qrBoxX + (qrBoxW - qrSize) / 2, y + 14, qrSize, qrSize);
    ctx.fillStyle = '#0F766E';
    ctx.textAlign = 'center';
    ctx.font = 'bold 18px monospace';
    ctx.fillText('ZATCA TLV Base64 QR ✓', qrBoxX + qrBoxW / 2, y + sumH - 14);
  }

  ctx.strokeStyle = PALETTE.boxBorder;
  ctx.lineWidth = 2;
  ctx.strokeRect(totBoxX, y, totBoxW, sumH);
  const rowSH = sumH / summaryRows.length;
  summaryRows.forEach((sr, i) => {
    const ry = y + i * rowSH;
    const midX = isAr ? totBoxX + totBoxW * 0.44 : totBoxX + totBoxW * 0.56;
    ctx.fillStyle = sr[0].includes('المدفوع') || sr[0].includes('Paid') ? '#ECFDF5' : PALETTE.subHeaderBg;
    ctx.fillRect(isAr ? midX : totBoxX, ry, isAr ? totBoxX + totBoxW - midX : midX - totBoxX, rowSH);
    ctx.strokeStyle = PALETTE.gridLine;
    ctx.lineWidth = 1.2;
    ctx.strokeRect(totBoxX, ry, totBoxW, rowSH);
    ctx.beginPath();
    ctx.moveTo(midX, ry);
    ctx.lineTo(midX, ry + rowSH);
    ctx.stroke();

    ctx.fillStyle = PALETTE.textPrimary;
    ctx.font = 'bold 23px Cairo, sans-serif';
    ctx.textAlign = isAr ? 'right' : 'left';
    ctx.fillText(sr[0], isAr ? totBoxX + totBoxW - 18 : totBoxX + 18, ry + rowSH / 2 + 8);
    ctx.font = 'bold 24px monospace';
    ctx.textAlign = isAr ? 'left' : 'right';
    ctx.fillText(sr[1], isAr ? totBoxX + 18 : totBoxX + totBoxW - 18, ry + rowSH / 2 + 8);
  });

  // 5B. VERTICAL STACK: Amount in Words (Top) -> Prominent Grand Total Due (Light Soft Gray)
  y += sumH + 20;
  const tafqeetText = formatAmountInWords(invoice.total, invoice.currency || 'SAR', lang);
  ctx.strokeStyle = PALETTE.boxBorder;
  ctx.lineWidth = 2;
  ctx.strokeRect(padX, y, contentW, 198);

  // Top box: Tafqeet
  ctx.fillStyle = isCreditNote ? '#FFF1F2' : '#F0FDFA';
  ctx.fillRect(padX + 1, y + 1, contentW - 2, 92);
  ctx.fillStyle = PALETTE.textSecondary;
  ctx.textAlign = 'center';
  ctx.font = 'bold 20px Cairo, sans-serif';
  ctx.fillText(isAr ? 'المبلغ الإجمالي بالحروف (التفقيط):' : 'Total Amount in Words:', W / 2, y + 32);
  ctx.fillStyle = isCreditNote ? '#9F1239' : '#115E59';
  ctx.font = 'bold 26px Cairo, sans-serif';
  ctx.fillText(tafqeetText, W / 2, y + 74);

  // Bottom box directly beneath: Grand Total Due in Numbers (Light Soft Gray)
  ctx.fillStyle = PALETTE.totalBoxBg;
  ctx.fillRect(padX + 1, y + 94, contentW - 2, 103);
  ctx.strokeStyle = PALETTE.gridLine;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(padX, y + 94);
  ctx.lineTo(padX + contentW, y + 94);
  ctx.stroke();
  ctx.fillStyle = PALETTE.totalBoxLabel;
  ctx.font = 'bold 21px Cairo, sans-serif';
  ctx.fillText(
    isAr ? 'المبلغ الإجمالي المستحق بالأرقام (Grand Total Due)' : 'Grand Total Due (Numbers)',
    W / 2,
    y + 126
  );
  ctx.fillStyle = PALETTE.totalBoxValue;
  ctx.font = 'bold 42px monospace';
  ctx.fillText(`${isCreditNote ? '-' : ''}${formatMoney(invoice.total, invoice.currency, lang)}`, W / 2, y + 178);

  // 6. Permanent Bottom Organization Footer Strip (Light Soft Gray)
  const footerY = H - 108;
  ctx.fillStyle = PALETTE.subHeaderBg;
  ctx.fillRect(36, footerY, W - 72, 72);
  ctx.strokeStyle = PALETTE.boxBorder;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(36, footerY);
  ctx.lineTo(W - 36, footerY);
  ctx.stroke();

  const orgFooterParts = [
    compName,
    company?.crNumber ? `${isAr ? 'س.ت:' : 'CR:'} ${company.crNumber}` : '',
    company?.vatNumber ? `${isAr ? 'الضريبي:' : 'VAT:'} ${company.vatNumber}` : '',
    company?.phone ? `${isAr ? 'هاتف:' : 'Tel:'} ${company.phone}` : '',
    company?.addressAr || company?.addressEn || '',
  ].filter(Boolean);

  ctx.fillStyle = PALETTE.textPrimary;
  ctx.textAlign = 'center';
  ctx.font = 'bold 22px Cairo, sans-serif';
  ctx.fillText(orgFooterParts.join('   |   '), W / 2, footerY + 44);

  return canvas;
}

export async function renderInvoiceToPngBlob({ invoice, company, printerSettings, qrDataUrl, lang = 'ar' }) {
  const canvas = await renderInvoiceToCanvas({ invoice, company, printerSettings, qrDataUrl, lang });
  return await new Promise((resolve) => canvas.toBlob((blob) => resolve(blob), 'image/png', 1.0));
}

export async function shareOrDownloadInvoiceImage({ invoice, company, printerSettings, qrDataUrl, lang = 'ar' }) {
  const blob = await renderInvoiceToPngBlob({ invoice, company, printerSettings, qrDataUrl, lang });
  if (!blob) return { ok: false, mode: 'error' };
  const filename = `Invoice-${invoice.number || 'FatoraPro'}.png`;
  const file = new File([blob], filename, { type: 'image/png' });

  if (typeof navigator !== 'undefined' && navigator.canShare && navigator.canShare({ files: [file] })) {
    try {
      await navigator.share({
        title: `${company?.nameAr || 'فاتورة برو'} - ${invoice.number}`,
        text: `${invoice.number} — ${formatMoney(invoice.total, invoice.currency, lang)}`,
        files: [file],
      });
      return { ok: true, mode: 'shared' };
    } catch (err) {
      if (err?.name === 'AbortError') return { ok: true, mode: 'cancelled' };
    }
  }

  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return { ok: true, mode: 'downloaded', filename };
}
