import React, { useEffect, useState, useMemo } from 'react';
import { ShieldCheck } from 'lucide-react';
import { generateZatcaTLVBase64, decodeZatcaTLV, generateQRCodeDataUrl } from '../utils/zatcaQr';
import { DOC_TYPES, PAYMENT_METHODS } from '../i18n/translations';
import { formatMoney } from '../utils/exportUtils';

export default function InvoiceDocumentView({
  invoice,
  company,
  printerSettings,
  lang = 'ar',
  showTlvInspector = false,
}) {
  const [qrDataUrl, setQrDataUrl] = useState('');

  const tlvBase64 = useMemo(() => {
    if (!invoice) return '';
    return generateZatcaTLVBase64({
      sellerName: company?.nameAr || company?.nameEn || 'Fatora Pro',
      vatNumber: company?.vatNumber || '310482915600003',
      timestamp: invoice.date,
      invoiceTotal: invoice.total,
      vatTotal: invoice.vatAmount,
    });
  }, [invoice, company]);

  const decodedTlv = useMemo(() => (tlvBase64 ? decodeZatcaTLV(tlvBase64) : null), [tlvBase64]);

  useEffect(() => {
    let active = true;
    if (!tlvBase64) return;
    generateQRCodeDataUrl(tlvBase64, 180).then((url) => {
      if (active) setQrDataUrl(url);
    });
    return () => {
      active = false;
    };
  }, [tlvBase64]);

  if (!invoice) return null;

  const paper = printerSettings?.paperSize || '80mm';
  const isThermal = paper === '80mm' || paper === '58mm';
  const fontSize = Number(printerSettings?.fontSize || (isThermal ? 12 : 13));
  const docMeta = DOC_TYPES[invoice.type] || DOC_TYPES.tax_invoice;
  const payMeta = PAYMENT_METHODS[invoice.paymentMethod] || PAYMENT_METHODS.cash;

  const containerWidth =
    paper === '58mm'
      ? 'max-w-[260px]'
      : paper === '80mm'
      ? 'max-w-[340px]'
      : paper === 'A5'
      ? 'max-w-[560px]'
      : 'max-w-[780px]';

  return (
    <div className="space-y-3">
      <div
        id="fatora-print-area"
        dir={lang === 'ar' ? 'rtl' : 'ltr'}
        style={{ fontSize: `${fontSize}px` }}
        className={`mx-auto w-full ${containerWidth} bg-white text-slate-900 rounded-2xl border border-slate-200 shadow-lg ${
          isThermal ? 'p-4 font-mono' : 'p-6 sm:p-8'
        }`}
      >
        {/* Header */}
        <div
          className={`flex ${
            isThermal ? 'flex-col items-center text-center gap-2' : 'flex-row items-start justify-between gap-4'
          } pb-4 border-b-2 border-dashed border-slate-200`}
        >
          <div className={`flex ${isThermal ? 'flex-col items-center' : 'items-center gap-3.5'}`}>
            {printerSettings?.showLogo && (
              <img
                src={company?.logoDataUrl || './icons/icon-192x192.png'}
                alt="Logo"
                className={`${isThermal ? 'w-14 h-14' : 'w-16 h-16'} rounded-2xl object-contain border border-slate-200 bg-slate-50`}
              />
            )}
            <div>
              <h2 className="font-black text-base sm:text-lg text-slate-900 leading-tight">
                {company?.nameAr}
              </h2>
              {company?.nameEn && (
                <p className="text-[0.85em] font-bold text-slate-500">{company.nameEn}</p>
              )}
              <p className="text-[0.8em] text-slate-600 mt-0.5">
                {lang === 'ar' ? 'الرقم الضريبي (VAT):' : 'VAT No:'}{' '}
                <span dir="ltr" className="font-extrabold">
                  {company?.vatNumber}
                </span>
              </p>
              {company?.crNumber && (
                <p className="text-[0.78em] text-slate-500">
                  {lang === 'ar' ? 'السجل التجاري (CR):' : 'CR:'} {company.crNumber}
                </p>
              )}
              {!isThermal && company?.addressAr && (
                <p className="text-[0.78em] text-slate-500 mt-0.5">
                  {lang === 'ar' ? company.addressAr : company.addressEn || company.addressAr}
                </p>
              )}
            </div>
          </div>

          <div className={isThermal ? 'w-full pt-2 border-t border-dashed border-slate-200' : 'text-end'}>
            <span className="inline-block px-3 py-1 rounded-lg bg-teal-700 text-white font-black text-[0.85em]">
              {docMeta.ar} | {docMeta.en}
            </span>
            <p className="font-black text-[0.95em] mt-1.5" dir="ltr">
              #{invoice.number}
            </p>
            <p className="text-[0.8em] text-slate-600">
              {new Date(invoice.date).toLocaleString(lang === 'ar' ? 'ar-SA' : 'en-GB')}
            </p>
            <p className="text-[0.78em] font-bold text-slate-700 mt-0.5">
              {lang === 'ar' ? 'الدفع:' : 'Payment:'} {payMeta[lang]}
            </p>
          </div>
        </div>

        {/* Customer Block */}
        <div className="py-3 border-b border-dashed border-slate-200 flex flex-wrap justify-between gap-2 text-[0.88em]">
          <div>
            <span className="text-slate-500 font-bold">{lang === 'ar' ? 'العميل:' : 'Bill To:'} </span>
            <span className="font-extrabold text-slate-900">{invoice.customerName}</span>
            {invoice.customerVat && (
              <p className="text-[0.85em] text-slate-600">
                {lang === 'ar' ? 'الرقم الضريبي للعميل:' : 'Customer VAT:'}{' '}
                <span dir="ltr" className="font-bold">
                  {invoice.customerVat}
                </span>
              </p>
            )}
          </div>
          {invoice.createdBy && (
            <div className="text-[0.85em] text-slate-500">
              {lang === 'ar' ? 'الموظف:' : 'Issued by:'} <span className="font-bold text-slate-700">{invoice.createdBy}</span>
            </div>
          )}
        </div>

        {/* Items Table */}
        <div className="py-3">
          <table className="w-full text-start border-collapse">
            <thead>
              <tr className="border-b-2 border-slate-900 text-[0.82em] font-black text-slate-700">
                <th className="py-1.5 text-start">{lang === 'ar' ? 'الصنف' : 'Item'}</th>
                <th className="py-1.5 text-center">{lang === 'ar' ? 'الكمية' : 'Qty'}</th>
                <th className="py-1.5 text-end">{lang === 'ar' ? 'السعر' : 'Price'}</th>
                <th className="py-1.5 text-end">{lang === 'ar' ? 'المجموع' : 'Total'}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-dashed divide-slate-200 text-[0.88em]">
              {(invoice.items || []).map((item, idx) => {
                const lineTotal = Math.max(0, Number(item.qty) * Number(item.price) - Number(item.discount || 0));
                return (
                  <tr key={idx}>
                    <td className="py-2 pe-2 font-bold text-slate-900">
                      <div>{lang === 'ar' ? item.nameAr : item.nameEn || item.nameAr}</div>
                      {Number(item.discount || 0) > 0 && (
                        <div className="text-[0.78em] text-rose-600">
                          {lang === 'ar' ? 'خصم:' : 'Disc:'} -{Number(item.discount).toFixed(2)}
                        </div>
                      )}
                    </td>
                    <td className="py-2 text-center font-bold">{item.qty}</td>
                    <td className="py-2 text-end tabular-nums">{Number(item.price).toFixed(2)}</td>
                    <td className="py-2 text-end font-extrabold tabular-nums">{lineTotal.toFixed(2)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {/* Totals + ZATCA QR */}
        <div
          className={`pt-3 border-t-2 border-slate-900 flex ${
            isThermal ? 'flex-col items-center gap-3' : 'flex-row items-center justify-between gap-6'
          }`}
        >
          {/* Totals */}
          <div className={`${isThermal ? 'w-full' : 'flex-1 max-w-xs ms-auto order-2'} space-y-1.5 text-[0.9em]`}>
            <div className="flex justify-between">
              <span className="text-slate-600">{lang === 'ar' ? 'المجموع قبل الضريبة:' : 'Subtotal (Excl. VAT):'}</span>
              <span className="font-bold tabular-nums">{formatMoney(invoice.subtotal, invoice.currency, lang)}</span>
            </div>
            {Number(invoice.discountTotal || 0) > 0 && (
              <div className="flex justify-between text-rose-600">
                <span>{lang === 'ar' ? 'خصم الفاتورة:' : 'Invoice Discount:'}</span>
                <span className="font-bold tabular-nums">-{formatMoney(invoice.discountTotal, invoice.currency, lang)}</span>
              </div>
            )}
            <div className="flex justify-between">
              <span className="text-slate-600">
                {lang === 'ar' ? `ضريبة القيمة المضافة (${invoice.vatRate ?? 15}%):` : `VAT (${invoice.vatRate ?? 15}%):`}
              </span>
              <span className="font-bold tabular-nums">{formatMoney(invoice.vatAmount, invoice.currency, lang)}</span>
            </div>
            <div className="flex justify-between pt-2 border-t border-slate-300 text-[1.12em] font-black text-teal-800">
              <span>{lang === 'ar' ? 'الإجمالي المستحق:' : 'Grand Total:'}</span>
              <span className="tabular-nums">{formatMoney(invoice.total, invoice.currency, lang)}</span>
            </div>
          </div>

          {/* ZATCA Phase 1 TLV QR Code */}
          {printerSettings?.showQR && qrDataUrl && (
            <div className={`flex flex-col items-center ${isThermal ? '' : 'order-1'}`}>
              <img
                src={qrDataUrl}
                alt="ZATCA TLV QR Code"
                className={`${paper === '58mm' ? 'w-28 h-28' : 'w-32 h-32'} border border-slate-200 rounded-xl p-1 bg-white`}
              />
              <span className="text-[0.72em] font-extrabold text-teal-700 mt-1">
                ZATCA TLV Base64 QR ✓
              </span>
            </div>
          )}
        </div>

        {/* Bank IBAN + Stamp + Digital Signature (A4 / A5) */}
        {!isThermal && (
          <div className="mt-5 pt-4 border-t border-slate-200 grid grid-cols-1 sm:grid-cols-2 gap-4 items-end">
            <div className="text-[0.82em] space-y-1">
              {company?.bankName && (
                <p className="font-extrabold text-slate-800">🏦 {company.bankName}</p>
              )}
              {company?.iban && (
                <p className="text-slate-600">
                  IBAN: <span dir="ltr" className="font-mono font-bold text-slate-900">{company.iban}</span>
                </p>
              )}
              {invoice.notes && <p className="text-slate-500 pt-1">📝 {invoice.notes}</p>}
            </div>

            <div className="flex items-center justify-end gap-4">
              {printerSettings?.showStamp && (
                <div className="text-center">
                  {company?.stampDataUrl ? (
                    <img src={company.stampDataUrl} alt="Company Stamp" className="h-16 object-contain mx-auto" />
                  ) : (
                    <div className="w-16 h-16 rounded-full border-2 border-dashed border-teal-700/70 flex items-center justify-center text-[9px] font-black text-teal-800 text-center leading-tight p-1 rotate-[-8deg]">
                      {lang === 'ar' ? 'ختم معتمد ZATCA' : 'OFFICIAL STAMP'}
                    </div>
                  )}
                </div>
              )}

              {printerSettings?.showSignature && (
                <div className="text-center">
                  {company?.signatureDataUrl ? (
                    <img src={company.signatureDataUrl} alt="Signature" className="h-14 max-w-[130px] object-contain mx-auto" />
                  ) : (
                    <div className="w-28 border-b border-slate-400 h-10" />
                  )}
                  <p className="text-[0.72em] text-slate-500 font-bold mt-1">
                    {lang === 'ar' ? 'التوقيع المعتمد' : 'Authorized Signature'}
                  </p>
                </div>
              )}
            </div>
          </div>
        )}

        {/* Barcode Strip */}
        {printerSettings?.showBarcode && (
          <div className="mt-4 pt-3 border-t border-dashed border-slate-200 flex flex-col items-center">
            <div className="barcode-bars h-8 w-44 opacity-85" />
            <span dir="ltr" className="text-[0.72em] font-mono font-bold tracking-widest text-slate-600 mt-0.5">
              {invoice.number}
            </span>
          </div>
        )}

        {/* Welcome Footer */}
        <p className="mt-3 text-center text-[0.78em] font-bold text-slate-500">
          {lang === 'ar' ? printerSettings?.footerAr : printerSettings?.footerEn}
        </p>
      </div>

      {/* Optional ZATCA TLV Decoded Inspector (non-printed verification card) */}
      {showTlvInspector && decodedTlv && (
        <div className="max-w-[780px] mx-auto p-4 rounded-2xl bg-teal-50/80 dark:bg-teal-950/40 border border-teal-200 dark:border-teal-800 text-xs space-y-2 no-print">
          <div className="flex items-center justify-between gap-2">
            <span className="font-black text-teal-800 dark:text-teal-300 flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4" />
              {lang === 'ar'
                ? 'فاحص تشفير ZATCA TLV Base64 (الحقول الـ 5 القياسية المقروءة فعلياً):'
                : 'ZATCA TLV Base64 Live Verification (All 5 Standard Tags):'}
            </span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2">
            <div className="p-2 rounded-xl bg-white dark:bg-slate-900 border border-teal-200/70 dark:border-teal-900">
              <p className="text-[10px] text-slate-400 font-bold">Tag 1: Seller</p>
              <p className="font-bold truncate">{decodedTlv.sellerName}</p>
            </div>
            <div className="p-2 rounded-xl bg-white dark:bg-slate-900 border border-teal-200/70 dark:border-teal-900">
              <p className="text-[10px] text-slate-400 font-bold">Tag 2: VAT No</p>
              <p dir="ltr" className="font-mono font-bold truncate">{decodedTlv.vatNumber}</p>
            </div>
            <div className="p-2 rounded-xl bg-white dark:bg-slate-900 border border-teal-200/70 dark:border-teal-900">
              <p className="text-[10px] text-slate-400 font-bold">Tag 3: ISO Time</p>
              <p dir="ltr" className="font-mono font-bold truncate">{decodedTlv.timestamp}</p>
            </div>
            <div className="p-2 rounded-xl bg-white dark:bg-slate-900 border border-teal-200/70 dark:border-teal-900">
              <p className="text-[10px] text-slate-400 font-bold">Tag 4: Total</p>
              <p dir="ltr" className="font-mono font-bold">{decodedTlv.invoiceTotal}</p>
            </div>
            <div className="p-2 rounded-xl bg-white dark:bg-slate-900 border border-teal-200/70 dark:border-teal-900">
              <p className="text-[10px] text-slate-400 font-bold">Tag 5: VAT</p>
              <p dir="ltr" className="font-mono font-bold">{decodedTlv.vatTotal}</p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
