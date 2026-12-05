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
  const fontSize = Number(printerSettings?.fontSize || (isThermal ? 12 : 12.5));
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

  const frameBorderColor = isCreditNote ? 'border-rose-900' : 'border-slate-900';
  const innerBorderColor = isCreditNote ? 'border-rose-500/80' : 'border-teal-800/75';
  const gridBorder = 'border-slate-400';

  return (
    <div className="space-y-3 print-wrapper">
      {/* 1. Complete Elegant Outer Frame (Double Geometric Border) wrapping ALL 4 sides in Preview & Print/PDF */}
      <div
        id="fatora-print-area"
        dir={isAr ? 'rtl' : 'ltr'}
        style={{ fontSize: `${fontSize}px` }}
        className={`mx-auto w-full ${containerWidth} bg-white text-slate-900 shadow-xl print:shadow-none print:overflow-visible ${
          isThermal
            ? 'font-mono rounded-2xl border-2 border-slate-800 overflow-hidden print:rounded-none'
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
          {/* Executive Top Accent Bar */}
          {!isThermal && (
            <div
              className={`h-1.5 w-full bg-gradient-to-l ${
                isCreditNote ? 'from-rose-800 via-rose-600 to-red-500' : 'from-teal-800 via-teal-600 to-emerald-500'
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
                } border-2 border-slate-800 rounded-lg print:rounded-none overflow-hidden flex flex-col justify-between bg-white`}
              >
                {/* Top Sub-box: Logo + Organization Name */}
                <div className={`p-2.5 print:p-2 flex ${isThermal ? 'flex-col items-center text-center' : 'items-center gap-3'} bg-slate-50/75 border-b ${gridBorder}`}>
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
                          isCreditNote ? 'from-rose-700 to-red-600' : 'from-teal-800 to-emerald-600'
                        } text-white flex items-center justify-center shrink-0`}
                      >
                        <Building2 className={isThermal ? 'w-5 h-5' : 'w-7 h-7 print:w-6 print:h-6'} />
                      </div>
                    ))}
                  <div className="min-w-0 flex-1">
                    <div className="text-[0.68em] font-extrabold text-teal-800 uppercase tracking-wide">
                      {isAr ? 'بيانات المؤسسة / المنشأة' : 'Organization Details'}
                    </div>
                    <h2 className="font-black text-[1.18em] sm:text-[1.28em] print:text-[1.22em] text-slate-950 leading-tight">
                      {isAr ? companyDisplayAr : companyDisplayEn || companyDisplayAr}
                    </h2>
                    {companyDisplayEn && isAr && (
                      <p className="text-[0.8em] font-bold text-slate-600 leading-tight mt-0.5">{companyDisplayEn}</p>
                    )}
                  </div>
                </div>

                {/* Bottom Sub-grid: Ruled Cells for CR Number (س.ت), Phone, and VAT */}
                <table className="w-full border-collapse text-[0.8em]">
                  <tbody>
                    <tr>
                      <td className={`px-2.5 py-1.5 print:py-1 border-e ${gridBorder} w-1/2`}>
                        <span className="block text-[0.82em] font-extrabold text-slate-500">
                          {isAr ? 'السجل التجاري (س.ت)' : 'CR Number'}
                        </span>
                        <span dir="ltr" className="font-mono font-black text-slate-900 inline-block">
                          {company?.crNumber?.trim() || '—'}
                        </span>
                      </td>
                      <td className="px-2.5 py-1.5 print:py-1 w-1/2">
                        <span className="block text-[0.82em] font-extrabold text-slate-500">
                          {isAr ? 'رقم الهاتف' : 'Phone'}
                        </span>
                        <span dir="ltr" className="font-mono font-black text-slate-900 inline-flex items-center gap-1 whitespace-nowrap">
                          <Phone className="w-3 h-3 text-teal-700 shrink-0" />
                          {company?.phone?.trim() || '—'}
                        </span>
                      </td>
                    </tr>
                    {company?.vatNumber?.trim() && (
                      <tr className={`border-t ${gridBorder} bg-slate-50/50`}>
                        <td colSpan={2} className="px-2.5 py-1.5 print:py-1">
                          <span className="font-extrabold text-slate-600">{isAr ? 'الرقم الضريبي (VAT): ' : 'VAT No: '}</span>
                          <span dir="ltr" className="font-mono font-black text-slate-950 inline-block">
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
                } border-2 border-slate-800 rounded-lg print:rounded-none overflow-hidden flex flex-col justify-between bg-white`}
              >
                {/* Tax Invoice Title Header */}
                <div
                  className={`px-3 py-2 print:py-1.5 text-center text-white font-black text-[0.92em] bg-gradient-to-l ${
                    isCreditNote ? 'from-rose-800 to-red-600' : 'from-teal-800 to-emerald-700'
                  }`}
                >
                  {docMeta.ar} | {docMeta.en}
                </div>

                {/* Ruled Invoice No, Strict English Date/Time (with Seconds), and Payment Mode */}
                <table className="w-full border-collapse flex-1 text-[0.82em]">
                  <tbody>
                    {/* Standalone Clearly Framed Invoice No Row */}
                    <tr className={`border-t ${gridBorder}`}>
                      <td className={`px-2.5 py-1.5 print:py-1 bg-slate-100 font-extrabold text-slate-700 border-e ${gridBorder} w-[42%]`}>
                        <span className="inline-flex items-center gap-1">
                          <Hash className="w-3 h-3 text-teal-700 shrink-0" />
                          <span>{isAr ? 'رقم الفاتورة' : 'Invoice No'}</span>
                        </span>
                      </td>
                      <td className="px-2.5 py-1.5 print:py-1 text-center bg-white">
                        <span dir="ltr" className="font-mono font-black text-[1.08em] text-slate-950 tracking-tight inline-block">
                          #{invoice.number}
                        </span>
                      </td>
                    </tr>

                    {/* Strict English-Only Date & Time with Seconds: YYYY/MM/DD - hh:mm:ss AM/PM */}
                    <tr className={`border-t ${gridBorder}`}>
                      <td className={`px-2.5 py-1.5 print:py-1 bg-slate-100 font-extrabold text-slate-700 border-e ${gridBorder}`}>
                        <span className="inline-flex items-center gap-1">
                          <Calendar className="w-3 h-3 text-teal-700 shrink-0" />
                          <span>{isAr ? 'التاريخ والوقت' : 'Date & Time'}</span>
                        </span>
                      </td>
                      <td className="px-2 py-1.5 print:py-1 text-center bg-white">
                        <span dir="ltr" className="font-mono font-black text-[0.86em] text-slate-950 whitespace-nowrap inline-block">
                          {engDateTime}
                        </span>
                      </td>
                    </tr>

                    {/* Direct Cash / Credit Payment Indicator */}
                    <tr className={`border-t ${gridBorder}`}>
                      <td className={`px-2.5 py-1.5 print:py-1 bg-slate-100 font-extrabold text-slate-700 border-e ${gridBorder}`}>
                        <span className="inline-flex items-center gap-1">
                          <CreditCard className="w-3 h-3 text-teal-700 shrink-0" />
                          <span>{isAr ? 'طريقة الدفع' : 'Payment'}</span>
                        </span>
                      </td>
                      <td
                        className={`px-2 py-1.5 print:py-1 text-center font-extrabold ${
                          isCreditPay ? 'bg-amber-50 text-amber-900' : 'bg-emerald-50 text-emerald-900'
                        }`}
                      >
                        <div className="inline-flex items-center justify-center gap-1.5 flex-wrap">
                          <span>{directPayLabel}</span>
                          {!isCreditNote && (
                            <span
                              className={`px-1.5 py-0.5 rounded text-[0.82em] font-black ${
                                invoice.status === 'paid'
                                  ? 'bg-emerald-700 text-white'
                                  : invoice.status === 'partial'
                                  ? 'bg-sky-700 text-white'
                                  : invoice.status === 'credit' || invoice.status === 'overdue'
                                  ? 'bg-amber-700 text-white'
                                  : 'bg-slate-700 text-white'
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

            {/* 3. CUSTOMER DETAILS BOX: Independent Ruled Frame with 4 Clear Divided Cells (Name, Phone, Address/District, Postal Code) */}
            <div className="border-2 border-slate-700 rounded-lg print:rounded-none overflow-x-auto print:overflow-visible">
              <div className={`px-3 py-1.5 print:py-1 bg-slate-800 text-white flex items-center justify-between gap-2 text-[0.8em] font-black`}>
                <span className="inline-flex items-center gap-1.5">
                  <User className="w-3.5 h-3.5 text-teal-300" />
                  <span>{isAr ? 'بيانات العميل | Customer Details' : 'Customer Details | Bill To'}</span>
                </span>
                <div className="flex items-center gap-2">
                  {invoice.customerCode && invoice.customerCode !== 'CUST-0000' && (
                    <span dir="ltr" className="px-2 py-0.5 rounded bg-white/15 font-mono text-[0.88em]">
                      #{invoice.customerCode}
                    </span>
                  )}
                  {invoice.createdBy && (
                    <span className="text-[0.86em] font-bold opacity-85">
                      {isAr ? `بواسطة: ${invoice.createdBy}` : `By: ${invoice.createdBy}`}
                    </span>
                  )}
                </div>
              </div>

              <table className="w-full border-collapse text-[0.83em]">
                <tbody>
                  {/* Row 1: Customer Name | Phone Number */}
                  <tr className={`border-b ${gridBorder}`}>
                    <td className={`px-2.5 py-1.5 print:py-1 bg-slate-100 font-extrabold text-slate-700 border-e ${gridBorder} w-[18%]`}>
                      {isAr ? 'اسم العميل' : 'Customer Name'}
                    </td>
                    <td className={`px-2.5 py-1.5 print:py-1 font-black text-slate-950 border-e ${gridBorder} w-[38%]`}>
                      {invoice.customerName || (isAr ? 'عميل نقدي' : 'Walk-in Customer')}
                    </td>
                    <td className={`px-2.5 py-1.5 print:py-1 bg-slate-100 font-extrabold text-slate-700 border-e ${gridBorder} w-[18%]`}>
                      <span className="inline-flex items-center gap-1">
                        <Phone className="w-3 h-3 text-teal-700 shrink-0" />
                        <span>{isAr ? 'رقم الهاتف' : 'Phone'}</span>
                      </span>
                    </td>
                    <td className="px-2.5 py-1.5 print:py-1 font-mono font-black text-slate-950 w-[26%]">
                      <span dir="ltr" className="inline-block whitespace-nowrap">
                        {invoice.customerPhone?.trim() || '—'}
                      </span>
                    </td>
                  </tr>

                  {/* Row 2: Address & District | Postal Code */}
                  <tr className={invoice.customerVat ? `border-b ${gridBorder}` : ''}>
                    <td className={`px-2.5 py-1.5 print:py-1 bg-slate-100 font-extrabold text-slate-700 border-e ${gridBorder}`}>
                      <span className="inline-flex items-center gap-1">
                        <MapPin className="w-3 h-3 text-teal-700 shrink-0" />
                        <span>{isAr ? 'العنوان والحي' : 'Address & District'}</span>
                      </span>
                    </td>
                    <td className={`px-2.5 py-1.5 print:py-1 font-bold text-slate-900 border-e ${gridBorder}`}>
                      {invoice.customerAddress?.trim() || '—'}
                    </td>
                    <td className={`px-2.5 py-1.5 print:py-1 bg-slate-100 font-extrabold text-slate-700 border-e ${gridBorder}`}>
                      <span className="inline-flex items-center gap-1">
                        <Mail className="w-3 h-3 text-teal-700 shrink-0" />
                        <span>{isAr ? 'الرمز البريدي' : 'Postal Code'}</span>
                      </span>
                    </td>
                    <td className="px-2.5 py-1.5 print:py-1 font-mono font-black text-slate-950">
                      <span dir="ltr" className="inline-block">
                        {invoice.customerPostalCode?.trim() || '—'}
                      </span>
                    </td>
                  </tr>

                  {/* Optional Row 3: Customer VAT Number (if provided) */}
                  {invoice.customerVat && (
                    <tr className="bg-slate-50/60">
                      <td className={`px-2.5 py-1 print:py-1 bg-slate-100 font-extrabold text-slate-700 border-e ${gridBorder}`}>
                        {isAr ? 'الرقم الضريبي للعميل' : 'Customer VAT'}
                      </td>
                      <td colSpan={3} className="px-2.5 py-1 print:py-1 font-mono font-bold text-slate-900">
                        <span dir="ltr" className="inline-block">
                          {invoice.customerVat}
                        </span>
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>

            {/* 4. ITEMS TABLE: Full Grid Borders, 6 Ordered Columns (م | البيان / الصنف | الكمية | السعر | المدفوع | المجموع) */}
            <div className="border-2 border-slate-800 rounded-lg print:rounded-none overflow-x-auto print:overflow-visible">
              <table className="w-full text-start border-collapse">
                <thead>
                  <tr className="bg-slate-900 text-white text-[0.8em] font-black">
                    <th className={`py-2 print:py-1.5 px-1.5 text-center border border-slate-600 ${isThermal ? 'w-6' : 'w-10'}`}>
                      {isAr ? 'م' : '#'}
                    </th>
                    <th className="py-2 print:py-1.5 px-2.5 text-start border border-slate-600">
                      {isAr ? 'البيان / الصنف' : 'Description / Item'}
                    </th>
                    <th className={`py-2 print:py-1.5 px-1.5 text-center border border-slate-600 ${isThermal ? 'w-10' : 'w-14'}`}>
                      {isAr ? 'الكمية' : 'Qty'}
                    </th>
                    <th className={`py-2 print:py-1.5 px-2 text-center border border-slate-600 ${isThermal ? 'w-14' : 'w-20'}`}>
                      {isAr ? 'السعر' : 'Price'}
                    </th>
                    <th className={`py-2 print:py-1.5 px-2 text-center border border-slate-600 ${isThermal ? 'w-14' : 'w-[88px]'}`}>
                      {isAr ? 'المدفوع' : 'Paid'}
                    </th>
                    <th className={`py-2 print:py-1.5 px-2 text-center border border-slate-600 ${isThermal ? 'w-16' : 'w-24'}`}>
                      {isAr ? 'المجموع' : 'Total'}
                    </th>
                  </tr>
                </thead>
                <tbody className="text-[0.84em]">
                  {(invoice.items || []).map((item, idx) => {
                    const lineTotal = Math.max(0, Number(item.qty) * Number(item.price) - Number(item.discount || 0));
                    const linePaid = computeItemPaidAmount(item, lineTotal, invoice);
                    return (
                      <tr key={idx} className={idx % 2 === 1 ? 'bg-slate-50' : 'bg-white'}>
                        <td dir="ltr" className={`py-2 print:py-1.5 px-1.5 text-center font-mono font-black text-slate-700 border ${gridBorder}`}>
                          {idx + 1}
                        </td>
                        <td className={`py-2 print:py-1.5 px-2.5 font-bold text-slate-950 border ${gridBorder}`}>
                          <div>{isAr ? item.nameAr : item.nameEn || item.nameAr}</div>
                          {Number(item.discount || 0) > 0 && (
                            <div className="text-[0.76em] text-rose-600 font-semibold">
                              {isAr ? 'خصم الصنف:' : 'Disc:'}{' '}
                              <span dir="ltr" className="font-mono">
                                -{Number(item.discount).toFixed(2)}
                              </span>
                            </div>
                          )}
                        </td>
                        <td dir="ltr" className={`py-2 print:py-1.5 px-1.5 text-center font-mono font-extrabold tabular-nums text-slate-900 border ${gridBorder}`}>
                          {item.qty}
                        </td>
                        <td dir="ltr" className={`py-2 print:py-1.5 px-2 text-center font-mono tabular-nums text-slate-800 border ${gridBorder}`}>
                          {Number(item.price).toFixed(2)}
                        </td>
                        <td dir="ltr" className={`py-2 print:py-1.5 px-2 text-center font-mono font-bold tabular-nums text-emerald-800 border ${gridBorder}`}>
                          {linePaid.toFixed(2)}
                        </td>
                        <td dir="ltr" className={`py-2 print:py-1.5 px-2 text-center font-mono font-black tabular-nums text-slate-950 border ${gridBorder}`}>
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
              <div className={`${isThermal ? '' : 'col-span-8'} border-2 border-slate-700 rounded-lg print:rounded-none overflow-hidden`}>
                <table className="w-full h-full border-collapse text-[0.84em]">
                  <tbody>
                    <tr className={`border-b ${gridBorder}`}>
                      <td className={`px-3 py-1.5 print:py-1 bg-slate-100 font-extrabold text-slate-700 border-e ${gridBorder} w-[56%]`}>
                        {isAr ? 'المجموع قبل الضريبة' : 'Subtotal (Excl. VAT)'}
                      </td>
                      <td dir="ltr" className="px-3 py-1.5 print:py-1 text-end font-mono font-bold tabular-nums text-slate-900">
                        {formatMoney(invoice.subtotal, invoice.currency, lang)}
                      </td>
                    </tr>
                    {Number(invoice.discountTotal || 0) > 0 && (
                      <tr className={`border-b ${gridBorder}`}>
                        <td className={`px-3 py-1.5 print:py-1 bg-slate-100 font-extrabold text-rose-700 border-e ${gridBorder}`}>
                          {isAr ? 'إجمالي الخصم' : 'Total Discount'}
                        </td>
                        <td dir="ltr" className="px-3 py-1.5 print:py-1 text-end font-mono font-bold tabular-nums text-rose-700">
                          -{formatMoney(invoice.discountTotal, invoice.currency, lang)}
                        </td>
                      </tr>
                    )}
                    <tr className={`border-b ${gridBorder}`}>
                      <td className={`px-3 py-1.5 print:py-1 bg-slate-100 font-extrabold text-slate-700 border-e ${gridBorder}`}>
                        {isAr ? `ضريبة القيمة المضافة (${invoice.vatRate ?? 15}%)` : `VAT (${invoice.vatRate ?? 15}%)`}
                      </td>
                      <td dir="ltr" className="px-3 py-1.5 print:py-1 text-end font-mono font-bold tabular-nums text-slate-900">
                        {formatMoney(invoice.vatAmount, invoice.currency, lang)}
                      </td>
                    </tr>
                    <tr className={dueAmt > 0.01 && !isCreditNote ? `border-b ${gridBorder}` : ''}>
                      <td className={`px-3 py-1.5 print:py-1 bg-emerald-50 font-extrabold text-emerald-900 border-e ${gridBorder}`}>
                        {isAr ? 'إجمالي المدفوع' : 'Total Paid'}
                      </td>
                      <td dir="ltr" className="px-3 py-1.5 print:py-1 text-end font-mono font-black tabular-nums text-emerald-800 bg-emerald-50/40">
                        {formatMoney(paidAmt, invoice.currency, lang)}
                      </td>
                    </tr>
                    {dueAmt > 0.01 && !isCreditNote && (
                      <tr>
                        <td className={`px-3 py-1.5 print:py-1 bg-amber-50 font-extrabold text-amber-900 border-e ${gridBorder}`}>
                          {isAr ? 'المتبقي (ذمم آجلة)' : 'Balance Due (Credit)'}
                        </td>
                        <td dir="ltr" className="px-3 py-1.5 print:py-1 text-end font-mono font-black tabular-nums text-rose-700 bg-amber-50/40">
                          {formatMoney(dueAmt, invoice.currency, lang)}
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>

              {/* ZATCA Phase 1 TLV QR Framed Box */}
              {printerSettings?.showQR && qrDataUrl && (
                <div className={`${isThermal ? '' : 'col-span-4'} border-2 border-slate-700 rounded-lg print:rounded-none p-2 print:p-1.5 flex flex-col items-center justify-center bg-white`}>
                  <img
                    src={qrDataUrl}
                    alt="ZATCA TLV QR Code"
                    className={`${paper === '58mm' ? 'w-24 h-24' : 'w-24 h-24 print:w-20 print:h-20'} object-contain`}
                  />
                  <span className="text-[0.68em] font-black text-teal-800 mt-1">ZATCA TLV Base64 QR ✓</span>
                </div>
              )}
            </div>

            {/* 5B. VERTICAL STACK: Amount in Words (التفقيط) ON TOP → Prominent Grand Total Due Box DIRECTLY BELOW IT! */}
            <div
              id="fatora-totals-vertical-stack"
              className={`border-2 ${isCreditNote ? 'border-rose-800' : 'border-slate-900'} rounded-lg print:rounded-none overflow-hidden`}
            >
              {/* TOP BOX: Amount in Words (التفقيط باللغة العربية) */}
              <div
                id="fatora-tafqeet-box"
                className={`px-4 py-2 print:py-1.5 text-center border-b-2 ${
                  isCreditNote
                    ? 'bg-rose-50 border-rose-700 text-rose-950'
                    : 'bg-teal-50/90 border-slate-800 text-teal-950'
                }`}
              >
                <div className="text-[0.74em] font-extrabold text-slate-600">
                  {isAr ? 'المبلغ الإجمالي بالحروف (التفقيط):' : 'Total Amount in Words:'}
                </div>
                <p className="font-black text-[0.95em] leading-snug mt-0.5">{amountInWords}</p>
              </div>

              {/* BOTTOM BOX (DIRECTLY UNDERNEATH TAFQEET — NOT SIDE BY SIDE): Grand Total Due in Prominent Numbers */}
              <div
                id="fatora-grand-total-box"
                className={`px-4 py-2.5 print:py-2 flex flex-col items-center justify-center text-center ${
                  isCreditNote ? 'bg-rose-100/85 text-rose-900' : 'bg-slate-900 text-white'
                }`}
              >
                <span className={`text-[0.78em] font-extrabold ${isCreditNote ? 'text-rose-800' : 'text-teal-300'}`}>
                  {isCreditNote
                    ? isAr
                      ? 'إجمالي الإشعار الدائن بالأرقام (Credit Note Total)'
                      : 'Credit Note Total Due'
                    : isAr
                    ? 'المبلغ الإجمالي المستحق بالأرقام (Grand Total Due)'
                    : 'Grand Total Due (Numbers)'}
                </span>
                <span dir="ltr" className="font-mono font-black text-[1.45em] print:text-[1.35em] tracking-tight tabular-nums mt-0.5">
                  {isCreditNote ? '-' : ''}
                  {formatMoney(invoice.total, invoice.currency, lang)}
                </span>
              </div>
            </div>

            {/* Bank IBAN + Stamp + Authorized Signature + Barcode Row (Ruled Compact Grid for 1-Page A4) */}
            {!isThermal && (
              <div className="border border-slate-400 rounded-lg print:rounded-none overflow-hidden">
                <div className="grid grid-cols-12 divide-x divide-x-reverse divide-slate-400 items-center">
                  {/* Bank & Notes Cell */}
                  <div className="col-span-5 p-2.5 print:p-2 text-[0.78em] space-y-0.5">
                    {company?.bankName && <p className="font-extrabold text-slate-800">🏦 {company.bankName}</p>}
                    {company?.iban && (
                      <p className="text-slate-700">
                        IBAN: <span dir="ltr" className="font-mono font-bold text-slate-950">{company.iban}</span>
                      </p>
                    )}
                    {invoice.notes && <p className="text-slate-600">📝 {invoice.notes}</p>}
                    {!company?.bankName && !company?.iban && !invoice.notes && (
                      <p className="text-slate-500 font-semibold">{welcomeFooter}</p>
                    )}
                  </div>

                  {/* Barcode Cell */}
                  <div className="col-span-3 p-2 print:p-1.5 flex flex-col items-center justify-center">
                    {printerSettings?.showBarcode && (
                      <>
                        <div className="barcode-bars h-7 print:h-6 w-32 opacity-90" />
                        <span dir="ltr" className="text-[0.68em] font-mono font-bold tracking-wider text-slate-700 mt-0.5">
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
                          <div className="w-12 h-12 print:w-11 print:h-11 rounded-full border-2 border-dashed border-teal-700/70 flex items-center justify-center text-[8px] font-black text-teal-800 text-center leading-tight p-1 rotate-[-8deg]">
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
                          <div className="w-20 border-b border-slate-500 h-7" />
                        )}
                        <p className="text-[0.68em] text-slate-600 font-bold mt-0.5">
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
              <div className={`px-3 py-1.5 print:py-1 rounded-lg print:rounded-none bg-slate-50 border ${gridBorder} text-center text-[0.75em] font-semibold text-slate-700 whitespace-pre-line leading-snug`}>
                {customFooterNotes}
              </div>
            )}
          </div>

          {/* 6. PERMANENT BOTTOM ORGANIZATION FOOTER BAR (Full-Width Strip at the Very Bottom of Every Invoice) */}
          <div
            id="fatora-bottom-org-footer"
            className={`mt-auto border-t-2 border-slate-900 bg-slate-100 px-3 py-2 print:py-1.5 text-center text-[0.76em] text-slate-900`}
          >
            <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1 font-bold leading-snug">
              <span className="font-black text-slate-950">{isAr ? companyDisplayAr : companyDisplayEn || companyDisplayAr}</span>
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
