/**
 * 100% Offline Pure-JS A4 PDF Generator & Direct WhatsApp PDF Sender.
 * - Embeds our high-resolution Arabic-shaped Canvas invoice directly into a valid ISO PDF 1.4 A4 document.
 * - Zero external dependencies, works 100% offline, never mangles Arabic RTL shaping.
 * - Formats customer phone numbers automatically to international WhatsApp format (e.g. 0553643000 -> 966553643000).
 */
import { renderInvoiceToCanvas } from './invoiceImageExport';
import { generateZatcaTLVBase64, generateQRCodeDataUrl } from './zatcaQr';
import { normalizeWhatsAppPhone, formatMoney } from './exportUtils';

function base64ToUint8Array(base64) {
  const bin = atob(base64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) {
    bytes[i] = bin.charCodeAt(i);
  }
  return bytes;
}

/**
 * Wraps a JPEG byte array into a standards-compliant A4 PDF 1.4 binary Blob.
 */
function buildPdfFromJpeg(jpegBytes, imgWidthPx, imgHeightPx) {
  const enc = new TextEncoder();
  const pageW = 595.28; // A4 width in points
  const pageH = 841.89; // A4 height in points

  // Scale image proportionally to fit A4 cleanly
  const scale = Math.min(pageW / imgWidthPx, pageH / imgHeightPx);
  const drawW = (imgWidthPx * scale).toFixed(2);
  const drawH = (imgHeightPx * scale).toFixed(2);
  const offsetX = ((pageW - Number(drawW)) / 2).toFixed(2);
  const offsetY = (pageH - Number(drawH)).toFixed(2);

  const chunks = [];
  const offsets = [];
  let byteLen = 0;

  const pushStr = (s) => {
    const b = enc.encode(s);
    chunks.push(b);
    byteLen += b.length;
  };
  const pushBytes = (b) => {
    chunks.push(b);
    byteLen += b.length;
  };

  pushStr('%PDF-1.4\n%\xFF\xFF\xFF\xFF\n');

  // Obj 1: Catalog
  offsets.push(byteLen);
  pushStr('1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n');

  // Obj 2: Pages
  offsets.push(byteLen);
  pushStr('2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n');

  // Obj 3: Page
  offsets.push(byteLen);
  pushStr(
    `3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pageW} ${pageH}] /Resources << /XObject << /Im0 4 0 R >> >> /Contents 5 0 R >>\nendobj\n`
  );

  // Obj 4: JPEG Image XObject
  offsets.push(byteLen);
  pushStr(
    `4 0 obj\n<< /Type /XObject /Subtype /Image /Width ${imgWidthPx} /Height ${imgHeightPx} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpegBytes.length} >>\nstream\n`
  );
  pushBytes(jpegBytes);
  pushStr('\nendstream\nendobj\n');

  // Obj 5: Content Stream
  const contentStream = `q\n${drawW} 0 0 ${drawH} ${offsetX} ${offsetY} cm\n/Im0 Do\nQ\n`;
  offsets.push(byteLen);
  pushStr(`5 0 obj\n<< /Length ${contentStream.length} >>\nstream\n${contentStream}endstream\nendobj\n`);

  // XRef table
  const xrefOffset = byteLen;
  pushStr(`xref\n0 ${offsets.length + 1}\n`);
  pushStr('0000000000 65535 f \n');
  for (const off of offsets) {
    pushStr(`${String(off).padStart(10, '0')} 00000 n \n`);
  }

  pushStr(`trailer\n<< /Size ${offsets.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF`);

  return new Blob(chunks, { type: 'application/pdf' });
}

async function ensureQrDataUrl(invoice, company, existingQr) {
  if (existingQr) return existingQr;
  try {
    const tlv = generateZatcaTLVBase64({
      sellerName: company?.nameAr?.trim() || company?.nameEn?.trim() || 'Fatora Pro',
      vatNumber: company?.vatNumber?.trim() || '000000000000000',
      timestamp: invoice.date,
      invoiceTotal: invoice.total,
      vatTotal: invoice.vatAmount,
    });
    return await generateQRCodeDataUrl(tlv, 180);
  } catch {
    return '';
  }
}

export async function renderInvoiceToPdfBlob({ invoice, company, printerSettings, qrDataUrl, lang = 'ar' }) {
  const resolvedQr = await ensureQrDataUrl(invoice, company, qrDataUrl);
  const canvas = await renderInvoiceToCanvas({
    invoice,
    company,
    printerSettings: { showLogo: true, showQR: true, ...(printerSettings || {}) },
    qrDataUrl: resolvedQr,
    lang,
  });

  const dataUrl = canvas.toDataURL('image/jpeg', 0.93);
  const base64 = dataUrl.split(',')[1];
  const jpegBytes = base64ToUint8Array(base64);
  return buildPdfFromJpeg(jpegBytes, canvas.width, canvas.height);
}

export async function downloadInvoicePdf({ invoice, company, printerSettings, qrDataUrl, lang = 'ar' }) {
  const blob = await renderInvoiceToPdfBlob({ invoice, company, printerSettings, qrDataUrl, lang });
  const filename = `Invoice-${invoice.number || 'FatoraPro'}.pdf`;
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1500);
  return { ok: true, filename, blob };
}

/**
 * Direct WhatsApp PDF Flow:
 * 1. Generates formatted A4 PDF of the invoice.
 * 2. Normalizes customer phone to international format (e.g. 0553643000 -> 966553643000).
 * 3. Uses native Web Share API with PDF file when supported on mobile, OR downloads the PDF immediately
 *    and opens WhatsApp directly on the customer's number with a concise PDF attachment message.
 */
export async function sendInvoicePdfViaWhatsApp({ invoice, company, printerSettings, qrDataUrl, lang = 'ar' }) {
  const isAr = lang === 'ar';
  const blob = await renderInvoiceToPdfBlob({ invoice, company, printerSettings, qrDataUrl, lang });
  const filename = `Invoice-${invoice.number || 'FatoraPro'}.pdf`;
  const pdfFile = new File([blob], filename, { type: 'application/pdf' });

  const defaultCountry = invoice?.currency === 'AED' ? '971' : '966';
  const phone = normalizeWhatsAppPhone(invoice?.customerPhone, defaultCountry);
  const compName = company?.nameAr?.trim() || company?.nameEn?.trim() || (isAr ? 'فاتورة برو' : 'Fatora Pro');
  const totalFormatted = formatMoney(invoice.total, invoice.currency || 'SAR', lang);

  const caption = isAr
    ? `مرحباً ${invoice.customerName || 'عميلنا العزيز'}، مرفق لكم الفاتورة رقم #${invoice.number} الصادرة من ${compName} بإجمالي ${totalFormatted} (ملف PDF: ${filename}).`
    : `Hello ${invoice.customerName || 'Valued Customer'}, please find attached Invoice #${invoice.number} from ${compName} totaling ${totalFormatted} (PDF: ${filename}).`;

  // Try native file share on mobile devices (allows sending PDF directly into WhatsApp on Android/iOS)
  const isMobile = typeof navigator !== 'undefined' && /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);
  if (isMobile && navigator.canShare && navigator.canShare({ files: [pdfFile] })) {
    try {
      await navigator.share({
        title: `${compName} - ${invoice.number}`,
        text: caption,
        files: [pdfFile],
      });
      return { ok: true, mode: 'native_share', filename, phone };
    } catch (err) {
      if (err?.name === 'AbortError') return { ok: true, mode: 'cancelled', filename, phone };
    }
  }

  // Desktop / Fallback: Download the PDF file immediately + open WhatsApp directly on customer's international number
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 2000);

  const waUrl = phone
    ? `https://wa.me/${phone}?text=${encodeURIComponent(caption)}`
    : `https://wa.me/?text=${encodeURIComponent(caption)}`;
  window.open(waUrl, '_blank', 'noopener,noreferrer');

  return { ok: true, mode: 'whatsapp_pdf', filename, phone, waUrl };
}
