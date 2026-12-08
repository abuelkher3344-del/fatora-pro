import React, { useState, useMemo } from 'react';
import {
  RotateCcw,
  Search,
  Printer,
  Share2,
  Phone,
  FileText,
  Receipt,
  TrendingDown,
  CheckCircle2,
  ArrowUpRight,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { DOC_TYPES, INVOICE_STATUS } from '../i18n/translations';
import { formatMoney } from '../utils/exportUtils';
import { sendInvoicePdfViaWhatsApp } from '../utils/invoicePdfExport';

export default function ReturnsHub() {
  const {
    lang,
    invoices,
    company,
    metrics,
    getInvoiceReturnSummary,
    openReturnForInvoice,
    openInPrintStudio,
    navigateTo,
  } = useApp();

  const isAr = lang === 'ar';
  const currency = company.defaultCurrency || 'SAR';
  const [searchQuery, setSearchQuery] = useState('');

  // Eligible original sales invoices (tax_invoice + simplified_invoice)
  const salesInvoices = useMemo(
    () => invoices.filter((i) => i.type === 'tax_invoice' || i.type === 'simplified_invoice'),
    [invoices]
  );

  // Issued Credit Notes (Returns)
  const creditNotes = useMemo(
    () => invoices.filter((i) => i.type === 'credit_note'),
    [invoices]
  );

  // Search filter by Original Invoice Number, Customer Name, or Customer Phone
  const matchingSales = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return salesInvoices.slice(0, 8);
    return salesInvoices.filter(
      (i) =>
        (i.number || '').toLowerCase().includes(q) ||
        (i.customerName || '').toLowerCase().includes(q) ||
        (i.customerPhone || '').toLowerCase().includes(q)
    );
  }, [salesInvoices, searchQuery]);

  return (
    <div className="space-y-6 animate-slide-up">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-black text-slate-900 dark:text-white flex items-center gap-2.5">
            <span className="w-10 h-10 rounded-2xl bg-gradient-to-br from-rose-600 to-red-600 text-white flex items-center justify-center shadow-md">
              <RotateCcw className="w-5 h-5" />
            </span>
            {isAr ? 'المرتجعات والإشعارات الدائنة (Returns & Credit Notes)' : 'Returns & Credit Notes Management'}
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1">
            {isAr
              ? 'إرجاع كلي أو جزئي للفواتير مع إعادة الكميات للمخزون تلقائياً، وخصم قيمة المرتجع والضريبة من التقارير، وإصدار إشعار دائن ZATCA QR.'
              : 'Full or partial invoice returns with automatic inventory restocking, net sales/VAT deduction, and ZATCA Credit Notes.'}
          </p>
        </div>

        <button
          onClick={() => navigateTo('invoices')}
          className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-2xl bg-slate-900 dark:bg-slate-800 hover:bg-slate-800 text-white font-extrabold text-xs sm:text-sm self-start transition"
        >
          <FileText className="w-4 h-4" />
          <span>{isAr ? 'الانتقال لجميع الفواتير' : 'View All Invoices'}</span>
        </button>
      </div>

      {/* 4 Return & Net Sales KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="enterprise-card rounded-3xl p-5 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-extrabold text-slate-500">
              {isAr ? 'إجمالي قيمة المرتجعات' : 'Total Returns Value'}
            </span>
            <span className="w-9 h-9 rounded-2xl bg-rose-100 dark:bg-rose-950 text-rose-600 flex items-center justify-center">
              <TrendingDown className="w-4 h-4" />
            </span>
          </div>
          <p className="text-xl sm:text-2xl font-black text-rose-700 dark:text-rose-400 font-mono tabular-nums">
            {formatMoney(metrics.returnsTotal, currency, lang)}
          </p>
          <p className="text-[11px] font-bold text-slate-500">
            {isAr ? 'مخصومة تلقائياً من إجمالي المبيعات' : 'Automatically deducted from gross sales'}
          </p>
        </div>

        <div className="enterprise-card rounded-3xl p-5 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-extrabold text-slate-500">
              {isAr ? 'عدد الإشعارات الدائنة' : 'Credit Notes Issued'}
            </span>
            <span className="w-9 h-9 rounded-2xl bg-amber-100 dark:bg-amber-950 text-amber-600 flex items-center justify-center">
              <RotateCcw className="w-4 h-4" />
            </span>
          </div>
          <p className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white font-mono tabular-nums">
            {metrics.returnsCount}
          </p>
          <p className="text-[11px] font-bold text-slate-500">
            {isAr ? `من أصل ${metrics.salesCount} فاتورة مبيعات` : `Across ${metrics.salesCount} sales invoices`}
          </p>
        </div>

        <div className="enterprise-card rounded-3xl p-5 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-extrabold text-slate-500">
              {isAr ? 'الضريبة المستردة (VAT)' : 'Refunded Output VAT'}
            </span>
            <span className="w-9 h-9 rounded-2xl bg-indigo-100 dark:bg-indigo-950 text-indigo-600 flex items-center justify-center">
              <Receipt className="w-4 h-4" />
            </span>
          </div>
          <p className="text-xl sm:text-2xl font-black text-indigo-700 dark:text-indigo-400 font-mono tabular-nums">
            {formatMoney(metrics.returnsVat, currency, lang)}
          </p>
          <p className="text-[11px] font-bold text-slate-500">
            {isAr ? 'مُخفضة تلقائياً من الإقرار الضريبي' : 'Auto-credited in ZATCA VAT Return'}
          </p>
        </div>

        <div className="enterprise-card rounded-3xl p-5 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-extrabold text-slate-500">
              {isAr ? 'صافي المبيعات بعد المرتجعات' : 'Net Sales After Returns'}
            </span>
            <span className="w-9 h-9 rounded-2xl bg-emerald-100 dark:bg-emerald-950 text-emerald-600 flex items-center justify-center">
              <CheckCircle2 className="w-4 h-4" />
            </span>
          </div>
          <p className="text-xl sm:text-2xl font-black text-emerald-700 dark:text-emerald-400 font-mono tabular-nums">
            {formatMoney(metrics.totalSales, currency, lang)}
          </p>
          <p className="text-[11px] font-bold text-slate-500">
            {isAr ? `إجمالي قبل المرتجع: ${formatMoney(metrics.grossSales, currency, lang)}` : `Gross: ${formatMoney(metrics.grossSales, currency, lang)}`}
          </p>
        </div>
      </div>

      {/* Section 1: Create New Return by Searching Original Invoice # or Customer Name */}
      <div className="enterprise-card rounded-3xl p-5 sm:p-6 space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-black text-slate-900 dark:text-white flex items-center gap-2">
              <Search className="w-5 h-5 text-rose-600" />
              {isAr ? 'إنشاء مرتجع جديد — البحث برقم الفاتورة الأصلية أو اسم العميل' : 'Start a Return — Search by Invoice # or Customer Name'}
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              {isAr
                ? 'ابحث عن الفاتورة الأصلية واضغط «إنشاء مرتجع» لاختيار الإرجاع الكلي أو الجزئي.'
                : 'Find the original sales invoice and click "Create Return" for full or partial return.'}
            </p>
          </div>

          <div className="relative w-full md:w-96">
            <Search className="w-4 h-4 text-slate-400 absolute start-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={isAr ? 'ابحث برقم الفاتورة (INV / POS) أو اسم أو هاتف العميل...' : 'Search invoice #, customer name, or phone...'}
              className="w-full ps-10 pe-4 py-2.5 rounded-2xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs sm:text-sm font-bold focus:outline-none focus:ring-2 focus:ring-rose-500"
            />
          </div>
        </div>

        {matchingSales.length === 0 ? (
          <div className="p-8 rounded-2xl bg-slate-50 dark:bg-slate-800/40 text-center space-y-2">
            <p className="text-sm font-extrabold text-slate-600 dark:text-slate-300">
              {salesInvoices.length === 0
                ? isAr
                  ? 'لا توجد فواتير مبيعات صادرة بعد لعمل مرتجع عليها'
                  : 'No sales invoices issued yet to return'
                : isAr
                ? 'لا توجد فاتورة مطابقة لنتيجة البحث'
                : 'No invoices match your search'}
            </p>
            {salesInvoices.length === 0 && (
              <button
                onClick={() => navigateTo('invoices')}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-extrabold"
              >
                <ArrowUpRight className="w-4 h-4" />
                <span>{isAr ? 'إصدار فاتورة مبيعات أولاً' : 'Create a Sales Invoice First'}</span>
              </button>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {matchingSales.map((inv) => {
              const sum = getInvoiceReturnSummary(inv);
              const dm = DOC_TYPES[inv.type] || DOC_TYPES.tax_invoice;
              return (
                <div
                  key={inv.id}
                  className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:border-rose-300 dark:hover:border-rose-800 transition"
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span dir="ltr" className="font-mono font-black text-sm text-slate-900 dark:text-white">
                        {inv.number}
                      </span>
                      <span className={`px-2 py-0.5 rounded-lg text-[10px] font-extrabold ${dm.color}`}>{dm[lang]}</span>
                      {sum.isFullyReturned && (
                        <span className="px-2 py-0.5 rounded-lg text-[10px] font-extrabold bg-rose-100 text-rose-700 dark:bg-rose-950 dark:text-rose-300">
                          {isAr ? 'مرتجع بالكامل' : 'Fully Returned'}
                        </span>
                      )}
                      {sum.isPartiallyReturned && (
                        <span className="px-2 py-0.5 rounded-lg text-[10px] font-extrabold bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300">
                          {isAr ? `مرتجع جزئياً (${sum.totalReturnedQty}/${sum.totalSoldQty})` : `Partial (${sum.totalReturnedQty}/${sum.totalSoldQty})`}
                        </span>
                      )}
                    </div>
                    <div className="text-xs font-bold text-slate-700 dark:text-slate-200 truncate">{inv.customerName}</div>
                    <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-500">
                      {inv.customerPhone && (
                        <span dir="ltr" className="font-mono inline-flex items-center gap-1">
                          <Phone className="w-3 h-3 text-teal-600" />
                          {inv.customerPhone}
                        </span>
                      )}
                      <span>• {new Date(inv.date).toLocaleDateString(isAr ? 'ar-SA' : 'en-GB')}</span>
                      <span>• {isAr ? `${(inv.items || []).length} صنف` : `${(inv.items || []).length} item(s)`}</span>
                    </div>
                  </div>

                  <div className="flex sm:flex-col items-center sm:items-end justify-between gap-2 shrink-0">
                    <div className="font-mono font-black text-sm text-teal-700 dark:text-teal-400">
                      {formatMoney(inv.total, inv.currency, lang)}
                    </div>
                    <button
                      type="button"
                      disabled={sum.isFullyReturned}
                      onClick={() => openReturnForInvoice(inv.id)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 disabled:bg-slate-300 dark:disabled:bg-slate-700 text-white text-xs font-extrabold shadow-xs transition"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>
                        {sum.isFullyReturned
                          ? isAr
                            ? 'مرتجع بالكامل'
                            : 'Fully Returned'
                          : isAr
                          ? 'إنشاء مرتجع'
                          : 'Create Return'}
                      </span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Section 2: Issued Credit Notes / Returns History */}
      <div className="enterprise-card rounded-3xl p-5 sm:p-6 space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-black text-slate-900 dark:text-white">
            {isAr ? `سجل المرتجعات والإشعارات الدائنة الصادرة (${creditNotes.length})` : `Issued Credit Notes & Returns (${creditNotes.length})`}
          </h2>
        </div>

        {creditNotes.length === 0 ? (
          <div className="py-10 text-center text-xs sm:text-sm text-slate-400 space-y-1">
            <RotateCcw className="w-9 h-9 mx-auto opacity-30" />
            <p className="font-bold">
              {isAr ? 'لم يتم إصدار أي إشعارات دائنة أو مرتجعات حتى الآن.' : 'No credit notes or returns issued yet.'}
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] text-start text-xs sm:text-sm">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                  <th className="py-2.5 px-2 text-start whitespace-nowrap">{isAr ? 'رقم الإشعار الدائن' : 'Credit Note #'}</th>
                  <th className="py-2.5 px-2 text-start whitespace-nowrap">{isAr ? 'الفاتورة الأصلية' : 'Original Inv.'}</th>
                  <th className="py-2.5 px-2 text-start">{isAr ? 'العميل' : 'Customer'}</th>
                  <th className="py-2.5 px-2 text-start">{isAr ? 'النوع والسبب' : 'Type & Reason'}</th>
                  <th className="py-2.5 px-2 text-start whitespace-nowrap">{isAr ? 'التاريخ' : 'Date'}</th>
                  <th className="py-2.5 px-2 text-end whitespace-nowrap">{isAr ? 'الضريبة المستردة' : 'VAT Refund'}</th>
                  <th className="py-2.5 px-2 text-end whitespace-nowrap">{isAr ? 'قيمة المرتجع' : 'Return Total'}</th>
                  <th className="py-2.5 px-2 text-end whitespace-nowrap">{isAr ? 'إجراءات' : 'Actions'}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {creditNotes.map((cn) => (
                  <tr key={cn.id} className="hover:bg-rose-50/40 dark:hover:bg-rose-950/20">
                    <td dir="ltr" className="py-3 px-2 font-mono font-black text-rose-700 dark:text-rose-400 text-start whitespace-nowrap">
                      {cn.number}
                    </td>
                    <td dir="ltr" className="py-3 px-2 font-mono font-bold text-slate-700 dark:text-slate-300 text-start whitespace-nowrap">
                      {cn.originalInvoiceNumber ? `#${cn.originalInvoiceNumber}` : '—'}
                    </td>
                    <td className="py-3 px-2">
                      <div className="font-bold text-slate-900 dark:text-white">{cn.customerName}</div>
                      {cn.customerPhone && (
                        <div dir="ltr" className="text-[11px] font-mono text-slate-500 flex items-center gap-1">
                          <Phone className="w-3 h-3 text-teal-600" />
                          {cn.customerPhone}
                        </div>
                      )}
                    </td>
                    <td className="py-3 px-2">
                      <span
                        className={`inline-block px-2 py-0.5 rounded-lg text-[10px] font-extrabold ${
                          cn.returnMode === 'full'
                            ? 'bg-rose-100 text-rose-700 dark:bg-rose-950 dark:text-rose-300'
                            : 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300'
                        }`}
                      >
                        {cn.returnMode === 'full'
                          ? isAr
                            ? 'مرتجع كلي'
                            : 'Full Return'
                          : isAr
                          ? 'مرتجع جزئي'
                          : 'Partial Return'}
                      </span>
                      {cn.returnReason && (
                        <div className="text-[11px] text-slate-500 mt-0.5 truncate max-w-[200px]">{cn.returnReason}</div>
                      )}
                    </td>
                    <td className="py-3 px-2 text-xs text-slate-500 whitespace-nowrap">
                      {new Date(cn.date).toLocaleDateString(isAr ? 'ar-SA' : 'en-GB')}
                    </td>
                    <td className="py-3 px-2 text-end font-mono tabular-nums text-slate-600 dark:text-slate-300 whitespace-nowrap">
                      -{formatMoney(cn.vatAmount, cn.currency, lang)}
                    </td>
                    <td className="py-3 px-2 text-end font-mono font-black text-rose-700 dark:text-rose-400 tabular-nums whitespace-nowrap">
                      -{formatMoney(cn.total, cn.currency, lang)}
                    </td>
                    <td className="py-3 px-2 text-end whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          onClick={() => openInPrintStudio(cn.id)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-teal-50 dark:bg-teal-950/60 text-teal-700 dark:text-teal-300 text-xs font-extrabold hover:bg-teal-100"
                          title={isAr ? 'طباعة إشعار الدائن / PDF' : 'Print Credit Note / PDF'}
                        >
                          <Printer className="w-3.5 h-3.5" />
                          <span>{isAr ? 'طباعة' : 'Print'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => sendInvoicePdfViaWhatsApp({ invoice: cn, company, lang })}
                          className="p-2 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300"
                          title={isAr ? 'إرسال إشعار الدائن PDF عبر واتساب' : 'Send Credit Note PDF via WhatsApp'}
                        >
                          <Share2 className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
