import QRCode from 'qrcode';

/**
 * ZATCA Phase 1 Standard TLV (Tag-Length-Value) Base64 Encoder.
 * Tags:
 *  1: Seller Name (UTF-8)
 *  2: VAT Registration Number (UTF-8)
 *  3: Invoice Timestamp ISO 8601 (UTF-8, e.g. 2026-12-05T14:30:00Z)
 *  4: Invoice Total with VAT (UTF-8, e.g. "1150.00")
 *  5: VAT Total (UTF-8, e.g. "150.00")
 */
function encodeTLVField(tag, value) {
  const encoder = new TextEncoder();
  const valueBytes = encoder.encode(String(value ?? ''));
  const len = Math.min(255, valueBytes.length);
  const out = new Uint8Array(2 + len);
  out[0] = tag;
  out[1] = len;
  out.set(valueBytes.subarray(0, len), 2);
  return out;
}

export function generateZatcaTLVBase64({
  sellerName,
  vatNumber,
  timestamp,
  invoiceTotal,
  vatTotal,
}) {
  const isoTime = timestamp
    ? new Date(timestamp).toISOString().replace(/\.\d{3}Z$/, 'Z')
    : new Date().toISOString().replace(/\.\d{3}Z$/, 'Z');

  const chunks = [
    encodeTLVField(1, sellerName || 'Fatora Pro Enterprise'),
    encodeTLVField(2, vatNumber || '310123456700003'),
    encodeTLVField(3, isoTime),
    encodeTLVField(4, Number(invoiceTotal || 0).toFixed(2)),
    encodeTLVField(5, Number(vatTotal || 0).toFixed(2)),
  ];

  const totalLength = chunks.reduce((acc, c) => acc + c.length, 0);
  const merged = new Uint8Array(totalLength);
  let offset = 0;
  for (const chunk of chunks) {
    merged.set(chunk, offset);
    offset += chunk.length;
  }

  let binary = '';
  for (let i = 0; i < merged.length; i++) {
    binary += String.fromCharCode(merged[i]);
  }
  return btoa(binary);
}

/**
 * Decodes a ZATCA TLV Base64 string back into the 5 readable fields for verification.
 */
export function decodeZatcaTLV(base64Str) {
  try {
    const binary = atob(base64Str);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    const decoder = new TextDecoder('utf-8');
    const fields = {};
    let idx = 0;
    while (idx + 2 <= bytes.length) {
      const tag = bytes[idx];
      const len = bytes[idx + 1];
      const valBytes = bytes.subarray(idx + 2, idx + 2 + len);
      fields[tag] = decoder.decode(valBytes);
      idx += 2 + len;
    }
    return {
      sellerName: fields[1] || '',
      vatNumber: fields[2] || '',
      timestamp: fields[3] || '',
      invoiceTotal: fields[4] || '',
      vatTotal: fields[5] || '',
    };
  } catch {
    return null;
  }
}

export async function generateQRCodeDataUrl(payload, width = 180) {
  try {
    return await QRCode.toDataURL(String(payload || ''), {
      width,
      margin: 1,
      errorCorrectionLevel: 'M',
      color: {
        dark: '#0F172A',
        light: '#FFFFFF',
      },
    });
  } catch {
    return '';
  }
}
