/**
 * 100% Offline High-Resolution PNG Invoice Renderer & Share Utility.
 * Renders a crisp, framed executive A4 PNG directly via HTML5 Canvas (zero external CDN dependencies)
 * and uses Web Share API (mobile/TWA) or direct PNG download (desktop).
 */
import { DOC_TYPES, PAYMENT_METHODS, INVOICE_STATUS } from '../i18n/translations';
import { formatMoney, formatEnglishDateTime } from './exportUtils';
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

function wrapText(ctx, text, maxWidth) {
  const words = String(text || '').split(/\s+/);
  const lines = [];
  let current = '';
  for (const w of words) {
    const test = current ? `${current} ${w}` : w;
    if (ctx.measureText(test).width > maxWidth && current) {
      lines.push(current);
      current = w;
    } else {
      current = test;
    }
  }
  if (current) lines.push(current);
  return lines;
}

export async function renderInvoiceToPngBlob({ invoice, company, printerSettings, qrDataUrl, lang = 'ar' }) {
  const isAr = lang === 'ar';
  const isCreditNote = invoice.type === 'credit_note';
  const docMeta = DOC_TYPES[invoice.type] || DOC_TYPES.tax_invoice;
  const payMeta = PAYMENT_METHODS[invoice.paymentMethod] || PAYMENT_METHODS.cash;
  const statusMeta = INVOICE_STATUS[invoice.status] || INVOICE_STATUS.paid;

  const items = invoice.items || [];
  const W = 1240;
  const H = Math.max(1680, 1280 + items.length * 64);

  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  ctx.direction = isAr ? 'rtl' : 'ltr';

  // White paper background
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, W, H);

  // Outer elegant double geometric border
  ctx.strokeStyle = isCreditNote ? '#BE123C' : '#0F172A';
  ctx.lineWidth = 4;
  ctx.strokeRect(24, 24, W - 48, H - 48);
  ctx.strokeStyle = isCreditNote ? '#FDA4AF' : '#0F766E';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(34, 34, W - 68, H - 68);

  // Top gradient bar inside frame
  const grad = ctx.createLinearGradient(36, 0, W - 36, 0);
  if (isCreditNote) {
    grad.addColorStop(0, '#BE123C');
    grad.addColorStop(1, '#E11D48');
  } else {
    grad.addColorStop(0, '#0F766E');
    grad.addColorStop(1, '#10B981');
  }
  ctx.fillStyle = grad;
  ctx.fillRect(36, 36, W - 72, 16);

  const [logoImg, qrImg] = await Promise.all([
    printerSettings?.showLogo && company?.logoDataUrl ? loadImage(company.logoDataUrl) : Promise.resolve(null),
    printerSettings?.showQR && qrDataUrl ? loadImage(qrDataUrl) : Promise.resolve(null),
  ]);

  const padX = 72;
  let y = 84;

  // Company Identity (Right in RTL)
  const compName = company?.nameAr?.trim() || company?.nameEn?.trim() || (isAr ? 'فاتورة برو' : 'Fatora Pro');
  if (logoImg) {
    const logoX = isAr ? W - padX - 110 : padX;
    ctx.drawImage(logoImg, logoX, y, 110, 110);
  }
  const textAnchorX = isAr ? W - padX - (logoImg ? 130 : 0) : padX + (logoImg ? 130 : 0);
  ctx.textAlign = isAr ? 'right' : 'left';
  ctx.fillStyle = '#0F172A';
  ctx.font = 'bold 34px Cairo, "Segoe UI", sans-serif';
  ctx.fillText(compName, textAnchorX, y + 36);

  ctx.fillStyle = '#475569';
  ctx.font = '600 20px Cairo, "Segoe UI", sans-serif';
  let metaY = y + 68;
  if (company?.vatNumber) {
    ctx.fillText(`${isAr ? 'الرقم الضريبي (VAT):' : 'VAT:'} ${company.vatNumber}`, textAnchorX, metaY);
    metaY += 28;
  }
  if (company?.phone) {
    ctx.fillText(`${isAr ? 'الهاتف:' : 'Tel:'} ${company.phone}`, textAnchorX, metaY);
    metaY += 28;
  }
  if (company?.addressAr || company?.addressEn) {
    ctx.fillText(isAr ? company.addressAr || company.addressEn : company.addressEn || company.addressAr, textAnchorX, metaY);
  }

  // Document Header Boxes (Left in RTL): Doc Badge, Invoice No Box, English Date Box, Payment Box
  const boxX = isAr ? padX : W - padX - 420;
  ctx.fillStyle = isCreditNote ? '#BE123C' : '#0F766E';
  ctx.beginPath();
  ctx.roundRect(boxX, y, 420, 48, 12);
  ctx.fill();
  ctx.fillStyle = '#FFFFFF';
  ctx.textAlign = 'center';
  ctx.font = 'bold 21px Cairo, "Segoe UI", sans-serif';
  ctx.fillText(`${docMeta.ar} | ${docMeta.en}`, boxX + 210, y + 32);

  // Box 1: Invoice No + Box 2: Date (English digits)
  ctx.fillStyle = '#F8FAFC';
  ctx.strokeStyle = '#CBD5E1';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.roundRect(boxX, y + 58, 204, 62, 10);
  ctx.fill();
  ctx.stroke();

  ctx.beginPath();
  ctx.roundRect(boxX + 216, y + 58, 204, 62, 10);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#64748B';
  ctx.font = '700 14px Cairo, "Segoe UI", sans-serif';
  ctx.fillText(isAr ? 'رقم الفاتورة' : 'Invoice No', boxX + 318, y + 80);
  ctx.fillText(isAr ? 'التاريخ والوقت' : 'Date & Time', boxX + 102, y + 80);

  ctx.fillStyle = '#0F172A';
  ctx.font = 'bold 19px monospace';
  ctx.fillText(`#${invoice.number}`, boxX + 318, y + 107);
  ctx.font = 'bold 14px monospace';
  ctx.fillText(formatEnglishDateTime(invoice.date), boxX + 102, y + 106);

  // Payment Type & Status Pill
  ctx.fillStyle = invoice.paymentMethod === 'credit' ? '#FEF3C7' : '#ECFDF5';
  ctx.strokeStyle = invoice.paymentMethod === 'credit' ? '#F59E0B' : '#10B981';
  ctx.beginPath();
  ctx.roundRect(boxX, y + 130, 420, 38, 10);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = invoice.paymentMethod === 'credit' ? '#92400E' : '#065F46';
  ctx.font = 'bold 17px Cairo, "Segoe UI", sans-serif';
  ctx.fillText(`${isAr ? 'الدفع:' : 'Pay:'} ${payMeta[lang]}  •  ${statusMeta[lang]}`, boxX + 210, y + 155);

  // Divider
  y = 286;
  ctx.strokeStyle = '#CBD5E1';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(padX, y);
  ctx.lineTo(W - padX, y);
  ctx.stroke();

  // Customer Card
  y += 22;
  ctx.fillStyle = '#F8FAFC';
  ctx.strokeStyle = '#E2E8F0';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.roundRect(padX, y, W - padX * 2, 134, 14);
  ctx.fill();
  ctx.stroke();

  const custX = isAr ? W - padX - 24 : padX + 24;
  ctx.textAlign = isAr ? 'right' : 'left';
  ctx.fillStyle = '#0F766E';
  ctx.font = 'bold 17px Cairo, "Segoe UI", sans-serif';
  const codeTxt = invoice.customerCode && invoice.customerCode !== 'CUST-0000' ? `   [#${invoice.customerCode}]` : '';
  ctx.fillText(`${isAr ? 'بيانات العميل / Bill To' : 'Customer Details'}${codeTxt}`, custX, y + 32);

  ctx.fillStyle = '#0F172A';
  ctx.font = 'bold 24px Cairo, "Segoe UI", sans-serif';
  ctx.fillText(invoice.customerName || (isAr ? 'عميل نقدي' : 'Walk-in'), custX, y + 68);

  ctx.fillStyle = '#334155';
  ctx.font = '600 18px Cairo, "Segoe UI", sans-serif';
  const subDetails = [
    invoice.customerPhone ? `${isAr ? 'الهاتف:' : 'Phone:'} ${invoice.customerPhone}` : '',
    invoice.customerVat ? `${isAr ? 'الضريبي:' : 'VAT:'} ${invoice.customerVat}` : '',
    invoice.customerAddress ? invoice.customerAddress : '',
    invoice.customerPostalCode ? `${isAr ? 'الرمز البريدي:' : 'Postal:'} ${invoice.customerPostalCode}` : '',
  ]
    .filter(Boolean)
    .join('   |   ');
  if (subDetails) ctx.fillText(subDetails, custX, y + 104);

  // Numbered Zebra-Striped Items Table
  y += 164;
  const tableW = W - padX * 2;
  ctx.fillStyle = '#0F172A';
  ctx.beginPath();
  ctx.roundRect(padX, y, tableW, 50, 10);
  ctx.fill();

  const cols = isAr
    ? [
        { label: 'م', x: W - padX - 30, align: 'center' },
        { label: 'البيان / الصنف', x: W - padX - 80, align: 'right' },
        { label: 'الكمية', x: padX + 410, align: 'center' },
        { label: 'السعر', x: padX + 250, align: 'center' },
        { label: 'المجموع', x: padX + 90, align: 'center' },
      ]
    : [
        { label: '#', x: padX + 30, align: 'center' },
        { label: 'Description', x: padX + 80, align: 'left' },
        { label: 'Qty', x: W - padX - 380, align: 'center' },
        { label: 'Price', x: W - padX - 230, align: 'center' },
        { label: 'Total', x: W - padX - 85, align: 'center' },
      ];

  ctx.fillStyle = '#FFFFFF';
  ctx.font = 'bold 19px Cairo, "Segoe UI", sans-serif';
  cols.forEach((c) => {
    ctx.textAlign = c.align;
    ctx.fillText(c.label, c.x, y + 32);
  });

  y += 50;
  items.forEach((item, idx) => {
    const rowH = 54;
    ctx.fillStyle = idx % 2 === 1 ? '#F8FAFC' : '#FFFFFF';
    ctx.fillRect(padX, y, tableW, rowH);
    ctx.strokeStyle = '#E2E8F0';
    ctx.lineWidth = 1;
    ctx.strokeRect(padX, y, tableW, rowH);

    const lineTotal = Math.max(0, Number(item.qty) * Number(item.price) - Number(item.discount || 0));
    ctx.fillStyle = '#0F172A';
    ctx.font = 'bold 18px Cairo, "Segoe UI", sans-serif';

    ctx.textAlign = cols[0].align;
    ctx.fillText(String(idx + 1), cols[0].x, y + 34);
    ctx.textAlign = cols[1].align;
    ctx.fillText(isAr ? item.nameAr : item.nameEn || item.nameAr, cols[1].x, y + 34);
    ctx.font = 'bold 18px monospace';
    ctx.textAlign = cols[2].align;
    ctx.fillText(String(item.qty), cols[2].x, y + 34);
    ctx.textAlign = cols[3].align;
    ctx.fillText(Number(item.price).toFixed(2), cols[3].x, y + 34);
    ctx.textAlign = cols[4].align;
    ctx.fillText(lineTotal.toFixed(2), cols[4].x, y + 34);
    y += rowH;
  });

  // Totals + ZATCA QR
  y += 32;
  if (qrImg) {
    const qrX = isAr ? W - padX - 210 : padX;
    ctx.strokeStyle = '#CBD5E1';
    ctx.lineWidth = 2;
    ctx.strokeRect(qrX, y, 210, 210);
    ctx.drawImage(qrImg, qrX + 8, y + 8, 194, 194);
    ctx.fillStyle = '#0F766E';
    ctx.textAlign = 'center';
    ctx.font = 'bold 15px monospace';
    ctx.fillText('ZATCA TLV Base64 QR ✓', qrX + 105, y + 234);
  }

  const totW = 540;
  const totX = isAr ? padX : W - padX - totW;
  ctx.fillStyle = '#F8FAFC';
  ctx.strokeStyle = '#CBD5E1';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.roundRect(totX, y, totW, 200, 16);
  ctx.fill();
  ctx.stroke();

  const drawRow = (lbl, val, rowY, bold = false, color = '#0F172A') => {
    ctx.fillStyle = color;
    ctx.font = `${bold ? 'bold 24px' : '600 19px'} Cairo, "Segoe UI", sans-serif`;
    ctx.textAlign = isAr ? 'right' : 'left';
    ctx.fillText(lbl, isAr ? totX + totW - 24 : totX + 24, rowY);
    ctx.textAlign = isAr ? 'left' : 'right';
    ctx.fillText(val, isAr ? totX + 24 : totX + totW - 24, rowY);
  };

  drawRow(isAr ? 'المجموع قبل الضريبة:' : 'Subtotal:', formatMoney(invoice.subtotal, invoice.currency, lang), y + 44);
  drawRow(
    isAr ? `ضريبة القيمة المضافة (${invoice.vatRate ?? 15}%):` : `VAT (${invoice.vatRate ?? 15}%):`,
    formatMoney(invoice.vatAmount, invoice.currency, lang),
    y + 88
  );
  ctx.strokeStyle = '#CBD5E1';
  ctx.beginPath();
  ctx.moveTo(totX + 20, y + 114);
  ctx.lineTo(totX + totW - 20, y + 114);
  ctx.stroke();
  drawRow(
    isCreditNote ? (isAr ? 'إجمالي الإشعار الدائن:' : 'Credit Note Total:') : isAr ? 'الإجمالي المستحق:' : 'Grand Total:',
    `${isCreditNote ? '-' : ''}${formatMoney(invoice.total, invoice.currency, lang)}`,
    y + 160,
    true,
    isCreditNote ? '#BE123C' : '#0F766E'
  );

  // Arabic Tafqeet Card
  y += 262;
  const tafqeetText = formatAmountInWords(invoice.total, invoice.currency || 'SAR', lang);
  ctx.fillStyle = isCreditNote ? '#FFF1F2' : '#F0FDFA';
  ctx.strokeStyle = isCreditNote ? '#FECDD3' : '#99F6E4';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.roundRect(padX, y, tableW, 64, 14);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = isCreditNote ? '#9F1239' : '#115E59';
  ctx.textAlign = 'center';
  ctx.font = 'bold 21px Cairo, "Segoe UI", sans-serif';
  ctx.fillText(tafqeetText, W / 2, y + 40);

  // Custom Footer at bottom
  y += 104;
  const footerBlock =
    company?.customFooterNotes?.trim() ||
    (isAr ? company?.footerAr || printerSettings?.footerAr : company?.footerEn || printerSettings?.footerEn) ||
    'شكراً لتعاملكم معنا';
  ctx.fillStyle = '#475569';
  ctx.font = '600 17px Cairo, "Segoe UI", sans-serif';
  ctx.textAlign = 'center';
  const footerLines = footerBlock
    .split(/\n/)
    .flatMap((line) => wrapText(ctx, line, tableW - 40))
    .slice(0, 4);
  footerLines.forEach((line, i) => {
    ctx.fillText(line, W / 2, y + i * 28);
  });

  return await new Promise((resolve) => canvas.toBlob((blob) => resolve(blob), 'image/png', 1.0));
}

export async function shareOrDownloadInvoiceImage({ invoice, company, printerSettings, qrDataUrl, lang = 'ar' }) {
  const blob = await renderInvoiceToPngBlob({ invoice, company, printerSettings, qrDataUrl, lang });
  if (!blob) return { ok: false, mode: 'error' };
  const filename = `Invoice-${invoice.number || 'FatoraPro'}.png`;
  const file = new File([blob], filename, { type: 'image/png' });

  // Use native Web Share API with file when supported (Android TWA / Mobile Chrome / Safari)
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

  // Instant clean PNG download fallback on Desktop
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return { ok: true, mode: 'downloaded', filename };
}
