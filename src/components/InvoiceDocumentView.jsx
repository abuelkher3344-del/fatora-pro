import React, { useEffect, useState, useMemo } from 'react';
import { ShieldCheck, Phone, MapPin, Building2, Hash, Calendar, CreditCard, User, Mail } from 'lucide-react';
import { generateZatcaTLVBase64, decodeZatcaTLV, generateQRCodeDataUrl } from '../utils/zatcaQr';
import { DOC_TYPES, PAYMENT_METHODS, INVOICE_STATUS } from '../i18n/translations';
import { formatMoney, formatEnglishDateTime, computeItemPaidAmount } from '../utils/exportUtils';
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
  const fontSize = Math.max(15, Number(printerSettings?.fontSize || (isThermal ? 15 : 16)));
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

  const paidAmt = Number(invoice.paidAmount ?? (invoice.status === 'credit' ? 0 : invoice.total ?? 0));
  const dueAmt = Math.max(0, Number((Number(invoice.total || 0) - paidAmt).toFixed(2)));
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

  const frameBorderColor = isCreditNote ? 'border-rose-400' : 'border-slate-400';
  const innerBorderColor = isCreditNote ? 'border-rose-300' : 'border-slate-300';
  const gridBorder = 'border-slate-300';

  return (
    <div className="space-y-3 print-wrapper">
      {/* 1. Complete Elegant Outer Frame (Light Soft Gray Border) wrapping ALL 4 sides in Preview & Print/PDF */}
      <div
        id="fatora-print-area"
        dir={isAr ? 'rtl' : 'ltr'}
        style={{ fontSize: `${fontSize}px` }}
        className={`mx-auto w-full ${containerWidth} bg-white text-slate-800 shadow-xl print:shadow-none print:overflow-visible ${
          isThermal
            ? 'font-mono rounded-2xl border-2 border-slate-400 overflow-hidden print:rounded-none'
            : `rounded-xl print:rounded-none p-1.5 print:p-1 border-2 ${frameBorderColor}`
        }`}
      >
        {/* Inner Hairline Frame */}
        <div
          className={
            isThermal
              ? 'p-3.5'
              : `border ${innerBorderColor} rounded-lg print:rounded-none overflow-hidden bg-white flex flex-col`
          }
        >
          {/* Executive Top Accent Bar (Soft Gray/Teal) */}
          {!isThermal && (
            <div
              className={`h-1.5 w-full bg-gradient-to-l ${
                isCreditNote ? 'from-rose-400 via-rose-500 to-rose-400' : 'from-slate-400 via-teal-500 to-slate-400'
              }`}
            />
          )}

          {/* Main Ruled Document Body */}
          <div className={isThermal ? 'space-y-2.5' : 'p-4 sm:p-5 print:p-3.5 space-y-3 print:space-y-2'}>
            {/* 2. TOP HEADER: Framed & Divided Organization Box + Independent Framed Invoice No & English Date/Time Box */}
            <div
              className={`grid ${
                isThermal
                  ? 'grid-cols-1 gap-2'
                  : 'grid-cols-1 2xl:grid-cols-12 print:grid-cols-12 gap-3 print:gap-2.5 items-stretch'
              }`}
            >
              {/* Organization Framed & Subdivided Box */}
              <div
                className={`${
                  isThermal ? '' : '2xl:col-span-7 print:col-span-7'
                } border-2 border-slate-400 rounded-lg print:rounded-none overflow-hidden flex flex-col justify-between bg-white`}
              >
                {/* Top Sub-box: Logo + Organization Name */}
                <div className={`p-3 print:p-2 flex ${isThermal ? 'flex-col items-center text-center' : 'items-center gap-3'} bg-slate-50/90 border-b ${gridBorder}`}>
                  {printerSettings?.showLogo &&
                    (company?.logoDataUrl ? (
                      <img
                        src={company.logoDataUrl}
                        alt={companyDisplayAr}
                        className={`${isThermal ? 'w-14 h-14' : 'w-16 h-16 print:w-14 print:h-14'} rounded-xl object-contain border border-slate-300 bg-white p-1 shrink-0`}
                      />
                    ) : (
                      <div
                        className={`${
                          isThermal ? 'w-11 h-11' : 'w-14 h-14 print:w-12 print:h-12'
                        } rounded-xl bg-gradient-to-br ${
                          isCreditNote ? 'from-rose-700 to-red-600' : 'from-slate-600 to-teal-700'
                        } text-white flex items-center justify-center shrink-0`}
                      >
                        <Building2 className={isThermal ? 'w-5 h-5' : 'w-7 h-7 print:w-6 print:h-6'} />
                      </div>
                    ))}
                  <div className="min-w-0 flex-1">
                    <div className="text-[0.95em] font-extrabold text-teal-700 uppercase tracking-wide">
                      {isAr ? 'بيانات المؤسسة / المنشأة' : 'Organization Details'}
                    </div>
                    <h2 className="font-black text-[1.42em] sm:text-[1.48em] print:text-[1.42em] text-slate-800 leading-tight">
                      {isAr ? companyDisplayAr : companyDisplayEn || companyDisplayAr}
                    </h2>
                    {companyDisplayEn && isAr && (
                      <p className="text-[1.02em] font-bold text-slate-600 leading-tight mt-0.5">{companyDisplayEn}</p>
                    )}
                  </div>
                </div>

                {/* Bottom Sub-grid: Ruled Cells for CR Number (س.ت), Phone, and VAT */}
                <table className="w-full border-collapse text-[1.02em]">
                  <tbody>
                    <tr>
                      <td className={`px-2.5 py-2 print:py-1.5 border-e ${gridBorder} w-1/2`}>
                        <span className="block text-[0.95em] font-extrabold text-slate-500">
                          {isAr ? 'السجل التجاري (س.ت)' : 'CR Number'}
                        </span>
                        <span dir="ltr" className="font-mono font-black text-slate-800 inline-block">
                          {company?.crNumber?.trim() || '—'}
                        </span>
                      </td>
                      <td className="px-2.5 py-2 print:py-1.5 w-1/2">
                        <span className="block text-[0.95em] font-extrabold text-slate-500">
                          {isAr ? 'رقم الهاتف' : 'Phone'}
                        </span>
                        <span dir="ltr" className="font-mono font-black text-slate-800 inline-flex items-center gap-1 whitespace-nowrap">
                          <Phone className="w-4 h-4 text-teal-700 shrink-0" />
                          {company?.phone?.trim() || '—'}
                        </span>
                      </td>
                    </tr>
                    {company?.vatNumber?.trim() && (
                      <tr className={`border-t ${gridBorder} bg-slate-50/70`}>
                        <td colSpan={2} className="px-2.5 py-2 print:py-1.5">
                          <span className="font-extrabold text-slate-600">{isAr ? 'الرقم الضريبي (VAT): ' : 'VAT No: '}</span>
                          <span dir="ltr" className="font-mono font-black text-slate-800 inline-block">
                            {company.vatNumber}
                          </span>
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>

              {/* Independent Framed Invoice Metadata Box: Document Title + Invoice No Box + English Date/Time Box */}
              <div
                className={`${
                  isThermal ? '' : '2xl:col-span-5 print:col-span-5'
                } border-2 border-slate-400 rounded-lg print:rounded-none overflow-hidden flex flex-col justify-between bg-white`}
              >
                {/* Tax Invoice Title Header (Light Soft Gray) */}
                <div
                  className={`px-3 py-2.5 print:py-2 text-center font-black text-[1.15em] ${
                    isCreditNote
                      ? 'bg-rose-100 text-rose-800 border-b-2 border-rose-300'
                      : 'bg-slate-200 text-slate-800 border-b-2 border-slate-300'
                  }`}
                >
                  {docMeta.ar} | {docMeta.en}
                </div>

                {/* Ruled Invoice No, Strict English Date/Time (with Seconds), and Payment Mode */}
                <table className="w-full border-collapse flex-1 text-[1.04em]">
                  <tbody>
                    {/* Standalone Clearly Framed Invoice No Row */}
                    <tr className={`border-t ${gridBorder}`}>
                      <td className={`px-2.5 py-2 print:py-1.5 bg-slate-100 font-extrabold text-slate-700 border-e ${gridBorder} w-[40%]`}>
                        <span className="inline-flex items-center gap-1">
                          <Hash className="w-4 h-4 text-teal-700 shrink-0" />
                          <span>{isAr ? 'رقم الفاتورة' : 'Invoice No'}</span>
                        </span>
                      </td>
                      <td className="px-2.5 py-2 print:py-1.5 text-center bg-white">
                        <span dir="ltr" className="font-mono font-black text-[1.2em] text-slate-800 tracking-tight inline-block">
                          #{invoice.number}
                        </span>
                      </td>
                    </tr>

                    {/* Strict English-Only Date & Time with Seconds: YYYY/MM/DD - hh:mm:ss AM/PM */}
                    <tr className={`border-t ${gridBorder}`}>
                      <td className={`px-2.5 py-2 print:py-1.5 bg-slate-100 font-extrabold text-slate-700 border-e ${gridBorder}`}>
                        <span className="inline-flex items-center gap-1">
                          <Calendar className="w-4 h-4 text-teal-700 shrink-0" />
                          <span>{isAr ? 'التاريخ والوقت' : 'Date & Time'}</span>
                        </span>
                      </td>
                      <td className="px-2 py-2 print:py-1.5 text-center bg-white">
                        <span dir="ltr" className="font-mono font-black text-[1.04em] text-slate-800 whitespace-nowrap inline-block">
                          {engDateTime}
                        </span>
                      </td>
                    </tr>

                    {/* Direct Cash / Credit Payment Indicator */}
                    <tr className={`border-t ${gridBorder}`}>
                      <td className={`px-2.5 py-2 print:py-1.5 bg-slate-100 font-extrabold text-slate-700 border-e ${gridBorder}`}>
                        <span className="inline-flex items-center gap-1">
                          <CreditCard className="w-4 h-4 text-teal-700 shrink-0" />
                          <span>{isAr ? 'طريقة الدفع' : 'Payment'}</span>
                        </span>
                      </td>
                      <td
                        className={`px-2 py-2 print:py-1.5 text-center font-extrabold ${
                          isCreditPay ? 'bg-amber-50 text-amber-900' : 'bg-emerald-50 text-emerald-900'
                        }`}
                      >
                        <div className="inline-flex items-center justify-center gap-1.5 flex-wrap">
                          <span>{directPayLabel}</span>
                          {!isCreditNote && (
                            <span
                              className={`px-2 py-0.5 rounded text-[0.94em] font-black ${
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
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>

            {/* Credit Note Reference Banner (when credit_note) */}
            {isCreditNote && (invoice.originalInvoiceNumber || invoice.returnReason) && (
              <div className="border border-rose-500 rounded-lg print:rounded-none bg-rose-50 px-3 py-1.5 flex flex-wrap items-center justify-between gap-2 text-[0.82em]">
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

            {/* 3. CUSTOMER DETAILS BOX: Independent Ruled Frame with Light Soft Gray Header & Larger Fonts */}
            <div className="border-2 border-slate-400 rounded-lg print:rounded-none overflow-x-auto print:overflow-visible">
              <div className={`px-3 py-2 print:py-1.5 bg-slate-200 text-slate-800 border-b border-slate-300 flex items-center justify-between gap-2 text-[1.04em] font-black`}>
                <span className="inline-flex items-center gap-1.5">
                  <User className="w-4 h-4 text-teal-700" />
                  <span>{isAr ? 'بيانات العميل | Customer Details' : 'Customer Details | Bill To'}</span>
                </span>
                <div className="flex items-center gap-2">
                  {invoice.customerCode && invoice.customerCode !== 'CUST-0000' && (
                    <span dir="ltr" className="px-2 py-0.5 rounded bg-white/80 text-slate-800 border border-slate-300 font-mono text-[0.95em]">
                      #{invoice.customerCode}
                    </span>
                  )}
                  {invoice.createdBy && (
                    <span className="text-[0.95em] font-bold text-slate-700">
                      {isAr ? `بواسطة: ${invoice.createdBy}` : `By: ${invoice.createdBy}`}
                    </span>
                  )}
                </div>
              </div>

              <table className="w-full border-collapse text-[1.05em]">
                <tbody>
                  {/* Row 1: Customer Name | Phone Number */}
                  <tr className={`border-b ${gridBorder}`}>
                    <td className={`px-2.5 py-2 print:py-1.5 bg-slate-100 font-extrabold text-slate-700 border-e ${gridBorder} w-[18%]`}>
                      {isAr ? 'اسم العميل' : 'Customer Name'}
                    </td>
                    <td className={`px-2.5 py-2 print:py-1.5 font-black text-slate-800 border-e ${gridBorder} w-[38%]`}>
                      {invoice.customerName || (isAr ? 'عميل نقدي' : 'Walk-in Customer')}
                    </td>
                    <td className={`px-2.5 py-2 print:py-1.5 bg-slate-100 font-extrabold text-slate-700 border-e ${gridBorder} w-[18%]`}>
                      <span className="inline-flex items-center gap-1">
                        <Phone className="w-4 h-4 text-teal-700 shrink-0" />
                        <span>{isAr ? 'رقم الهاتف' : 'Phone'}</span>
                      </span>
                    </td>
                    <td className="px-2.5 py-2 print:py-1.5 font-mono font-black text-slate-800 w-[26%]">
                      <span dir="ltr" className="inline-block whitespace-nowrap">
                        {invoice.customerPhone?.trim() || '—'}
                      </span>
                    </td>
                  </tr>

                  {/* Row 2: Address & District | Postal Code */}
                  <tr className={invoice.customerVat ? `border-b ${gridBorder}` : ''}>
                    <td className={`px-2.5 py-2 print:py-1.5 bg-slate-100 font-extrabold text-slate-700 border-e ${gridBorder}`}>
                      <span className="inline-flex items-center gap-1">
                        <MapPin className="w-4 h-4 text-teal-700 shrink-0" />
                        <span>{isAr ? 'العنوان والحي' : 'Address & District'}</span>
                      </span>
                    </td>
                    <td className={`px-2.5 py-2 print:py-1.5 font-bold text-slate-800 border-e ${gridBorder}`}>
                      {invoice.customerAddress?.trim() || '—'}
                    </td>
                    <td className={`px-2.5 py-2 print:py-1.5 bg-slate-100 font-extrabold text-slate-700 border-e ${gridBorder}`}>
                      <span className="inline-flex items-center gap-1">
                        <Mail className="w-4 h-4 text-teal-700 shrink-0" />
                        <span>{isAr ? 'الرمز البريدي' : 'Postal Code'}</span>
                      </span>
                    </td>
                    <td className="px-2.5 py-2 print:py-1.5 font-mono font-black text-slate-800">
                      <span dir="ltr" className="inline-block">
                        {invoice.customerPostalCode?.trim() || '—'}
                      </span>
                    </td>
                  </tr>

                  {/* Optional Row 3: Customer VAT Number (if provided) */}
                  {invoice.customerVat && (
                    <tr className="bg-slate-50/70">
                      <td className={`px-2.5 py-1.5 print:py-1 bg-slate-100 font-extrabold text-slate-700 border-e ${gridBorder}`}>
                        {isAr ? 'الرقم الضريبي للعميل' : 'Customer VAT'}
                      </td>
                      <td colSpan={3} className="px-2.5 py-1.5 print:py-1 font-mono font-bold text-slate-800">
                        <span dir="ltr" className="inline-block">
                          {invoice.customerVat}
                        </span>
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>

            {/* 4. ITEMS TABLE: Full Grid Borders, Light Soft Gray Header & Larger Crisp Fonts */}
            <div className="border-2 border-slate-400 rounded-lg print:rounded-none overflow-x-auto print:overflow-visible">
              <table className="w-full text-start border-collapse">
                <thead>
                  <tr className="bg-slate-200 text-slate-800 text-[1.05em] font-black">
                    <th className={`py-2.5 print:py-2 px-1.5 text-center border border-slate-300 ${isThermal ? 'w-7' : 'w-11'}`}>
                      {isAr ? 'م' : '#'}
                    </th>
                    <th className="py-2.5 print:py-2 px-2.5 text-start border border-slate-300">
                      {isAr ? 'البيان / الصنف' : 'Description / Item'}
                    </th>
                    <th className={`py-2.5 print:py-2 px-1.5 text-center border border-slate-300 ${isThermal ? 'w-12' : 'w-16'}`}>
                      {isAr ? 'الكمية' : 'Qty'}
                    </th>
                    <th className={`py-2.5 print:py-2 px-2 text-center border border-slate-300 ${isThermal ? 'w-16' : 'w-24'}`}>
                      {isAr ? 'السعر' : 'Price'}
                    </th>
                    <th className={`py-2.5 print:py-2 px-2 text-center border border-slate-300 ${isThermal ? 'w-16' : 'w-24'}`}>
                      {isAr ? 'المدفوع' : 'Paid'}
                    </th>
                    <th className={`py-2.5 print:py-2 px-2 text-center border border-slate-300 ${isThermal ? 'w-18' : 'w-28'}`}>
                      {isAr ? 'المجموع' : 'Total'}
                    </th>
                  </tr>
                </thead>
                <tbody className="text-[1.06em]">
                  {(invoice.items || []).map((item, idx) => {
                    const lineTotal = Math.max(0, Number(item.qty) * Number(item.price) - Number(item.discount || 0));
                    const linePaid = computeItemPaidAmount(item, lineTotal, invoice);
                    return (
                      <tr key={idx} className={idx % 2 === 1 ? 'bg-slate-50' : 'bg-white'}>
                        <td dir="ltr" className={`py-2.5 print:py-2 px-1.5 text-center font-mono font-black text-slate-700 border ${gridBorder}`}>
                          {idx + 1}
                        </td>
                        <td className={`py-2.5 print:py-2 px-2.5 font-bold text-slate-800 border ${gridBorder}`}>
                          <div>{isAr ? item.nameAr : item.nameEn || item.nameAr}</div>
                          {Number(item.discount || 0) > 0 && (
                            <div className="text-[0.92em] text-rose-600 font-semibold">
                              {isAr ? 'خصم الصنف:' : 'Disc:'}{' '}
                              <span dir="ltr" className="font-mono">
                                -{Number(item.discount).toFixed(2)}
                              </span>
                            </div>
                          )}
                        </td>
                        <td dir="ltr" className={`py-2.5 print:py-2 px-1.5 text-center font-mono font-extrabold tabular-nums text-slate-800 border ${gridBorder}`}>
                          {item.qty}
                        </td>
                        <td dir="ltr" className={`py-2.5 print:py-2 px-2 text-center font-mono font-bold tabular-nums text-slate-700 border ${gridBorder}`}>
                          {Number(item.price).toFixed(2)}
                        </td>
                        <td dir="ltr" className={`py-2.5 print:py-2 px-2 text-center font-mono font-bold tabular-nums text-emerald-700 border ${gridBorder}`}>
                          {linePaid.toFixed(2)}
                        </td>
                        <td dir="ltr" className={`py-2.5 print:py-2 px-2 text-center font-mono font-black tabular-nums text-slate-800 border ${gridBorder}`}>
                          {lineTotal.toFixed(2)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* 5A. Ruled Totals Breakdown + ZATCA QR Grid */}
            <div className={`grid ${isThermal ? 'grid-cols-1 gap-2' : 'grid-cols-12 gap-3 print:gap-2.5 items-stretch'}`}>
              {/* Totals Breakdown Ruled Table */}
              <div className={`${isThermal ? '' : 'col-span-8'} border-2 border-slate-400 rounded-lg print:rounded-none overflow-hidden`}>
                <table className="w-full h-full border-collapse text-[1.06em]">
                  <tbody>
                    <tr className={`border-b ${gridBorder}`}>
                      <td className={`px-3 py-2 print:py-1.5 bg-slate-100 font-extrabold text-slate-700 border-e ${gridBorder} w-[56%]`}>
                        {isAr ? 'المجموع قبل الضريبة' : 'Subtotal (Excl. VAT)'}
                      </td>
                      <td dir="ltr" className="px-3 py-2 print:py-1.5 text-end font-mono font-bold tabular-nums text-slate-800">
                        {formatMoney(invoice.subtotal, invoice.currency, lang)}
                      </td>
                    </tr>
                    {Number(invoice.discountTotal || 0) > 0 && (
                      <tr className={`border-b ${gridBorder}`}>
                        <td className={`px-3 py-2 print:py-1.5 bg-slate-100 font-extrabold text-rose-700 border-e ${gridBorder}`}>
                          {isAr ? 'إجمالي الخصم' : 'Total Discount'}
                        </td>
                        <td dir="ltr" className="px-3 py-2 print:py-1.5 text-end font-mono font-bold tabular-nums text-rose-700">
                          -{formatMoney(invoice.discountTotal, invoice.currency, lang)}
                        </td>
                      </tr>
                    )}
                    <tr className={`border-b ${gridBorder}`}>
                      <td className={`px-3 py-2 print:py-1.5 bg-slate-100 font-extrabold text-slate-700 border-e ${gridBorder}`}>
                        {isAr ? `ضريبة القيمة المضافة (${invoice.vatRate ?? 15}%)` : `VAT (${invoice.vatRate ?? 15}%)`}
                      </td>
                      <td dir="ltr" className="px-3 py-2 print:py-1.5 text-end font-mono font-bold tabular-nums text-slate-800">
                        {formatMoney(invoice.vatAmount, invoice.currency, lang)}
                      </td>
                    </tr>
                    <tr className={dueAmt > 0.01 && !isCreditNote ? `border-b ${gridBorder}` : ''}>
                      <td className={`px-3 py-2 print:py-1.5 bg-emerald-50 font-extrabold text-emerald-800 border-e ${gridBorder}`}>
                        {isAr ? 'إجمالي المدفوع' : 'Total Paid'}
                      </td>
                      <td dir="ltr" className="px-3 py-2 print:py-1.5 text-end font-mono font-black tabular-nums text-emerald-700 bg-emerald-50/40">
                        {formatMoney(paidAmt, invoice.currency, lang)}
                      </td>
                    </tr>
                    {dueAmt > 0.01 && !isCreditNote && (
                      <tr>
                        <td className={`px-3 py-2 print:py-1.5 bg-amber-50 font-extrabold text-amber-900 border-e ${gridBorder}`}>
                          {isAr ? 'المتبقي (ذمم آجلة)' : 'Balance Due (Credit)'}
                        </td>
                        <td dir="ltr" className="px-3 py-2 print:py-1.5 text-end font-mono font-black tabular-nums text-rose-700 bg-amber-50/40">
                          {formatMoney(dueAmt, invoice.currency, lang)}
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>

              {/* ZATCA Phase 1 TLV QR Framed Box */}
              {printerSettings?.showQR && qrDataUrl && (
                <div className={`${isThermal ? '' : 'col-span-4'} border-2 border-slate-400 rounded-lg print:rounded-none p-2.5 print:p-2 flex flex-col items-center justify-center bg-white`}>
                  <img
                    src={qrDataUrl}
                    alt="ZATCA TLV QR Code"
                    className={`${paper === '58mm' ? 'w-28 h-28' : 'w-28 h-28 print:w-24 print:h-24'} object-contain`}
                  />
                  <span className="text-[0.95em] font-black text-teal-700 mt-1">ZATCA TLV Base64 QR ✓</span>
                </div>
              )}
            </div>

            {/* 5B. VERTICAL STACK: Amount in Words (التفقيط) ON TOP → Prominent Grand Total Due Box (Light Soft Gray) */}
            <div
              id="fatora-totals-vertical-stack"
              className={`border-2 ${isCreditNote ? 'border-rose-400' : 'border-slate-400'} rounded-lg print:rounded-none overflow-hidden`}
            >
              {/* TOP BOX: Amount in Words (التفقيط باللغة العربية) */}
              <div
                id="fatora-tafqeet-box"
                className={`px-4 py-2.5 print:py-2 text-center border-b-2 ${
                  isCreditNote
                    ? 'bg-rose-50 border-rose-300 text-rose-900'
                    : 'bg-teal-50/75 border-slate-300 text-teal-900'
                }`}
              >
                <div className="text-[0.98em] font-extrabold text-slate-600">
                  {isAr ? 'المبلغ الإجمالي بالحروف (التفقيط):' : 'Total Amount in Words:'}
                </div>
                <p className="font-black text-[1.18em] leading-snug mt-0.5">{amountInWords}</p>
              </div>

              {/* BOTTOM BOX: Grand Total Due in Prominent Numbers (Light Soft Gray) */}
              <div
                id="fatora-grand-total-box"
                className={`px-4 py-3 print:py-2.5 flex flex-col items-center justify-center text-center ${
                  isCreditNote
                    ? 'bg-rose-100/85 text-rose-900 border-t border-rose-300'
                    : 'bg-slate-200 text-slate-900 border-t-2 border-slate-400'
                }`}
              >
                <span className={`text-[1.02em] font-extrabold ${isCreditNote ? 'text-rose-800' : 'text-slate-700'}`}>
                  {isCreditNote
                    ? isAr
                      ? 'إجمالي الإشعار الدائن بالأرقام (Credit Note Total)'
                      : 'Credit Note Total Due'
                    : isAr
                    ? 'المبلغ الإجمالي المستحق بالأرقام (Grand Total Due)'
                    : 'Grand Total Due (Numbers)'}
                </span>
                <span dir="ltr" className="font-mono font-black text-[1.78em] print:text-[1.65em] tracking-tight tabular-nums mt-0.5">
                  {isCreditNote ? '-' : ''}
                  {formatMoney(invoice.total, invoice.currency, lang)}
                </span>
              </div>
            </div>

            {/* Bank IBAN + Stamp + Authorized Signature + Barcode Row */}
            {!isThermal && (
              <div className="border border-slate-300 rounded-lg print:rounded-none overflow-hidden">
                <div className="grid grid-cols-12 divide-x divide-x-reverse divide-slate-300 items-center">
                  {/* Bank & Notes Cell */}
                  <div className="col-span-5 p-2.5 print:p-2 text-[0.98em] space-y-0.5">
                    {company?.bankName && <p className="font-extrabold text-slate-700">🏦 {company.bankName}</p>}
                    {company?.iban && (
                      <p className="text-slate-600">
                        IBAN: <span dir="ltr" className="font-mono font-bold text-slate-800">{company.iban}</span>
                      </p>
                    )}
                    {invoice.notes && <p className="text-slate-600">📝 {invoice.notes}</p>}
                    {!company?.bankName && !company?.iban && !invoice.notes && (
                      <p className="text-slate-600 font-semibold">{welcomeFooter}</p>
                    )}
                  </div>

                  {/* Barcode Cell */}
                  <div className="col-span-3 p-2.5 print:p-2 flex flex-col items-center justify-center">
                    {printerSettings?.showBarcode && (
                      <>
                        <div className="barcode-bars h-8 print:h-7 w-36 opacity-80" />
                        <span dir="ltr" className="text-[0.95em] font-mono font-bold tracking-wider text-slate-700 mt-1">
                          {invoice.number}
                        </span>
                      </>
                    )}
                  </div>

                  {/* Stamp & Signature Cell */}
                  <div className="col-span-4 p-2 print:p-1.5 flex items-center justify-around gap-2">
                    {printerSettings?.showStamp && (
                      <div className="text-center">
                        {company?.stampDataUrl ? (
                          <img src={company.stampDataUrl} alt="Company Stamp" className="h-12 print:h-11 object-contain mx-auto" />
                        ) : (
                          <div className="w-13 h-13 print:w-12 print:h-12 rounded-full border-2 border-dashed border-teal-700/70 flex items-center justify-center text-[11px] font-black text-teal-800 text-center leading-tight p-1 rotate-[-8deg]">
                            {isAr ? 'ختم المنشأة' : 'STAMP'}
                          </div>
                        )}
                      </div>
                    )}
                    {printerSettings?.showSignature && (
                      <div className="text-center">
                        {company?.signatureDataUrl ? (
                          <img src={company.signatureDataUrl} alt="Signature" className="h-10 max-w-[96px] object-contain mx-auto" />
                        ) : (
                          <div className="w-20 border-b border-slate-400 h-7" />
                        )}
                        <p className="text-[0.95em] text-slate-600 font-bold mt-0.5">
                          {isAr ? 'التوقيع المعتمد' : 'Signature'}
                        </p>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            )}

            {/* Optional Custom Footer Terms / Notes Box */}
            {customFooterNotes && (
              <div className={`px-3 py-2 print:py-1.5 rounded-lg print:rounded-none bg-slate-50 border ${gridBorder} text-center text-[0.98em] font-semibold text-slate-700 whitespace-pre-line leading-snug`}>
                {customFooterNotes}
              </div>
            )}
          </div>

          {/* 6. PERMANENT BOTTOM ORGANIZATION FOOTER BAR (Light Soft Gray Strip) */}
          <div
            id="fatora-bottom-org-footer"
            className={`mt-auto border-t-2 border-slate-300 bg-slate-100 px-3 py-2.5 print:py-2 text-center text-[1.02em] text-slate-700`}
          >
            <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1 font-bold leading-snug">
              <span className="font-black text-slate-800">{isAr ? companyDisplayAr : companyDisplayEn || companyDisplayAr}</span>
              {company?.crNumber?.trim() && (
                <>
                  <span className="text-slate-400">|</span>
                  <span>
                    {isAr ? 'س.ت:' : 'CR:'}{' '}
                    <span dir="ltr" className="font-mono font-black">
                      {company.crNumber}
                    </span>
                  </span>
                </>
              )}
              {company?.vatNumber?.trim() && (
                <>
                  <span className="text-slate-400">|</span>
                  <span>
                    {isAr ? 'الرقم الضريبي:' : 'VAT:'}{' '}
                    <span dir="ltr" className="font-mono font-black">
                      {company.vatNumber}
                    </span>
                  </span>
                </>
              )}
              {company?.phone?.trim() && (
                <>
                  <span className="text-slate-400">|</span>
                  <span>
                    {isAr ? 'هاتف:' : 'Tel:'}{' '}
                    <span dir="ltr" className="font-mono font-black whitespace-nowrap">
                      {company.phone}
                    </span>
                  </span>
                </>
              )}
              {(company?.addressAr?.trim() || company?.addressEn?.trim()) && (
                <>
                  <span className="text-slate-400">|</span>
                  <span>{isAr ? company.addressAr || company.addressEn : company.addressEn || company.addressAr}</span>
                </>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Optional ZATCA TLV Decoded Inspector (Screen Only) */}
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
