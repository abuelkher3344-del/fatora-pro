import React, { useState, useMemo, useCallback } from 'react';
import {
  Printer,
  Bluetooth,
  Usb,
  Wifi,
  Share2,
  CheckCircle2,
  Sliders,
  FileDown,
  Image as ImageIcon,
  Receipt,
  FileText,
  Loader2,
  Trash2,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import InvoiceDocumentView from './InvoiceDocumentView';
import { generateZatcaTLVBase64 } from '../utils/zatcaQr';
import {
  connectBluetoothPrinter,
  connectUSBPrinter,
  buildEscPosReceiptBytes,
  sendEscPosToHardware,
  triggerSystemPrint,
} from '../utils/escpos';
import { shareOrDownloadInvoiceImage } from '../utils/invoiceImageExport';
import { downloadInvoicePdf, sendInvoicePdfViaWhatsApp } from '../utils/invoicePdfExport';

const PAPER_SIZES = [
  { id: '80mm', ar: 'حراري 80mm (كاشير قياسي)', en: 'Thermal 80mm' },
  { id: '58mm', ar: 'حراري 58mm (بلوتوث محمول)', en: 'Thermal 58mm' },
  { id: 'A4', ar: 'مكتبي رسمي A4 (ليزر/حبر)', en: 'Office A4' },
  { id: 'A5', ar: 'مكتبي مدمج A5', en: 'Compact A5' },
];

export default function PrinterStudio() {
  const {
    lang,
    invoices,
    company,
    printerSettings,
    updatePrinter,
    selectedPrintInvoiceId,
    setSelectedPrintInvoiceId,
    hardwarePrinter,
    setHardwarePrinter,
    deleteInvoice,
    showToast,
  } = useApp();

  const [connecting, setConnecting] = useState(false);
  const [exportingImg, setExportingImg] = useState(false);
  const [exportingPdf, setExportingPdf] = useState(false);
  const [sendingWa, setSendingWa] = useState(false);
  const [latestQrDataUrl, setLatestQrDataUrl] = useState('');
  const handleQrReady = useCallback((url) => setLatestQrDataUrl(url), []);

  const activeInvoice = useMemo(() => {
    const found = invoices.find((i) => i.id === selectedPrintInvoiceId) || invoices[0];
    if (found) return found;
    // Live layout preview stub using the user's real configured company identity when 0 invoices exist yet
    const vatRate = Number(company.defaultVatRate ?? 15);
    const sub = 100;
    const vat = Number(((sub * vatRate) / 100).toFixed(2));
    return {
      id: 'preview-sample',
      isPreviewOnly: true,
      number: 'INV-PREVIEW-001',
      type: 'tax_invoice',
      status: 'draft',
      customerCode: 'CUST-0001',
      customerName: lang === 'ar' ? 'اسم العميل (معاينة)' : 'Customer Name (Preview)',
      customerPhone: '+966 5X XXX XXXX',
      customerVat: '',
      customerAddress: lang === 'ar' ? 'المدينة، الحي، اسم الشارع (معاينة)' : 'City, District, Street (Preview)',
      customerPostalCode: '12214',
      date: new Date().toISOString(),
      currency: company.defaultCurrency || 'SAR',
      vatRate,
      paymentMethod: 'cash',
      discountTotal: 0,
      subtotal: sub,
      vatAmount: vat,
      total: Number((sub + vat).toFixed(2)),
      createdBy: '',
      notes: '',
      items: [
        {
          nameAr: 'صنف / خدمة (معاينة لتصميم الفاتورة)',
          nameEn: 'Sample Item (Invoice Layout Preview)',
          qty: 1,
          price: sub,
          discount: 0,
        },
      ],
    };
  }, [invoices, selectedPrintInvoiceId, company.defaultCurrency, company.defaultVatRate, lang]);

  const handlePairBluetooth = async () => {
    setConnecting(true);
    const res = await connectBluetoothPrinter();
    setConnecting(false);
    if (res.ok) {
      setHardwarePrinter({ type: 'bluetooth', ...res });
      updatePrinter({ connectionMode: 'bluetooth' });
      showToast(`${lang === 'ar' ? 'تم اقتران الطابعة:' : 'Paired printer:'} ${res.deviceName}`);
    } else {
      showToast(res.error, 'info');
    }
  };

  const handlePairUSB = async () => {
    setConnecting(true);
    const res = await connectUSBPrinter();
    setConnecting(false);
    if (res.ok) {
      setHardwarePrinter({ type: 'usb', ...res });
      updatePrinter({ connectionMode: 'usb' });
      showToast(`${lang === 'ar' ? 'تم توصيل طابعة USB:' : 'Connected USB:'} ${res.deviceName}`);
    } else {
      showToast(res.error, 'info');
    }
  };

  const handlePrintWithSize = async (targetPaper = printerSettings.paperSize, isPdfMode = false) => {
    if (!activeInvoice) return;
    const isThermalTarget = targetPaper === '80mm' || targetPaper === '58mm';
    if (isThermalTarget && (printerSettings.connectionMode === 'bluetooth' || printerSettings.connectionMode === 'usb') && hardwarePrinter) {
      const tlv = generateZatcaTLVBase64({
        sellerName: company.nameAr,
        vatNumber: company.vatNumber,
        timestamp: activeInvoice.date,
        invoiceTotal: activeInvoice.total,
        vatTotal: activeInvoice.vatAmount,
      });
      const bytes = buildEscPosReceiptBytes({ company, invoice: activeInvoice, printerSettings, tlvBase64: tlv });
      const res = await sendEscPosToHardware(hardwarePrinter, bytes);
      if (res.ok) {
        showToast(lang === 'ar' ? 'تم إرسال أمر ESC/POS للطابعة الحرارية بنجاح!' : 'Sent ESC/POS job to thermal printer!');
        return;
      }
      showToast(`${res.error} — ${lang === 'ar' ? 'جاري الطباعة عبر النظام' : 'Falling back to system print'}`, 'info');
    }

    if (printerSettings.paperSize !== targetPaper) {
      await updatePrinter({ paperSize: targetPaper });
      // Allow React to re-render #fatora-print-area in the newly chosen paper layout before opening Print dialog
      setTimeout(() => {
        triggerSystemPrint(targetPaper, isPdfMode ? 1 : printerSettings.autoCopies, `FatoraPro-${activeInvoice.number}`);
      }, 180);
    } else {
      triggerSystemPrint(targetPaper, isPdfMode ? 1 : printerSettings.autoCopies, `FatoraPro-${activeInvoice.number}`);
    }
  };

  const handleShareImage = async () => {
    if (!activeInvoice || exportingImg) return;
    setExportingImg(true);
    try {
      const res = await shareOrDownloadInvoiceImage({
        invoice: activeInvoice,
        company,
        printerSettings,
        qrDataUrl: latestQrDataUrl,
        lang,
      });
      if (res.ok && res.mode === 'shared') {
        showToast(lang === 'ar' ? 'تمت مشاركة صورة الفاتورة بنجاح!' : 'Invoice image shared!');
      } else if (res.ok && res.mode === 'downloaded') {
        showToast(lang === 'ar' ? `تم حفظ صورة الفاتورة (${res.filename}) بنجاح!` : `Invoice PNG saved (${res.filename})!`);
      }
    } finally {
      setExportingImg(false);
    }
  };

  const handleSavePdf = async () => {
    if (!activeInvoice || exportingPdf) return;
    setExportingPdf(true);
    try {
      const res = await downloadInvoicePdf({
        invoice: activeInvoice,
        company,
        printerSettings,
        qrDataUrl: latestQrDataUrl,
        lang,
      });
      if (res.ok) {
        showToast(lang === 'ar' ? `تم حفظ ملف PDF بنجاح: ${res.filename}` : `PDF saved: ${res.filename}`);
      }
    } finally {
      setExportingPdf(false);
    }
  };

  const handleSendWhatsAppPdf = async () => {
    if (!activeInvoice || sendingWa) return;
    setSendingWa(true);
    try {
      const res = await sendInvoicePdfViaWhatsApp({
        invoice: activeInvoice,
        company,
        printerSettings,
        qrDataUrl: latestQrDataUrl,
        lang,
      });
      if (res.ok && res.mode === 'whatsapp_pdf') {
        showToast(
          lang === 'ar'
            ? `تم تحميل الفاتورة (${res.filename}) وفتح واتساب العميل (${res.phone || 'اختر جهة الاتصال'}) — أرفق الملف مباشرة!`
            : `PDF (${res.filename}) downloaded & WhatsApp opened (${res.phone || 'select contact'}) — attach directly!`,
          'success'
        );
      }
    } finally {
      setSendingWa(false);
    }
  };

  const handleDeleteCurrentInvoice = async () => {
    if (!activeInvoice || activeInvoice.isPreviewOnly) return;
    const confirmed = window.confirm(
      lang === 'ar'
        ? `تأكيد حذف الفاتورة #${activeInvoice.number}؟\nسيتم أخذ نسخة أمان تلقائية وإرجاع المخزون وتحديث رصيد العميل وتسجيل العملية في سجل الرقابة.`
        : `Confirm deleting Invoice #${activeInvoice.number}? Stock and customer balance will be reversed automatically.`
    );
    if (!confirmed) return;
    await deleteInvoice(activeInvoice.id, 'حذف من شاشة المعاينة والطباعة');
  };

  return (
    <div className="space-y-6 animate-slide-up print-container">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 no-print">
        <div>
          <h1 className="text-2xl font-black text-slate-900 dark:text-white flex items-center gap-2.5">
            <span className="w-10 h-10 rounded-2xl bg-gradient-to-br from-teal-600 to-cyan-600 text-white flex items-center justify-center shadow-md">
              <Printer className="w-5 h-5" />
            </span>
            {lang === 'ar' ? 'إعدادات الطباعة والطابعات (Print Studio)' : 'Advanced Printer & Print Studio'}
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1">
            {lang === 'ar'
              ? 'معاينة فورية للفاتورة قبل الطباعة ودعم كامل لطابعات الكاشير الحرارية 80mm/58mm و A4/A5 والبلوتوث و WebUSB.'
              : 'Live preview with 80mm/58mm thermal receipts, A4/A5 office printing, Web Bluetooth, and WebUSB ESC/POS support.'}
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => handlePrintWithSize('A4', false)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-2xl bg-gradient-to-r from-teal-700 to-emerald-600 hover:brightness-110 text-white font-black text-xs shadow-md transition"
          >
            <FileText className="w-4 h-4" />
            <span>{lang === 'ar' ? 'طباعة A4 رسمية' : 'Print Official A4'}</span>
          </button>

          <button
            type="button"
            onClick={() => handlePrintWithSize('80mm', false)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-2xl bg-slate-900 dark:bg-slate-800 hover:bg-slate-800 text-white font-extrabold text-xs shadow-sm transition"
          >
            <Receipt className="w-4 h-4 text-amber-300" />
            <span>{lang === 'ar' ? 'طباعة إيصال كاشير 80mm' : 'Print 80mm Receipt'}</span>
          </button>

          <button
            type="button"
            disabled={exportingPdf}
            onClick={handleSavePdf}
            className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-2xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white font-extrabold text-xs shadow-sm transition"
          >
            {exportingPdf ? <Loader2 className="w-4 h-4 animate-spin" /> : <FileDown className="w-4 h-4" />}
            <span>{lang === 'ar' ? 'حفظ ملف PDF' : 'Save PDF'}</span>
          </button>

          <button
            type="button"
            disabled={exportingImg}
            onClick={handleShareImage}
            className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-2xl bg-sky-600 hover:bg-sky-700 disabled:opacity-60 text-white font-extrabold text-xs shadow-sm transition"
          >
            {exportingImg ? <Loader2 className="w-4 h-4 animate-spin" /> : <ImageIcon className="w-4 h-4" />}
            <span>{lang === 'ar' ? 'مشاركة صورة' : 'Share Image'}</span>
          </button>

          {activeInvoice && (
            <button
              type="button"
              disabled={sendingWa}
              onClick={handleSendWhatsAppPdf}
              className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-2xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white font-extrabold text-xs shadow-sm transition"
            >
              {sendingWa ? <Loader2 className="w-4 h-4 animate-spin" /> : <Share2 className="w-4 h-4" />}
              <span>{lang === 'ar' ? 'واتساب PDF للعميل' : 'WhatsApp PDF'}</span>
            </button>
          )}

          {activeInvoice && !activeInvoice.isPreviewOnly && (
            <button
              type="button"
              onClick={handleDeleteCurrentInvoice}
              className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-2xl bg-rose-50 hover:bg-rose-100 dark:bg-rose-950/50 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800 font-extrabold text-xs transition"
            >
              <Trash2 className="w-4 h-4" />
              <span>{lang === 'ar' ? 'حذف الفاتورة' : 'Delete'}</span>
            </button>
          )}
        </div>
      </div>

      {/* Split Layout: Controls + Live Preview */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start print-container">
        {/* Left: Controls Panel */}
        <div className="xl:col-span-5 space-y-4 no-print">
          {/* Select Invoice to Preview */}
          <div className="enterprise-card rounded-3xl p-5 space-y-3">
            <label className="text-xs font-black text-slate-700 dark:text-slate-200">
              {lang === 'ar' ? '📄 اختر الفاتورة للمعاينة والطباعة' : '📄 Select Invoice to Preview'}
            </label>
            <select
              value={activeInvoice?.id || ''}
              onChange={(e) => setSelectedPrintInvoiceId(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-extrabold"
            >
              {invoices.length === 0 ? (
                <option value="preview-sample">
                  {lang === 'ar' ? 'معاينة تصميم الفاتورة (لا توجد فواتير صادرة بعد)' : 'Layout Preview (No issued invoices yet)'}
                </option>
              ) : (
                invoices.map((inv) => (
                  <option key={inv.id} value={inv.id}>
                    {inv.number} — {inv.customerName} ({Number(inv.total).toFixed(2)} {inv.currency})
                  </option>
                ))
              )}
            </select>
          </div>

          {/* Paper Size & Hardware Connection */}
          <div className="enterprise-card rounded-3xl p-5 space-y-4">
            <h2 className="text-sm font-black flex items-center gap-2">
              <Sliders className="w-4 h-4 text-teal-600" />
              {lang === 'ar' ? 'نوع الورق واتصال الطابعة' : 'Paper Format & Hardware Connection'}
            </h2>

            <div className="grid grid-cols-2 gap-2">
              {PAPER_SIZES.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => updatePrinter({ paperSize: p.id })}
                  className={`p-3 rounded-2xl border-2 text-start text-xs font-extrabold transition ${
                    printerSettings.paperSize === p.id
                      ? 'border-teal-600 bg-teal-50 dark:bg-teal-950/60 text-teal-800 dark:text-teal-300'
                      : 'border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {p[lang]}
                </button>
              ))}
            </div>

            {/* Hardware Printer Connectors */}
            <div className="grid grid-cols-3 gap-2 pt-2">
              <button
                type="button"
                onClick={() => updatePrinter({ connectionMode: 'system' })}
                className={`flex flex-col items-center gap-1.5 p-3 rounded-2xl border text-[11px] font-extrabold ${
                  printerSettings.connectionMode === 'system'
                    ? 'border-teal-600 bg-teal-50 dark:bg-teal-950/60 text-teal-700 dark:text-teal-300'
                    : 'border-slate-200 dark:border-slate-800'
                }`}
              >
                <Wifi className="w-4 h-4" />
                <span>{lang === 'ar' ? 'النظام / Wi-Fi' : 'System / Wi-Fi'}</span>
              </button>
              <button
                type="button"
                disabled={connecting}
                onClick={handlePairBluetooth}
                className={`flex flex-col items-center gap-1.5 p-3 rounded-2xl border text-[11px] font-extrabold ${
                  printerSettings.connectionMode === 'bluetooth'
                    ? 'border-teal-600 bg-teal-50 dark:bg-teal-950/60 text-teal-700 dark:text-teal-300'
                    : 'border-slate-200 dark:border-slate-800'
                }`}
              >
                <Bluetooth className="w-4 h-4 text-sky-500" />
                <span>{lang === 'ar' ? 'بلوتوث' : 'Bluetooth'}</span>
              </button>
              <button
                type="button"
                disabled={connecting}
                onClick={handlePairUSB}
                className={`flex flex-col items-center gap-1.5 p-3 rounded-2xl border text-[11px] font-extrabold ${
                  printerSettings.connectionMode === 'usb'
                    ? 'border-teal-600 bg-teal-50 dark:bg-teal-950/60 text-teal-700 dark:text-teal-300'
                    : 'border-slate-200 dark:border-slate-800'
                }`}
              >
                <Usb className="w-4 h-4 text-amber-500" />
                <span>WebUSB</span>
              </button>
            </div>

            {hardwarePrinter && (
              <div className="p-2.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-xs font-bold text-emerald-700 dark:text-emerald-300 flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>{lang === 'ar' ? 'طابعة متصلة:' : 'Connected:'} {hardwarePrinter.deviceName}</span>
              </div>
            )}
          </div>

          {/* Receipt & Layout Customization */}
          <div className="enterprise-card rounded-3xl p-5 space-y-4">
            <h2 className="text-sm font-black">{lang === 'ar' ? 'تخصيص تصميم الإيصال والفاتورة' : 'Receipt & Invoice Design'}</h2>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-[11px] font-bold text-slate-500">
                  {lang === 'ar' ? `حجم الخط: ${printerSettings.fontSize}px` : `Font Size: ${printerSettings.fontSize}px`}
                </label>
                <input
                  type="range"
                  min={13}
                  max={22}
                  value={printerSettings.fontSize}
                  onChange={(e) => updatePrinter({ fontSize: Number(e.target.value) })}
                  className="w-full accent-teal-600 mt-1"
                />
              </div>
              <div>
                <label className="text-[11px] font-bold text-slate-500">
                  {lang === 'ar' ? 'عدد النسخ التلقائية' : 'Auto Copies'}
                </label>
                <input
                  type="number"
                  min={1}
                  max={5}
                  value={printerSettings.autoCopies}
                  onChange={(e) => updatePrinter({ autoCopies: Math.max(1, Math.min(5, Number(e.target.value))) })}
                  className="w-full mt-1 px-3 py-1.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-bold"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2">
              {[
                { key: 'showLogo', ar: 'إظهار الشعار', en: 'Show Logo' },
                { key: 'showQR', ar: 'رمز ZATCA QR', en: 'ZATCA QR Code' },
                { key: 'showBarcode', ar: 'إظهار الباركود', en: 'Show Barcode' },
                { key: 'showStamp', ar: 'الختم الرقمي', en: 'Company Stamp' },
                { key: 'showSignature', ar: 'التوقيع الإلكتروني', en: 'Digital Signature' },
                { key: 'silentQuickPrint', ar: 'الطباعة السريعة', en: 'Quick Print Mode' },
              ].map((opt) => (
                <label
                  key={opt.key}
                  className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/70 cursor-pointer text-xs font-bold"
                >
                  <span>{opt[lang]}</span>
                  <input
                    type="checkbox"
                    checked={Boolean(printerSettings[opt.key])}
                    onChange={(e) => updatePrinter({ [opt.key]: e.target.checked })}
                    className="w-4 h-4 accent-teal-600 rounded"
                  />
                </label>
              ))}
            </div>

            <div className="space-y-2">
              <label className="text-[11px] font-bold text-slate-500">
                {lang === 'ar' ? 'الرسالة الترحيبية أسفل الفاتورة (عربي)' : 'Receipt Footer Message (Arabic)'}
              </label>
              <input
                type="text"
                value={printerSettings.footerAr}
                onChange={(e) => updatePrinter({ footerAr: e.target.value })}
                className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs"
              />
              <label className="text-[11px] font-bold text-slate-500">
                {lang === 'ar' ? 'الرسالة الترحيبية أسفل الفاتورة (إنجليزي)' : 'Receipt Footer Message (English)'}
              </label>
              <input
                type="text"
                dir="ltr"
                value={printerSettings.footerEn}
                onChange={(e) => updatePrinter({ footerEn: e.target.value })}
                className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs"
              />
            </div>
          </div>
        </div>

        {/* Right: Live Print Preview */}
        <div className="xl:col-span-7 print-wrapper">
          <div className="rounded-3xl bg-slate-200/70 dark:bg-slate-900/60 border border-slate-300/70 dark:border-slate-800 p-4 sm:p-6 print-wrapper">
            <p className="text-center text-xs font-extrabold text-slate-500 mb-4 no-print">
              👁️ {lang === 'ar' ? `معاينة الطباعة الحية — مقاس (${printerSettings.paperSize})` : `Live Print Preview — (${printerSettings.paperSize})`}
            </p>
            <InvoiceDocumentView
              invoice={activeInvoice}
              company={company}
              printerSettings={printerSettings}
              lang={lang}
              showTlvInspector={true}
              onQrReady={handleQrReady}
            />
          </div>
        </div>
      </div>
    </div>
  );
}
