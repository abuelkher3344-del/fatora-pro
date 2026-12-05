// Hardware Thermal Printer Engine (Web Bluetooth / WebUSB ESC/POS + Dynamic System Print)
import { formatEnglishDateTime } from './exportUtils';

const BT_PRINTER_SERVICES = [
  '000018f0-0000-1000-8000-00805f9b34fb',
  'e7810a71-73ae-499d-8c15-faa9aef0c3f2',
  '49535343-fe7d-4ae5-8fa9-9fafd205e455',
];

export function buildEscPosReceiptBytes({ company, invoice, printerSettings, tlvBase64 }) {
  const encoder = new TextEncoder();
  const parts = [];
  const push = (arr) => parts.push(new Uint8Array(arr));
  const text = (str) => parts.push(encoder.encode(str + '\n'));

  // ESC @ (Initialize printer)
  push([0x1b, 0x40]);
  // Align Center
  push([0x1b, 0x61, 0x01]);
  // Bold ON + Double height
  push([0x1b, 0x45, 0x01]);
  text(company.nameEn || company.nameAr || 'FATORA PRO');
  push([0x1b, 0x45, 0x00]);
  if (company.phone) text(`Tel: ${company.phone}`);
  if (company.vatNumber) text(`VAT: ${company.vatNumber}`);
  if (company.crNumber) text(`CR : ${company.crNumber}`);
  text('--------------------------------');

  // Align Left
  push([0x1b, 0x61, 0x00]);
  text(`${invoice.type === 'credit_note' ? 'Credit Note' : 'Invoice'}: ${invoice.number}`);
  if (invoice.originalInvoiceNumber) text(`Ref Inv: #${invoice.originalInvoiceNumber}`);
  if (invoice.returnReason) text(`Reason : ${invoice.returnReason}`);
  text(`Date   : ${formatEnglishDateTime(invoice.date)}`);
  text(`Pay    : ${(invoice.paymentMethod || 'cash').toUpperCase()} (${(invoice.status || 'paid').toUpperCase()})`);
  text(`Client : ${invoice.customerName || 'Walk-in'}`);
  if (invoice.customerCode && invoice.customerCode !== 'CUST-0000') text(`Code   : ${invoice.customerCode}`);
  if (invoice.customerPhone) text(`Phone  : ${invoice.customerPhone}`);
  if (invoice.customerAddress) text(`Addr   : ${invoice.customerAddress}`);
  if (invoice.customerPostalCode) text(`Postal : ${invoice.customerPostalCode}`);
  text('--------------------------------');

  (invoice.items || []).forEach((item) => {
    const lineTotal = (Number(item.qty) * Number(item.price) - Number(item.discount || 0)).toFixed(2);
    text(`${item.nameEn || item.nameAr}`);
    text(`  ${item.qty} x ${Number(item.price).toFixed(2)} = ${lineTotal}`);
  });

  text('--------------------------------');
  text(`Subtotal : ${Number(invoice.subtotal || 0).toFixed(2)} ${invoice.currency || 'SAR'}`);
  if (Number(invoice.discountTotal || 0) > 0) {
    text(`Discount : -${Number(invoice.discountTotal).toFixed(2)}`);
  }
  text(`VAT (${invoice.vatRate ?? 15}%) : ${Number(invoice.vatAmount || 0).toFixed(2)}`);
  push([0x1b, 0x45, 0x01]);
  text(`TOTAL    : ${Number(invoice.total || 0).toFixed(2)} ${invoice.currency || 'SAR'}`);
  push([0x1b, 0x45, 0x00]);
  text('--------------------------------');

  // Native ESC/POS QR Code (GS ( k) when ZATCA QR enabled
  if (printerSettings?.showQR && tlvBase64) {
    push([0x1b, 0x61, 0x01]);
    const qrBytes = encoder.encode(tlvBase64);
    const pL = (qrBytes.length + 3) & 0xff;
    const pH = ((qrBytes.length + 3) >> 8) & 0xff;
    push([0x1d, 0x28, 0x6b, 0x04, 0x00, 0x31, 0x41, 0x32, 0x00]); // Model 2
    push([0x1d, 0x28, 0x6b, 0x03, 0x00, 0x31, 0x43, 0x05]); // Module size 5
    push([0x1d, 0x28, 0x6b, 0x03, 0x00, 0x31, 0x45, 0x31]); // Error correction M
    push([0x1d, 0x28, 0x6b, pL, pH, 0x31, 0x50, 0x30]);
    parts.push(qrBytes);
    push([0x1d, 0x28, 0x6b, 0x03, 0x00, 0x31, 0x51, 0x30]); // Print QR
  }

  push([0x1b, 0x61, 0x01]);
  if (company?.customFooterNotes) text(company.customFooterNotes);
  text(printerSettings?.footerEn || 'Thank you for your business!');
  // Feed 4 lines & Partial Cut (GS V A)
  push([0x0a, 0x0a, 0x0a, 0x0a, 0x1d, 0x56, 0x41, 0x10]);

  const totalLen = parts.reduce((sum, p) => sum + p.length, 0);
  const buffer = new Uint8Array(totalLen);
  let offset = 0;
  for (const p of parts) {
    buffer.set(p, offset);
    offset += p.length;
  }
  return buffer;
}

export async function connectBluetoothPrinter() {
  if (typeof navigator === 'undefined' || !navigator.bluetooth) {
    return {
      ok: false,
      error: 'Web Bluetooth is only supported on Chrome/Edge (Desktop & Android over HTTPS).',
    };
  }
  try {
    const device = await navigator.bluetooth.requestDevice({
      acceptAllDevices: true,
      optionalServices: BT_PRINTER_SERVICES,
    });
    const server = await device.gatt.connect();
    let characteristic = null;
    for (const svcId of BT_PRINTER_SERVICES) {
      try {
        const service = await server.getPrimaryService(svcId);
        const chars = await service.getCharacteristics();
        characteristic = chars.find((c) => c.properties.write || c.properties.writeWithoutResponse);
        if (characteristic) break;
      } catch {
        // Try next UUID
      }
    }
    return { ok: true, deviceName: device.name || 'Bluetooth Thermal Printer', device, characteristic };
  } catch (err) {
    return { ok: false, error: err?.message || 'Bluetooth pairing cancelled.' };
  }
}

export async function connectUSBPrinter() {
  if (typeof navigator === 'undefined' || !navigator.usb) {
    return {
      ok: false,
      error: 'WebUSB is only supported on Chrome/Edge over HTTPS.',
    };
  }
  try {
    const device = await navigator.usb.requestDevice({ filters: [] });
    await device.open();
    if (device.configuration === null) {
      await device.selectConfiguration(1);
    }
    const iface = device.configuration.interfaces[0];
    await device.claimInterface(iface.interfaceNumber);
    const outEp = iface.alternate.endpoints.find((e) => e.direction === 'out');
    return {
      ok: true,
      deviceName: device.productName || 'USB Thermal Printer',
      device,
      endpointNumber: outEp?.endpointNumber || 1,
    };
  } catch (err) {
    return { ok: false, error: err?.message || 'USB connection cancelled.' };
  }
}

export async function sendEscPosToHardware(connection, bytes) {
  if (!connection) return { ok: false, error: 'No hardware printer connected.' };
  try {
    if (connection.characteristic) {
      const chunkSize = 180;
      for (let i = 0; i < bytes.length; i += chunkSize) {
        const chunk = bytes.slice(i, i + chunkSize);
        await connection.characteristic.writeValue(chunk);
      }
      return { ok: true };
    }
    if (connection.device && connection.endpointNumber) {
      await connection.device.transferOut(connection.endpointNumber, bytes);
      return { ok: true };
    }
    return { ok: false, error: 'Printer connected, but no writable ESC/POS endpoint detected.' };
  } catch (err) {
    return { ok: false, error: err?.message || 'Failed sending ESC/POS bytes.' };
  }
}

export function triggerSystemPrint(paperSize = 'A4', copies = 1, docTitle = '') {
  const styleId = 'fatora-dynamic-page-style';
  let styleEl = document.getElementById(styleId);
  if (!styleEl) {
    styleEl = document.createElement('style');
    styleEl.id = styleId;
    document.head.appendChild(styleEl);
  }

  let pageRule = '@page { size: A4 portrait; margin: 6mm; }';
  let areaRule = '#fatora-print-area { width: 100% !important; max-width: 100% !important; }';

  if (paperSize === 'A5') {
    pageRule = '@page { size: A5 portrait; margin: 5mm; }';
    areaRule = '#fatora-print-area { width: 100% !important; max-width: 100% !important; }';
  } else if (paperSize === '80mm') {
    pageRule = '@page { size: 80mm auto; margin: 2mm; }';
    areaRule = '#fatora-print-area { width: 76mm !important; max-width: 76mm !important; }';
  } else if (paperSize === '58mm') {
    pageRule = '@page { size: 58mm auto; margin: 2mm; }';
    areaRule = '#fatora-print-area { width: 54mm !important; max-width: 54mm !important; }';
  }

  styleEl.textContent = `@media print { ${pageRule} ${areaRule} }`;

  const runPrint = () => {
    const prevTitle = document.title;
    if (docTitle) document.title = docTitle;
    try {
      const count = Math.max(1, Math.min(5, Number(copies) || 1));
      for (let i = 0; i < count; i++) {
        window.print();
      }
    } finally {
      if (docTitle) setTimeout(() => { document.title = prevTitle; }, 400);
    }
  };

  // Ensure QR/Logo images inside #fatora-print-area are fully decoded before opening print dialog
  const printArea = document.getElementById('fatora-print-area');
  const imgs = printArea ? [...printArea.querySelectorAll('img')] : [];
  const pending = imgs
    .filter((img) => !img.complete)
    .map(
      (img) =>
        new Promise((resolve) => {
          img.addEventListener('load', resolve, { once: true });
          img.addEventListener('error', resolve, { once: true });
          setTimeout(resolve, 600);
        })
    );

  if (pending.length > 0) {
    Promise.all(pending).then(() => requestAnimationFrame(runPrint));
  } else {
    requestAnimationFrame(runPrint);
  }
}
