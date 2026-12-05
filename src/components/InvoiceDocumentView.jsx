import React, { useEffect, useState, useMemo } from 'react';
import { ShieldCheck, Phone, MapPin, Building2, Hash, Calendar, CreditCard } from 'lucide-react';
import { generateZatcaTLVBase64, decodeZatcaTLV, generateQRCodeDataUrl } from '../utils/zatcaQr';
import { DOC_TYPES, PAYMENT_METHODS, INVOICE_STATUS } from '../i18n/translations';
import { formatMoney, formatEnglishDateTime } from '../utils/exportUtils';
import { formatAmountInWords } from '../utils/tafqeet';

export default function InvoiceDocumentView({
  invoice,
  company,
  printerSettings,
  lang = 'ar',
  showTlvInspector = false,
  onQrReady = null,
}) {
  const [qrDataUrl, setQrDataUrl] = useState('');

  const companyDisplayAr = company?.nameAr?.trim() || company?.nameEn?.trim() || 'اسم منشأتك التجارية';
  const companyDisplayEn = company?.nameEn?.trim() || '';

  const tlvBase64 = useMemo(() => {
    if (!invoice) return '';
    return generateZatcaTLVBase64({
      sellerName: company?.nameAr?.trim() || company?.nameEn?.trim() || 'Fatora Pro',
      vatNumber: company?.vatNumber?.trim() || '000000000000000',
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
      if (active) {
        setQrDataUrl(url);
        if (onQrReady) onQrReady(url);
      }
    });
    return () => {
      active = false;
    };
  }, [tlvBase64, onQrReady]);

  if (!invoice) return null;

  const isAr = lang === 'ar';
  const paper = printerSettings?.paperSize || 'A4';
  const isThermal = paper === '80mm' || paper === '58mm';
  const isCreditNote = invoice.type === 'credit_note';
  const fontSize = Number(printerSettings?.fontSize || (isThermal ? 12 : 13));
  const docMeta = DOC_TYPES[invoice.type] || DOC_TYPES.tax_invoice;
  const payMeta = PAYMENT_METHODS[invoice.paymentMethod] || PAYMENT_METHODS.cash;
  const statusMeta = INVOICE_STATUS[invoice.status] || INVOICE_STATUS.paid;
  const isCreditPay = invoice.paymentMethod === 'credit';
  const directPayLabel = isCreditPay
    ? isAr
      ? 'آجل (Credit)'
      : 'Credit (Unpaid)'
    : invoice.paymentMethod === 'cash'
    ? isAr
      ? 'نقدي (Cash)'
      : 'Cash'
    : `${isAr ? 'نقدي / ' : ''}${payMeta[lang]}`;

  const paidAmt = Number(invoice.paidAmount ?? invoice.total ?? 0);
  const dueAmt = Math.max(0, Number((Number(invoice.total || 0) - paidAmt).toFixed(2)));
  const showPaymentStatusBreakdown =
    !isCreditNote && (invoice.status === 'credit' || invoice.status === 'partial' || invoice.status === 'overdue' || dueAmt > 0.01);

  const engDateTime = formatEnglishDateTime(invoice.date);
  const amountInWords = formatAmountInWords(invoice.total, invoice.currency || 'SAR', lang);

  const welcomeFooter =
    isAr
      ? company?.footerAr?.trim() || printerSettings?.footerAr || 'شكراً لتعاملكم معنا'
      : company?.footerEn?.trim() || printerSettings?.footerEn || 'Thank you for your business!';
  const customFooterNotes = company?.customFooterNotes?.trim() || '';

  const containerWidth =
    paper === '58mm'
      ? 'max-w-[264px]'
      : paper === '80mm'
      ? 'max-w-[348px]'
      : paper === 'A5'
      ? 'max-w-[600px]'
      : 'max-w-[820px]';

  return (
    <div className="space-y-3 print-wrapper">
      {/* Official Framed Invoice Container — Elegant Double Geometric Border on A4 / A5 */}
      <div
        id="fatora-print-area"
        dir={isAr ? 'rtl' : 'ltr'}
        style={{ fontSize: `${fontSize}px` }}
        className={`mx-auto w-full ${containerWidth} bg-white text-slate-900 shadow-xl print:shadow-none print:overflow-visible ${
          isThermal
            ? 'font-mono rounded-2xl border border-slate-300 overflow-hidden print:border-0 print:rounded-none'
            : `rounded-2xl print:rounded-none p-1.5 sm:p-2 print:p-1.5 border-2 ${
                isCreditNote ? 'border-rose-800/85' : 'border-slate-800/85'
              }`
        }`}
      >
        {/* Inner Hairline Geometric Frame (A4 / A5) */}
        <div
          className={
            isThermal
              ? 'p-4'
              : `border ${
                  isCreditNote ? 'border-rose-400/70' : 'border-teal-700/45'
                } rounded-xl print:rounded-none overflow-hidden bg-white`
          }
        >
          {/* Top Executive Accent Bar (A4 / A5) */}
          {!isThermal && (
            <div
              className={`h-2 print:h-1.5 w-full bg-gradient-to-l ${
                isCreditNote ? 'from-rose-700 via-rose-600 to-red-500' : 'from-teal-800 via-teal-600 to-emerald-500'
              }`}
            />
          )}

          <div className={isThermal ? '' : 'p-5 sm:p-6 print:p-4'}>
            {/* Header: Dynamic Company Identity + Structured Header Boxes */}
            <div
              className={`flex ${
                isThermal ? 'flex-col items-center text-center gap-2.5' : 'flex-col 2xl:flex-row print:flex-row items-start justify-between gap-3.5 print:gap-3'
              } pb-4 print:pb-2.5 border-b-2 ${isThermal ? 'border-dashed border-slate-300' : 'border-slate-200'}`}
            >
              {/* Seller Identity */}
              <div className={`flex ${isThermal ? 'flex-col items-center' : 'items-start gap-3'} min-w-0`}>
                {printerSettings?.showLogo &&
                  (company?.logoDataUrl ? (
                    <img
                      src={company.logoDataUrl}
                      alt={companyDisplayAr}
                      className={`${isThermal ? 'w-16 h-16' : 'w-20 h-20 print:w-16 print:h-16'} rounded-2xl object-contain border border-slate-200 bg-white p-1 shadow-xs shrink-0`}
                    />
                  ) : (
                    <div
                      className={`${
                        isThermal ? 'w-12 h-12' : 'w-16 h-16 print:w-14 print:h-14'
                      } rounded-2xl bg-gradient-to-br ${
                        isCreditNote ? 'from-rose-700 to-red-600' : 'from-teal-700 to-emerald-600'
                      } text-white flex items-center justify-center shadow-sm shrink-0`}
                    >
                      <Building2 className={isThermal ? 'w-6 h-6' : 'w-8 h-8 print:w-7 print:h-7'} />
                    </div>
                  ))}

                <div className="space-y-0.5 min-w-0">
                  <h2 className="font-black text-base sm:text-xl text-slate-900 leading-tight">
                    {isAr ? companyDisplayAr : companyDisplayEn || companyDisplayAr}
                  </h2>
                  {companyDisplayEn && isAr && <p className="text-[0.84em] font-bold text-slate-500">{companyDisplayEn}</p>}
                  {company?.vatNumber && (
                    <p className="text-[0.8em] text-slate-700 font-semibold pt-0.5">
                      {isAr ? 'الرقم الضريبي (VAT):' : 'VAT No:'}{' '}
                      <span dir="ltr" className="font-mono font-black text-slate-900">
                        {company.vatNumber}
                      </span>
                    </p>
                  )}
                  <div className={`flex flex-wrap ${isThermal ? 'justify-center' : ''} gap-x-3 gap-y-0.5 text-[0.78em] text-slate-500`}>
                    {company?.crNumber && (
                      <span>
                        {isAr ? 'س.ت:' : 'CR:'} <strong className="font-mono text-slate-700">{company.crNumber}</strong>
                      </span>
                    )}
                    {company?.phone && (
                      <span className="inline-flex items-center gap-1 whitespace-nowrap">
                        <Phone className="w-3 h-3 text-teal-700 inline shrink-0" />
                        <span dir="ltr" className="font-mono font-bold text-slate-700 whitespace-nowrap">
                          {company.phone}
                        </span>
                      </span>
                    )}
                  </div>
                  {(company?.addressAr || company?.addressEn) && (
                    <p className="text-[0.76em] text-slate-500 inline-flex items-center gap-1">
                      {!isThermal && <MapPin className="w-3 h-3 text-teal-700 shrink-0" />}
                      <span>{isAr ? company.addressAr || company.addressEn : company.addressEn || company.addressAr}</span>
                    </p>
                  )}
                </div>
              </div>

              {/* Structured Header Boxes: Document Title + Invoice No Box + English Date Box + Cash/Credit Box */}
              <div className={isThermal ? 'w-full pt-2.5 border-t border-dashed border-slate-200 space-y-2' : 'w-full 2xl:w-auto 2xl:min-w-[285px] print:w-auto print:min-w-[285px] space-y-1.5 shrink-0'}>
                <div className={isThermal ? 'text-center' : 'text-center'}>
                  <span
                    className={`inline-block w-full px-3.5 py-1.5 rounded-xl bg-gradient-to-l ${
                      isCreditNote ? 'from-rose-700 to-red-600' : 'from-teal-800 to-emerald-700'
                    } text-white font-black text-[0.86em] shadow-xs`}
                  >
                    {docMeta.ar} | {docMeta.en}
                  </span>
                </div>

                {/* Standalone Prominent Boxes for Invoice Number & English-Numeral Date/Time */}
                <div className={`grid ${isThermal ? 'grid-cols-1 gap-1.5' : 'grid-cols-2 gap-2'}`}>
                  <div className="px-2.5 py-1.5 rounded-xl bg-slate-50 border border-slate-300/90 text-center">
                    <div className="text-[0.68em] font-extrabold text-slate-500 flex items-center justify-center gap-1">
                      <Hash className="w-2.5 h-2.5 text-teal-700" />
                      <span>{isAr ? 'رقم الفاتورة' : 'Invoice No'}</span>
                    </div>
                    <div dir="ltr" className="font-mono font-black text-[0.94em] text-slate-900 mt-0.5 tracking-tight">
                      #{invoice.number}
                    </div>
                  </div>

                  <div className="px-2.5 py-1.5 rounded-xl bg-slate-50 border border-slate-300/90 text-center">
                    <div className="text-[0.68em] font-extrabold text-slate-500 flex items-center justify-center gap-1">
                      <Calendar className="w-2.5 h-2.5 text-teal-700" />
                      <span>{isAr ? 'التاريخ والوقت' : 'Date & Time'}</span>
                    </div>
                    <div dir="ltr" className="font-mono font-bold text-[0.78em] text-slate-900 mt-0.5 whitespace-nowrap">
                      {engDateTime}
                    </div>
                  </div>
                </div>

                {/* Direct Cash / Credit Payment Box */}
                <div
                  className={`px-3 py-1.5 rounded-xl border flex items-center justify-between gap-2 text-[0.76em] font-extrabold ${
                    isCreditPay
                      ? 'bg-amber-50 border-amber-300 text-amber-900'
                      : 'bg-emerald-50 border-emerald-200 text-emerald-900'
                  }`}
                >
                  <span className="inline-flex items-center gap-1">
                    <CreditCard className="w-3 h-3 shrink-0" />
                    <span>
                      {isAr ? 'الدفع:' : 'Pay:'} <strong>{directPayLabel}</strong>
                    </span>
                  </span>
                  {!isCreditNote && (
                    <span
                      className={`px-2 py-0.5 rounded-md text-[0.9em] font-black ${
                        invoice.status === 'paid'
                          ? 'bg-emerald-600 text-white'
                          : invoice.status === 'partial'
                          ? 'bg-sky-600 text-white'
                          : invoice.status === 'credit' || invoice.status === 'overdue'
                          ? 'bg-amber-600 text-white'
                          : 'bg-slate-600 text-white'
                      }`}
                    >
                      {statusMeta[lang]}
                    </span>
                  )}
                </div>
              </div>
            </div>

            {/* Credit Note Reference & Return Reason Banner */}
            {isCreditNote && (invoice.originalInvoiceNumber || invoice.returnReason) && (
              <div
                className={`mt-3.5 ${
                  isThermal
                    ? 'py-2 px-2.5 border border-dashed border-rose-400 rounded-lg bg-rose-50/70'
                    : 'p-3 rounded-xl bg-rose-50/90 border border-rose-200 flex flex-wrap items-center justify-between gap-2'
                } text-[0.84em]`}
              >
                {invoice.originalInvoiceNumber && (
                  <div className="font-extrabold text-rose-900">
                    {isAr ? 'مرجع الفاتورة الأصلية:' : 'Original Invoice Ref:'}{' '}
                    <span dir="ltr" className="font-mono font-black text-rose-700">
                      #{invoice.originalInvoiceNumber}
                    </span>
                  </div>
                )}
                {invoice.returnReason && (
                  <div className="text-rose-800 font-bold">
                    {isAr ? 'سبب الإرجاع:' : 'Return Reason:'} {invoice.returnReason}
                  </div>
                )}
              </div>
            )}

            {/* Dedicated Customer Information Card (Code, Name, Phone, VAT, Detailed Address, Postal Code) */}
            <div
              className={`my-3.5 print:my-2.5 ${
                isThermal
                  ? 'py-2.5 border-y border-dashed border-slate-300 space-y-1'
                  : 'p-3.5 print:p-2.5 rounded-xl bg-slate-50/90 border border-slate-200 flex flex-wrap items-start justify-between gap-3'
              } text-[0.86em]`}
            >
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-[0.78em] font-extrabold uppercase tracking-wide text-teal-700">
                    {isAr ? 'بيانات العميل / Bill To' : 'Customer Details / Bill To'}
                  </span>
                  {invoice.customerCode && invoice.customerCode !== 'CUST-0000' && (
                    <span
                      dir="ltr"
                      className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded-md bg-teal-50 border border-teal-200 text-[0.76em] font-mono font-black text-teal-800"
                    >
                      <Hash className="w-2.5 h-2.5" />
                      {invoice.customerCode}
                    </span>
                  )}
                </div>
                <div className="font-black text-[1.06em] text-slate-900 leading-snug">
                  {invoice.customerName || (isAr ? 'عميل نقدي' : 'Walk-in Customer')}
                </div>
                {invoice.customerPhone && (
                  <div className="flex items-center gap-1.5 text-[0.92em] font-bold text-slate-700">
                    <Phone className="w-3.5 h-3.5 text-teal-700 shrink-0" />
                    <span>{isAr ? 'الهاتف:' : 'Phone:'}</span>
                    <span dir="ltr" className="font-mono font-black text-slate-900 whitespace-nowrap">
                      {invoice.customerPhone}
                    </span>
                  </div>
                )}
                {invoice.customerVat && (
                  <div className="text-[0.84em] text-slate-600">
                    {isAr ? 'الرقم الضريبي للعميل:' : 'Customer VAT:'}{' '}
                    <span dir="ltr" className="font-mono font-bold text-slate-800">
                      {invoice.customerVat}
                    </span>
                  </div>
                )}
                {(invoice.customerAddress || invoice.customerPostalCode) && (
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[0.84em] text-slate-700 pt-0.5">
                    {invoice.customerAddress && (
                      <span className="inline-flex items-center gap-1 font-semibold">
                        <MapPin className="w-3.5 h-3.5 text-teal-700 shrink-0" />
                        <span>{invoice.customerAddress}</span>
                      </span>
                    )}
                    {invoice.customerPostalCode && (
                      <span className="font-bold text-slate-600">
                        {isAr ? 'الرمز البريدي:' : 'Postal Code:'}{' '}
                        <span dir="ltr" className="font-mono font-black text-slate-900">
                          {invoice.customerPostalCode}
                        </span>
                      </span>
                    )}
                  </div>
                )}
              </div>

              {invoice.createdBy && (
                <div className={`text-[0.8em] text-slate-500 ${isThermal ? 'pt-1' : 'text-end'}`}>
                  <span className="block">{isAr ? 'بواسطة:' : 'Issued by:'}</span>
                  <span className="font-extrabold text-slate-800">{invoice.createdBy}</span>
                </div>
              )}
            </div>

            {/* Structured Numbered Items Table (م / #) with Soft Cell Dividers & Calm Zebra Striping */}
            <div className="my-4 print:my-2.5">
              <table
                className={`w-full text-start border-collapse ${
                  isThermal ? '' : 'border border-slate-200/95 rounded-xl overflow-hidden'
                }`}
              >
                <thead>
                  <tr
                    className={
                      isThermal
                        ? 'border-b-2 border-slate-900 text-[0.8em] font-black text-slate-800'
                        : 'bg-slate-900 text-white text-[0.82em] font-black'
                    }
                  >
                    <th
                      className={`py-2.5 print:py-1.5 ${
                        isThermal ? 'pe-1 text-center w-6' : 'px-2.5 text-center w-10 border border-slate-700/80'
                      }`}
                    >
                      {isAr ? 'م' : '#'}
                    </th>
                    <th
                      className={`py-2.5 print:py-1.5 ${
                        isThermal ? 'pe-1.5 text-start' : 'px-3 text-start border border-slate-700/80'
                      }`}
                    >
                      {isAr ? 'البيان / الصنف' : 'Description / Item'}
                    </th>
                    <th
                      className={`py-2.5 print:py-1.5 ${
                        isThermal ? 'px-1 text-center' : 'px-2.5 text-center border border-slate-700/80 w-16'
                      }`}
                    >
                      {isAr ? 'الكمية' : 'Qty'}
                    </th>
                    <th
                      className={`py-2.5 print:py-1.5 ${
                        isThermal ? 'px-1 text-end' : 'px-2.5 text-end border border-slate-700/80 w-24'
                      }`}
                    >
                      {isAr ? 'السعر' : 'Price'}
                    </th>
                    <th
                      className={`py-2.5 print:py-1.5 ${
                        isThermal ? 'ps-1 text-end' : 'px-3 text-end border border-slate-700/80 w-28'
                      }`}
                    >
                      {isAr ? 'المجموع' : 'Total'}
                    </th>
                  </tr>
                </thead>
                <tbody className="text-[0.87em]">
                  {(invoice.items || []).map((item, idx) => {
                    const lineTotal = Math.max(0, Number(item.qty) * Number(item.price) - Number(item.discount || 0));
                    return (
                      <tr
                        key={idx}
                        className={`${
                          isThermal
                            ? 'border-b border-dashed border-slate-200'
                            : idx % 2 === 1
                            ? 'bg-slate-50/85'
                            : 'bg-white'
                        }`}
                      >
                        <td
                          dir="ltr"
                          className={`py-2.5 print:py-1.5 text-center font-mono font-bold text-slate-500 ${
                            isThermal ? 'pe-1' : 'px-2.5 border border-slate-200/80'
                          }`}
                        >
                          {idx + 1}
                        </td>
                        <td
                          className={`py-2.5 print:py-1.5 font-bold text-slate-900 ${
                            isThermal ? 'pe-1.5' : 'px-3 border border-slate-200/80'
                          }`}
                        >
                          <div>{isAr ? item.nameAr : item.nameEn || item.nameAr}</div>
                          {Number(item.discount || 0) > 0 && (
                            <div className="text-[0.78em] text-rose-600 font-semibold">
                              {isAr ? 'خصم الصنف:' : 'Disc:'} -{Number(item.discount).toFixed(2)}
                            </div>
                          )}
                        </td>
                        <td
                          dir="ltr"
                          className={`py-2.5 print:py-1.5 text-center font-mono font-extrabold tabular-nums ${
                            isThermal ? 'px-1' : 'px-2.5 border border-slate-200/80'
                          }`}
                        >
                          {item.qty}
                        </td>
                        <td
                          dir="ltr"
                          className={`py-2.5 print:py-1.5 text-end font-mono tabular-nums text-slate-700 ${
                            isThermal ? 'px-1' : 'px-2.5 border border-slate-200/80'
                          }`}
                        >
                          {Number(item.price).toFixed(2)}
                        </td>
                        <td
                          dir="ltr"
                          className={`py-2.5 print:py-1.5 text-end font-mono font-black tabular-nums text-slate-900 ${
                            isThermal ? 'ps-1' : 'px-3 border border-slate-200/80'
                          }`}
                        >
                          {lineTotal.toFixed(2)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Totals Summary Card + ZATCA QR */}
            <div
              className={`pt-3.5 print:pt-2.5 border-t-2 border-slate-800/80 flex ${
                isThermal ? 'flex-col items-center gap-3' : 'flex-row items-center justify-between gap-6 print:gap-4'
              }`}
            >
              {/* Totals */}
              <div
                className={`${
                  isThermal
                    ? 'w-full'
                    : 'flex-1 max-w-xs ms-auto order-2 p-4 print:p-3 rounded-xl bg-slate-50 border border-slate-200'
                } space-y-1.5 print:space-y-1 text-[0.88em]`}
              >
                <div className="flex justify-between">
                  <span className="text-slate-600 font-semibold">
                    {isAr ? 'المجموع قبل الضريبة:' : 'Subtotal (Excl. VAT):'}
                  </span>
                  <span className="font-mono font-bold tabular-nums">{formatMoney(invoice.subtotal, invoice.currency, lang)}</span>
                </div>
                {Number(invoice.discountTotal || 0) > 0 && (
                  <div className="flex justify-between text-rose-600 font-semibold">
                    <span>{isAr ? 'الخصم:' : 'Discount:'}</span>
                    <span className="font-mono font-bold tabular-nums">-{formatMoney(invoice.discountTotal, invoice.currency, lang)}</span>
                  </div>
                )}
                <div className="flex justify-between">
                  <span className="text-slate-600 font-semibold">
                    {isAr ? `ضريبة القيمة المضافة (${invoice.vatRate ?? 15}%):` : `VAT (${invoice.vatRate ?? 15}%):`}
                  </span>
                  <span className="font-mono font-bold tabular-nums">{formatMoney(invoice.vatAmount, invoice.currency, lang)}</span>
                </div>
                <div
                  className={`flex justify-between pt-2 border-t-2 border-slate-300 text-[1.12em] font-black ${
                    isCreditNote ? 'text-rose-700' : 'text-teal-800'
                  }`}
                >
                  <span>
                    {isCreditNote
                      ? isAr
                        ? 'إجمالي الإشعار الدائن:'
                        : 'Credit Note Total:'
                      : isAr
                      ? 'الإجمالي المستحق:'
                      : 'Grand Total:'}
                  </span>
                  <span className="font-mono tabular-nums">
                    {isCreditNote ? '-' : ''}
                    {formatMoney(invoice.total, invoice.currency, lang)}
                  </span>
                </div>
                {showPaymentStatusBreakdown && (
                  <div className="pt-2 border-t border-dashed border-slate-300 space-y-1 text-[0.86em]">
                    <div className="flex justify-between text-emerald-700 font-bold">
                      <span>{isAr ? 'المدفوع:' : 'Paid:'}</span>
                      <span className="font-mono tabular-nums">{formatMoney(paidAmt, invoice.currency, lang)}</span>
                    </div>
                    <div className="flex justify-between text-rose-700 font-black">
                      <span>{isAr ? 'المتبقي (ذمم آجلة):' : 'Balance Due (Credit):'}</span>
                      <span className="font-mono tabular-nums">{formatMoney(dueAmt, invoice.currency, lang)}</span>
                    </div>
                  </div>
                )}
              </div>

              {/* ZATCA Phase 1 TLV QR Code */}
              {printerSettings?.showQR && qrDataUrl && (
                <div className={`flex flex-col items-center ${isThermal ? '' : 'order-1'}`}>
                  <img
                    src={qrDataUrl}
                    alt="ZATCA TLV QR Code"
                    className={`${paper === '58mm' ? 'w-28 h-28' : 'w-32 h-32 print:w-24 print:h-24'} border-2 border-slate-200 rounded-2xl p-1.5 bg-white shadow-xs`}
                  />
                  <span className="text-[0.72em] font-black text-teal-700 mt-1.5 print:mt-1">ZATCA TLV Base64 QR ✓</span>
                </div>
              )}
            </div>

            {/* Arabic / English Amount-in-Words (التفقيط) Card Right Below Grand Total */}
            <div
              className={`mt-3.5 print:mt-2.5 px-4 py-2.5 print:py-1.5 rounded-xl border text-center ${
                isCreditNote
                  ? 'bg-rose-50/80 border-rose-200 text-rose-900'
                  : 'bg-teal-50/75 border-teal-200/90 text-teal-950'
              }`}
            >
              <span className="text-[0.74em] font-extrabold opacity-75 block mb-0.5">
                {isAr ? 'المبلغ الإجمالي بالحروف (التفقيط):' : 'Amount in Words:'}
              </span>
              <p className="font-black text-[0.94em] leading-relaxed">{amountInWords}</p>
            </div>

            {/* Bank IBAN + Stamp + Digital Signature (A4 / A5) */}
            {!isThermal && (
              <div className="mt-4 print:mt-2.5 pt-3.5 print:pt-2 border-t border-slate-200 grid grid-cols-1 sm:grid-cols-2 gap-4 print:gap-3 items-end">
                <div className="text-[0.82em] space-y-1 print:space-y-0.5">
                  {company?.bankName && <p className="font-extrabold text-slate-800">🏦 {company.bankName}</p>}
                  {company?.iban && (
                    <p className="text-slate-600">
                      IBAN: <span dir="ltr" className="font-mono font-bold text-slate-900">{company.iban}</span>
                    </p>
                  )}
                  {invoice.notes && <p className="text-slate-500 pt-1 print:pt-0.5">📝 {invoice.notes}</p>}
                </div>

                <div className="flex items-center justify-end gap-4">
                  {printerSettings?.showStamp && (
                    <div className="text-center">
                      {company?.stampDataUrl ? (
                        <img src={company.stampDataUrl} alt="Company Stamp" className="h-16 print:h-12 object-contain mx-auto" />
                      ) : (
                        <div className="w-16 h-16 print:w-12 print:h-12 rounded-full border-2 border-dashed border-teal-700/60 flex items-center justify-center text-[9px] font-black text-teal-800 text-center leading-tight p-1 rotate-[-8deg]">
                          {isAr ? 'ختم المنشأة' : 'OFFICIAL STAMP'}
                        </div>
                      )}
                    </div>
                  )}

                  {printerSettings?.showSignature && (
                    <div className="text-center">
                      {company?.signatureDataUrl ? (
                        <img src={company.signatureDataUrl} alt="Signature" className="h-14 print:h-11 max-w-[130px] object-contain mx-auto" />
                      ) : (
                        <div className="w-28 border-b border-slate-400 h-10 print:h-7" />
                      )}
                      <p className="text-[0.72em] text-slate-500 font-bold mt-1">
                        {isAr ? 'التوقيع المعتمد' : 'Authorized Signature'}
                      </p>
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* Barcode Strip */}
            {printerSettings?.showBarcode && (
              <div className="mt-4 print:mt-2.5 pt-3 print:pt-2 border-t border-dashed border-slate-200 flex flex-col items-center">
                <div className="barcode-bars h-8 print:h-6 w-44 opacity-85" />
                <span dir="ltr" className="text-[0.72em] font-mono font-bold tracking-widest text-slate-600 mt-0.5">
                  {invoice.number}
                </span>
              </div>
            )}

            {/* Customizable Detailed Footer (Bank Accounts, Warranty/Return Terms, Branch Contacts) Below Barcode */}
            <div className="mt-3 print:mt-2 pt-2.5 print:pt-1.5 border-t border-slate-200/80 text-center space-y-1.5 print:space-y-1">
              {customFooterNotes && (
                <div className="px-3 py-2 print:py-1.5 rounded-xl bg-slate-50/90 border border-slate-200/80 text-[0.78em] font-semibold text-slate-700 whitespace-pre-line leading-relaxed">
                  {customFooterNotes}
                </div>
              )}
              <p className="text-[0.8em] font-bold text-slate-600">{welcomeFooter}</p>
            </div>
          </div>
        </div>
      </div>

      {/* Optional ZATCA TLV Decoded Inspector */}
      {showTlvInspector && decodedTlv && (
        <div className="max-w-[820px] mx-auto p-4 rounded-2xl bg-teal-50/80 dark:bg-teal-950/40 border border-teal-200 dark:border-teal-800 text-xs space-y-2 no-print">
          <div className="flex items-center justify-between gap-2">
            <span className="font-black text-teal-800 dark:text-teal-300 flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4" />
              {isAr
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
