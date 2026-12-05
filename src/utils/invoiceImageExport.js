/**
 * 100% Offline High-Resolution PNG Invoice Renderer & Share Utility.
 * Mirrors the exact full-grid framed Tax Invoice layout:
 * - Outer double border + Full Grid Lines across every box & table
 * - Framed Organization Box + Independent Invoice No & English Date/Time (YYYY/MM/DD - hh:mm:ss AM/PM)
 * - 4-Cell Ruled Customer Box (Name, Phone, Address/District, Postal Code)
 * - 6-Column Ruled Items Table (م | البيان / الصنف | الكمية | السعر | المدفوع | المجموع)
 * - Stacked Amount-in-Words (التفقيط) -> Prominent Grand Total Due Box directly underneath
 * - Permanent Full-Width Bottom Organization Footer Strip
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

export async function renderInvoiceToPngBlob({ invoice, company, printerSettings, qrDataUrl, lang = 'ar' }) {
  const isAr = lang === 'ar';
  const isCreditNote = invoice.type === 'credit_note';
  const docMeta = DOC_TYPES[invoice.type] || DOC_TYPES.tax_invoice;
  const payMeta = PAYMENT_METHODS[invoice.paymentMethod] || PAYMENT_METHODS.cash;
  const statusMeta = INVOICE_STATUS[invoice.status] || INVOICE_STATUS.paid;

  const items = invoice.items || [];
  const W = 1240;
  const H = Math.max(1754, 1340 + items.length * 60);

  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  ctx.direction = isAr ? 'rtl' : 'ltr';

  // White paper background
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, W, H);

  // 1. Complete Outer Double Geometric Border
  ctx.strokeStyle = isCreditNote ? '#881337' : '#0F172A';
  ctx.lineWidth = 4;
  ctx.strokeRect(24, 24, W - 48, H - 48);
  ctx.strokeStyle = isCreditNote ? '#E11D48' : '#0F766E';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(34, 34, W - 68, H - 68);

  // Top accent bar
  ctx.fillStyle = isCreditNote ? '#BE123C' : '#0F766E';
  ctx.fillRect(36, 36, W - 72, 14);

  const [logoImg, qrImg] = await Promise.all([
    printerSettings?.showLogo && company?.logoDataUrl ? loadImage(company.logoDataUrl) : Promise.resolve(null),
    printerSettings?.showQR && qrDataUrl ? loadImage(qrDataUrl) : Promise.resolve(null),
  ]);

  const padX = 64;
  const contentW = W - padX * 2;
  let y = 74;

  // 2. Top Header: Framed Organization Box (Right) + Independent Invoice Meta Box (Left)
  const gap = 20;
  const orgW = Math.round(contentW * 0.57);
  const metaW = contentW - orgW - gap;
  const orgX = isAr ? W - padX - orgW : padX;
  const metaX = isAr ? padX : W - padX - metaW;
  const headerH = 216;

  // Organization Box
  ctx.strokeStyle = '#1E293B';
  ctx.lineWidth = 2.5;
  ctx.strokeRect(orgX, y, orgW, headerH);
  ctx.fillStyle = '#F8FAFC';
  ctx.fillRect(orgX + 1, y + 1, orgW - 2, 114);
  ctx.strokeStyle = '#94A3B8';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(orgX, y + 115);
  ctx.lineTo(orgX + orgW, y + 115);
  ctx.stroke();

  if (logoImg) {
    const lx = isAr ? orgX + orgW - 102 : orgX + 16;
    ctx.drawImage(logoImg, lx, y + 16, 84, 84);
  }
  const compName = company?.nameAr?.trim() || company?.nameEn?.trim() || (isAr ? 'فاتورة برو' : 'Fatora Pro');
  const orgTextX = isAr ? orgX + orgW - (logoImg ? 116 : 20) : orgX + (logoImg ? 116 : 20);
  ctx.textAlign = isAr ? 'right' : 'left';
  ctx.fillStyle = '#0F766E';
  ctx.font = 'bold 16px Cairo, sans-serif';
  ctx.fillText(isAr ? 'بيانات المؤسسة / المنشأة' : 'Organization Details', orgTextX, y + 34);
  ctx.fillStyle = '#0F172A';
  ctx.font = 'bold 28px Cairo, sans-serif';
  ctx.fillText(compName, orgTextX, y + 72);
  if (company?.nameEn) {
    ctx.fillStyle = '#475569';
    ctx.font = '600 17px Cairo, sans-serif';
    ctx.fillText(company.nameEn, orgTextX, y + 100);
  }

  // CR & Phone sub-grid
  const halfOrg = orgW / 2;
  ctx.beginPath();
  ctx.moveTo(orgX + halfOrg, y + 115);
  ctx.lineTo(orgX + halfOrg, y + 170);
  ctx.moveTo(orgX, y + 170);
  ctx.lineTo(orgX + orgW, y + 170);
  ctx.stroke();

  ctx.textAlign = isAr ? 'right' : 'left';
  ctx.fillStyle = '#64748B';
  ctx.font = 'bold 14px Cairo, sans-serif';
  ctx.fillText(isAr ? 'السجل التجاري (س.ت)' : 'CR Number', orgX + orgW - 16, y + 136);
  ctx.fillText(isAr ? 'رقم الهاتف' : 'Phone', orgX + halfOrg - 16, y + 136);

  ctx.fillStyle = '#0F172A';
  ctx.font = 'bold 17px monospace';
  ctx.fillText(company?.crNumber || '—', orgX + orgW - 16, y + 160);
  ctx.fillText(company?.phone || '—', orgX + halfOrg - 16, y + 160);

  ctx.fillStyle = '#334155';
  ctx.font = 'bold 16px Cairo, sans-serif';
  ctx.fillText(`${isAr ? 'الرقم الضريبي (VAT):' : 'VAT:'} ${company?.vatNumber || '—'}`, orgX + orgW - 16, y + 199);

  // Invoice Metadata Box
  ctx.strokeStyle = '#1E293B';
  ctx.lineWidth = 2.5;
  ctx.strokeRect(metaX, y, metaW, headerH);
  ctx.fillStyle = isCreditNote ? '#BE123C' : '#0F766E';
  ctx.fillRect(metaX + 1, y + 1, metaW - 2, 48);
  ctx.fillStyle = '#FFFFFF';
  ctx.textAlign = 'center';
  ctx.font = 'bold 21px Cairo, sans-serif';
  ctx.fillText(`${docMeta.ar} | ${docMeta.en}`, metaX + metaW / 2, y + 32);

  const metaRows = [
    [isAr ? 'رقم الفاتورة' : 'Invoice No', `#${invoice.number}`],
    [isAr ? 'التاريخ والوقت' : 'Date & Time', formatEnglishDateTime(invoice.date)],
    [isAr ? 'طريقة الدفع' : 'Payment', `${payMeta[lang]} • ${statusMeta[lang]}`],
  ];
  const splitX = isAr ? metaX + metaW * 0.62 : metaX + metaW * 0.38;
  metaRows.forEach((row, i) => {
    const ry = y + 48 + i * 56;
    ctx.strokeStyle = '#94A3B8';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(metaX, ry);
    ctx.lineTo(metaX + metaW, ry);
    ctx.stroke();

    ctx.fillStyle = '#F1F5F9';
    ctx.fillRect(isAr ? splitX : metaX + 1, ry + 1, isAr ? metaX + metaW - splitX - 1 : splitX - metaX - 1, 54);
    ctx.beginPath();
    ctx.moveTo(splitX, ry);
    ctx.lineTo(splitX, ry + 56);
    ctx.stroke();

    ctx.fillStyle = '#334155';
    ctx.font = 'bold 16px Cairo, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(row[0], isAr ? (splitX + metaX + metaW) / 2 : (metaX + splitX) / 2, ry + 34);

    ctx.fillStyle = '#0F172A';
    ctx.font = i === 1 ? 'bold 15px monospace' : 'bold 18px monospace';
    ctx.fillText(row[1], isAr ? (metaX + splitX) / 2 : (splitX + metaX + metaW) / 2, ry + 34);
  });

  // 3. Customer Details 4-Cell Ruled Frame
  y += headerH + 22;
  const custH = 148;
  ctx.strokeStyle = '#334155';
  ctx.lineWidth = 2.2;
  ctx.strokeRect(padX, y, contentW, custH);
  ctx.fillStyle = '#1E293B';
  ctx.fillRect(padX + 1, y + 1, contentW - 2, 40);
  ctx.fillStyle = '#FFFFFF';
  ctx.textAlign = isAr ? 'right' : 'left';
  ctx.font = 'bold 18px Cairo, sans-serif';
  ctx.fillText(isAr ? 'بيانات العميل | Customer Details' : 'Customer Details', isAr ? W - padX - 18 : padX + 18, y + 27);

  const custGrid = [
    [isAr ? 'اسم العميل' : 'Customer Name', invoice.customerName || '—', isAr ? 'رقم الهاتف' : 'Phone', invoice.customerPhone || '—'],
    [isAr ? 'العنوان والحي' : 'Address', invoice.customerAddress || '—', isAr ? 'الرمز البريدي' : 'Postal Code', invoice.customerPostalCode || '—'],
  ];
  const colWidths = [contentW * 0.16, contentW * 0.4, contentW * 0.16, contentW * 0.28];
  custGrid.forEach((rVals, rIdx) => {
    const ry = y + 40 + rIdx * 54;
    let cx = isAr ? W - padX : padX;
    rVals.forEach((val, cIdx) => {
      const cw = colWidths[cIdx];
      const cellX = isAr ? cx - cw : cx;
      const isLabel = cIdx % 2 === 0;
      ctx.fillStyle = isLabel ? '#F1F5F9' : '#FFFFFF';
      ctx.fillRect(cellX, ry, cw, 54);
      ctx.strokeStyle = '#94A3B8';
      ctx.lineWidth = 1.2;
      ctx.strokeRect(cellX, ry, cw, 54);

      ctx.fillStyle = isLabel ? '#334155' : '#0F172A';
      ctx.font = isLabel ? 'bold 16px Cairo, sans-serif' : cIdx === 3 ? 'bold 17px monospace' : 'bold 17px Cairo, sans-serif';
      ctx.textAlign = isAr ? 'right' : 'left';
      ctx.fillText(String(val), isAr ? cellX + cw - 12 : cellX + 12, ry + 33);
      cx = isAr ? cx - cw : cx + cw;
    });
  });

  // 4. 6-Column Full-Grid Items Table (م | البيان / الصنف | الكمية | السعر | المدفوع | المجموع)
  y += custH + 22;
  const colSpecs = [
    { label: isAr ? 'م' : '#', w: 62, align: 'center' },
    { label: isAr ? 'البيان / الصنف' : 'Description / Item', w: contentW - 62 - 96 - 144 - 144 - 156, align: isAr ? 'right' : 'left' },
    { label: isAr ? 'الكمية' : 'Qty', w: 96, align: 'center' },
    { label: isAr ? 'السعر' : 'Price', w: 144, align: 'center' },
    { label: isAr ? 'المدفوع' : 'Paid', w: 144, align: 'center' },
    { label: isAr ? 'المجموع' : 'Total', w: 156, align: 'center' },
  ];

  // Table Header Row
  const headH = 50;
  let hx = isAr ? W - padX : padX;
  colSpecs.forEach((c) => {
    const cellX = isAr ? hx - c.w : hx;
    ctx.fillStyle = '#0F172A';
    ctx.fillRect(cellX, y, c.w, headH);
    ctx.strokeStyle = '#475569';
    ctx.lineWidth = 1.2;
    ctx.strokeRect(cellX, y, c.w, headH);
    ctx.fillStyle = '#FFFFFF';
    ctx.font = 'bold 18px Cairo, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(c.label, cellX + c.w / 2, y + 32);
    hx = isAr ? hx - c.w : hx + c.w;
  });

  y += headH;
  items.forEach((item, idx) => {
    const rowH = 52;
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
      ctx.fillStyle = idx % 2 === 1 ? '#F8FAFC' : '#FFFFFF';
      ctx.fillRect(cellX, y, c.w, rowH);
      ctx.strokeStyle = '#94A3B8';
      ctx.lineWidth = 1.2;
      ctx.strokeRect(cellX, y, c.w, rowH);

      ctx.fillStyle = ci === 4 ? '#065F46' : '#0F172A';
      ctx.font = ci === 1 ? 'bold 17px Cairo, sans-serif' : 'bold 17px monospace';
      ctx.textAlign = c.align;
      const tx = c.align === 'center' ? cellX + c.w / 2 : c.align === 'right' ? cellX + c.w - 14 : cellX + 14;
      ctx.fillText(vals[ci], tx, y + 33);
      rx = isAr ? rx - c.w : rx + c.w;
    });
    y += rowH;
  });

  // 5A. Totals Breakdown + ZATCA QR
  y += 22;
  const qrBoxW = 240;
  const totBoxW = contentW - qrBoxW - 20;
  const totBoxX = isAr ? W - padX - totBoxW : padX;
  const qrBoxX = isAr ? padX : W - padX - qrBoxW;
  const sumH = 196;

  if (qrImg) {
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 2;
    ctx.strokeRect(qrBoxX, y, qrBoxW, sumH);
    ctx.drawImage(qrImg, qrBoxX + 42, y + 10, 156, 156);
    ctx.fillStyle = '#0F766E';
    ctx.textAlign = 'center';
    ctx.font = 'bold 13px monospace';
    ctx.fillText('ZATCA TLV Base64 QR ✓', qrBoxX + qrBoxW / 2, y + 184);
  }

  const paidAmt = Number(invoice.paidAmount ?? (invoice.status === 'credit' ? 0 : invoice.total ?? 0));
  const summaryRows = [
    [isAr ? 'المجموع قبل الضريبة' : 'Subtotal (Excl. VAT)', formatMoney(invoice.subtotal, invoice.currency, lang)],
    [isAr ? `ضريبة القيمة المضافة (${invoice.vatRate ?? 15}%)` : `VAT (${invoice.vatRate ?? 15}%)`, formatMoney(invoice.vatAmount, invoice.currency, lang)],
    [isAr ? 'إجمالي المدفوع' : 'Total Paid', formatMoney(paidAmt, invoice.currency, lang)],
  ];
  ctx.strokeStyle = '#334155';
  ctx.lineWidth = 2;
  ctx.strokeRect(totBoxX, y, totBoxW, sumH);
  const rowSH = sumH / summaryRows.length;
  summaryRows.forEach((sr, i) => {
    const ry = y + i * rowSH;
    const midX = isAr ? totBoxX + totBoxW * 0.45 : totBoxX + totBoxW * 0.55;
    ctx.fillStyle = i === 2 ? '#ECFDF5' : '#F1F5F9';
    ctx.fillRect(isAr ? midX : totBoxX, ry, isAr ? totBoxX + totBoxW - midX : midX - totBoxX, rowSH);
    ctx.strokeStyle = '#94A3B8';
    ctx.lineWidth = 1.2;
    ctx.strokeRect(totBoxX, ry, totBoxW, rowSH);
    ctx.beginPath();
    ctx.moveTo(midX, ry);
    ctx.lineTo(midX, ry + rowSH);
    ctx.stroke();

    ctx.fillStyle = '#0F172A';
    ctx.font = 'bold 18px Cairo, sans-serif';
    ctx.textAlign = isAr ? 'right' : 'left';
    ctx.fillText(sr[0], isAr ? totBoxX + totBoxW - 18 : totBoxX + 18, ry + rowSH / 2 + 6);
    ctx.font = 'bold 19px monospace';
    ctx.textAlign = isAr ? 'left' : 'right';
    ctx.fillText(sr[1], isAr ? totBoxX + 18 : totBoxX + totBoxW - 18, ry + rowSH / 2 + 6);
  });

  // 5B. VERTICAL STACK: Amount in Words (Top) -> Prominent Grand Total Due (Directly Underneath!)
  y += sumH + 22;
  const tafqeetText = formatAmountInWords(invoice.total, invoice.currency || 'SAR', lang);
  ctx.strokeStyle = '#0F172A';
  ctx.lineWidth = 2.5;
  ctx.strokeRect(padX, y, contentW, 168);

  // Top box: Tafqeet
  ctx.fillStyle = isCreditNote ? '#FFF1F2' : '#F0FDFA';
  ctx.fillRect(padX + 1, y + 1, contentW - 2, 78);
  ctx.fillStyle = '#475569';
  ctx.textAlign = 'center';
  ctx.font = 'bold 15px Cairo, sans-serif';
  ctx.fillText(isAr ? 'المبلغ الإجمالي بالحروف (التفقيط):' : 'Total Amount in Words:', W / 2, y + 28);
  ctx.fillStyle = isCreditNote ? '#9F1239' : '#115E59';
  ctx.font = 'bold 21px Cairo, sans-serif';
  ctx.fillText(tafqeetText, W / 2, y + 62);

  // Bottom box directly beneath: Grand Total Due in Numbers
  ctx.fillStyle = isCreditNote ? '#FFE4E6' : '#0F172A';
  ctx.fillRect(padX + 1, y + 80, contentW - 2, 87);
  ctx.fillStyle = isCreditNote ? '#9F1239' : '#5EEAD4';
  ctx.font = 'bold 16px Cairo, sans-serif';
  ctx.fillText(
    isAr ? 'المبلغ الإجمالي المستحق بالأرقام (Grand Total Due)' : 'Grand Total Due (Numbers)',
    W / 2,
    y + 108
  );
  ctx.fillStyle = isCreditNote ? '#881337' : '#FFFFFF';
  ctx.font = 'bold 34px monospace';
  ctx.fillText(`${isCreditNote ? '-' : ''}${formatMoney(invoice.total, invoice.currency, lang)}`, W / 2, y + 150);

  // 6. Permanent Bottom Organization Footer Strip (Anchored at Bottom of Frame)
  const footerY = H - 102;
  ctx.fillStyle = '#F1F5F9';
  ctx.fillRect(36, footerY, W - 72, 66);
  ctx.strokeStyle = '#0F172A';
  ctx.lineWidth = 2.5;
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

  ctx.fillStyle = '#0F172A';
  ctx.textAlign = 'center';
  ctx.font = 'bold 17px Cairo, sans-serif';
  ctx.fillText(orgFooterParts.join('   |   '), W / 2, footerY + 40);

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
