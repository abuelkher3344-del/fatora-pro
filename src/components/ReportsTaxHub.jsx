import React, { useMemo, useState } from 'react';
import {
  FileSpreadsheet,
  Printer,
  TrendingUp,
  Receipt,
  Scale,
  Users,
  Truck,
  Package,
  Download,
  Calculator,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { formatMoney, exportToExcelCSV } from '../utils/exportUtils';

export default function ReportsTaxHub() {
  const { lang, company, invoices, expenses, products, customers, suppliers, vouchers, metrics, showToast } = useApp();
  const isAr = lang === 'ar';
  const currency = company.defaultCurrency || 'SAR';

  const [selectedPartyType, setSelectedPartyType] = useState('customer');
  const [selectedPartyId, setSelectedPartyId] = useState('');

  // Top Selling Products computed live from sales invoices minus credit notes
  const topProducts = useMemo(() => {
    const map = new Map();
    const relevantInvs = invoices.filter((i) => i.type === 'tax_invoice' || i.type === 'simplified_invoice' || i.type === 'credit_note');
    for (const inv of relevantInvs) {
      const sign = inv.type === 'credit_note' ? -1 : 1;
      for (const item of inv.items || []) {
        const key = item.productId || item.nameAr;
        const prev = map.get(key) || {
          id: key,
          nameAr: item.nameAr,
          nameEn: item.nameEn || item.nameAr,
          qtySold: 0,
          revenue: 0,
        };
        prev.qtySold += sign * Number(item.qty || 0);
        prev.revenue += sign * (Number(item.qty || 0) * Number(item.price || 0) - Number(item.discount || 0));
        map.set(key, prev);
      }
    }
    return [...map.values()]
      .filter((p) => p.qtySold > 0 || p.revenue > 0)
      .sort((a, b) => b.revenue - a.revenue);
  }, [invoices]);

  // Taxable sales & purchases excluding VAT
  const grossSalesExclVat = Math.max(0, (metrics.grossSales ?? metrics.totalSales) - (metrics.grossOutputVat ?? metrics.outputVat));
  const returnsExclVat = Math.max(0, (metrics.returnsTotal || 0) - (metrics.returnsVat || 0));
  const netSalesExclVat = Math.max(0, metrics.totalSales - metrics.outputVat);
  const netExpensesExclVat = Math.max(0, metrics.totalExpenses - metrics.inputVat);
  const profitMargin = netSalesExclVat > 0 ? ((metrics.netProfit / netSalesExclVat) * 100).toFixed(1) : '0.0';

  // Customer / Supplier Account Statement rows
  const statementParties = selectedPartyType === 'customer' ? customers : suppliers;
  const activeParty = statementParties.find((p) => p.id === selectedPartyId) || statementParties[1] || statementParties[0];

  const statementLines = useMemo(() => {
    if (!activeParty) return [];
    const lines = [];
    if (selectedPartyType === 'customer') {
      invoices
        .filter((i) => i.customerId === activeParty.id && (i.type === 'tax_invoice' || i.type === 'simplified_invoice' || i.type === 'credit_note'))
        .forEach((inv) => {
          lines.push({
            date: inv.date,
            ref: inv.number,
            desc: inv.type === 'credit_note' ? (isAr ? 'إشعار دائن (مرتجع)' : 'Credit Note') : (isAr ? 'فاتورة مبيعات ضريبية' : 'Sales Tax Invoice'),
            debit: inv.type === 'credit_note' ? 0 : Number(inv.total || 0),
            credit: inv.type === 'credit_note' ? Number(inv.total || 0) : Number(inv.paidAmount || 0),
          });
        });
      vouchers
        .filter((v) => v.partyType === 'customer' && v.partyId === activeParty.id)
        .forEach((v) => {
          lines.push({
            date: v.date,
            ref: v.reference || v.id,
            desc: isAr ? `سند قبض (${v.notes || ''})` : `Receipt Voucher (${v.notes || ''})`,
            debit: 0,
            credit: Number(v.amount || 0),
          });
        });
    } else {
      expenses
        .filter((e) => e.supplierName === activeParty.name)
        .forEach((e) => {
          lines.push({
            date: e.date,
            ref: e.invoiceNumber || e.id,
            desc: `${isAr ? 'فاتورة مشتريات / مصروف' : 'Purchase / Expense'} — ${e.category || ''}`,
            debit: 0,
            credit: Number(e.total || 0),
          });
        });
      vouchers
        .filter((v) => v.partyType === 'supplier' && v.partyId === activeParty.id)
        .forEach((v) => {
          lines.push({
            date: v.date,
            ref: v.reference || v.id,
            desc: isAr ? `سند صرف (${v.notes || ''})` : `Payment Voucher (${v.notes || ''})`,
            debit: Number(v.amount || 0),
            credit: 0,
          });
        });
    }
    return lines.sort((a, b) => new Date(b.date) - new Date(a.date));
  }, [activeParty, selectedPartyType, invoices, expenses, vouchers, isAr]);

  const handleExportVatReturn = () => {
    exportToExcelCSV(
      `FatoraPro-VAT-Return-${new Date().toISOString().slice(0, 10)}.csv`,
      isAr
        ? ['البند الضريبي', 'المبلغ الخاضع للضريبة', 'قيمة الضريبة (VAT)', 'العملة']
        : ['Tax Line Item', 'Taxable Base', 'VAT Amount', 'Currency'],
      [
        [isAr ? 'إجمالي المبيعات الخاضعة للضريبة (قبل المرتجعات)' : 'Gross Standard Rated Sales', grossSalesExclVat.toFixed(2), (metrics.grossOutputVat ?? metrics.outputVat).toFixed(2), currency],
        [isAr ? 'المرتجعات والإشعارات الدائنة (تخفيض المبيعات والضريبة)' : 'Sales Returns & Credit Notes', (-returnsExclVat).toFixed(2), (-(metrics.returnsVat || 0)).toFixed(2), currency],
        [isAr ? 'صافي المبيعات الخاضعة للضريبة (بعد المرتجعات)' : 'Net Standard Rated Sales (Output)', netSalesExclVat.toFixed(2), metrics.outputVat.toFixed(2), currency],
        [isAr ? 'المشتريات والمصروفات الخاضعة للضريبة (مدخلات)' : 'Standard Rated Purchases (Input)', netExpensesExclVat.toFixed(2), metrics.inputVat.toFixed(2), currency],
        [isAr ? 'صافي ضريبة القيمة المضافة المستحقة للسداد' : 'Net VAT Due / Payable', '-', metrics.netVatDue.toFixed(2), currency],
      ]
    );
    showToast(isAr ? 'تم تصدير تقرير الإقرار الضريبي إلى Excel/CSV بنجاح' : 'VAT Tax Return exported to Excel/CSV');
  };

  const handleExportSalesLedger = () => {
    exportToExcelCSV(
      `FatoraPro-Invoices-Ledger-${new Date().toISOString().slice(0, 10)}.csv`,
      isAr
        ? ['رقم الفاتورة', 'النوع', 'التاريخ', 'كود العميل', 'العميل', 'رقم هاتف العميل', 'طريقة الدفع', 'قبل الضريبة', 'الضريبة', 'الإجمالي', 'الحالة']
        : ['Number', 'Type', 'Date', 'Customer Code', 'Customer', 'Customer Phone', 'Payment', 'Subtotal', 'VAT', 'Total', 'Status'],
      invoices.map((i) => [
        i.number,
        i.type,
        new Date(i.date).toLocaleDateString('en-CA'),
        i.customerCode || '',
        i.customerName,
        i.customerPhone || '',
        i.paymentMethod || 'cash',
        Number(i.subtotal || 0).toFixed(2),
        Number(i.vatAmount || 0).toFixed(2),
        Number(i.total || 0).toFixed(2),
        i.status,
      ])
    );
    showToast(isAr ? 'تم تصدير سجل الفواتير إلى Excel/CSV' : 'Invoices ledger exported');
  };

  const handleExportStatement = () => {
    if (!activeParty) return;
    exportToExcelCSV(
      `Statement-${activeParty.name.replace(/\s+/g, '_')}.csv`,
      isAr ? ['التاريخ', 'المرجع', 'البيان', 'مدين', 'دائن'] : ['Date', 'Reference', 'Description', 'Debit', 'Credit'],
      statementLines.map((l) => [
        new Date(l.date).toLocaleDateString('en-CA'),
        l.ref,
        l.desc,
        l.debit.toFixed(2),
        l.credit.toFixed(2),
      ])
    );
    showToast(isAr ? 'تم تصدير كشف الحساب بنجاح' : 'Account statement exported');
  };

  return (
    <div className="space-y-6 print-container">
      {/* Header & Global Export Actions */}
      <div className="flex flex-wrap items-center justify-between gap-3 no-print">
        <div>
          <h2 className="text-xl font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
            <Scale className="w-6 h-6 text-teal-600" />
            {isAr ? 'التقارير المالية والإقرار الضريبي (ZATCA VAT)' : 'Executive Financial & VAT Tax Reports'}
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            {isAr
              ? 'حساب فوري لضريبة المخرجات والمدخلات، الأرباح والخسائر، وكشوفات الحسابات الجاهزة للتصدير والطباعة.'
              : 'Real-time Output vs Input VAT return, Profit & Loss statement, top products, and Excel/PDF exports.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={handleExportVatReturn}
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-sm transition"
          >
            <FileSpreadsheet className="w-4 h-4" />
            {isAr ? 'تصدير الإقرار (Excel)' : 'Export VAT (CSV)'}
          </button>
          <button
            onClick={handleExportSalesLedger}
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-900 dark:bg-slate-700 text-white text-xs font-bold transition"
          >
            <Download className="w-4 h-4" />
            {isAr ? 'سجل المبيعات CSV' : 'Sales Ledger CSV'}
          </button>
          <button
            onClick={() => window.print()}
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-bold transition"
          >
            <Printer className="w-4 h-4" />
            {isAr ? 'طباعة / PDF' : 'Print / PDF'}
          </button>
        </div>
      </div>

      {/* Printable Financial & VAT Tax Return Area */}
      <div id="fatora-print-area" className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Official VAT Tax Return Card */}
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 shadow-sm">
          <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3 mb-4">
            <div className="flex items-center gap-2">
              <div className="w-9 h-9 rounded-xl bg-teal-50 dark:bg-teal-950/60 text-teal-600 flex items-center justify-center">
                <Receipt className="w-5 h-5" />
              </div>
              <div>
                <h3 className="font-extrabold text-sm text-slate-900 dark:text-white">
                  {isAr ? 'تقرير الإقرار الضريبي (ضريبة القيمة المضافة)' : 'VAT Tax Return Summary'}
                </h3>
                <p className="text-[11px] text-slate-500">
                  {isAr
                    ? `الرقم الضريبي للمنشأة: ${company.vatNumber || 'غير مُعدّ بعد'}`
                    : `Company VAT #: ${company.vatNumber || 'Not configured yet'}`}
                </p>
              </div>
            </div>
            <span className="px-2.5 py-1 rounded-full text-[11px] font-bold bg-teal-100 text-teal-800 dark:bg-teal-950 dark:text-teal-300">
              {company.defaultVatRate}% VAT
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-700 text-slate-500">
                  <th className="py-2 text-start font-bold">{isAr ? 'البند' : 'Description'}</th>
                  <th className="py-2 text-end font-bold">{isAr ? 'المبلغ الأساسي' : 'Base Amount'}</th>
                  <th className="py-2 text-end font-bold">{isAr ? 'الضريبة' : 'VAT'}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                <tr>
                  <td className="py-3 font-bold text-slate-800 dark:text-slate-200">
                    {isAr ? '1أ. إجمالي المبيعات الخاضعة للضريبة (ضريبة المخرجات)' : '1a. Gross Standard Rated Sales (Output VAT)'}
                  </td>
                  <td className="py-3 text-end font-mono">{formatMoney(grossSalesExclVat, currency, lang)}</td>
                  <td className="py-3 text-end font-mono font-bold text-emerald-600">
                    +{formatMoney(metrics.grossOutputVat ?? metrics.outputVat, currency, lang)}
                  </td>
                </tr>
                <tr>
                  <td className="py-3 font-bold text-rose-700 dark:text-rose-400">
                    {isAr ? `1ب. المرتجعات والإشعارات الدائنة (${metrics.returnsCount || 0})` : `1b. Sales Returns & Credit Notes (${metrics.returnsCount || 0})`}
                  </td>
                  <td className="py-3 text-end font-mono text-rose-600">
                    -{formatMoney(returnsExclVat, currency, lang)}
                  </td>
                  <td className="py-3 text-end font-mono font-bold text-rose-600">
                    -{formatMoney(metrics.returnsVat || 0, currency, lang)}
                  </td>
                </tr>
                <tr>
                  <td className="py-3 font-bold text-slate-800 dark:text-slate-200">
                    {isAr ? '2. مشتريات ومصروفات قابلة للاسترداد (ضريبة المدخلات)' : '2. Recoverable Purchases (Input VAT)'}
                  </td>
                  <td className="py-3 text-end font-mono">{formatMoney(netExpensesExclVat, currency, lang)}</td>
                  <td className="py-3 text-end font-mono font-bold text-rose-600">
                    -{formatMoney(metrics.inputVat, currency, lang)}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>

          <div className="mt-4 p-4 rounded-xl bg-gradient-to-l from-teal-600 to-emerald-700 text-white flex items-center justify-between">
            <div>
              <div className="text-xs opacity-90 font-semibold">
                {metrics.netVatDue >= 0
                  ? isAr
                    ? 'صافي الضريبة المستحقة لهيئة الزكاة والضريبة'
                    : 'Net VAT Payable to Tax Authority'
                  : isAr
                  ? 'صافي الرصيد الضريبي القابل للاسترداد'
                  : 'Net VAT Credit / Refundable'}
              </div>
              <div className="text-[11px] opacity-80 mt-0.5">
                {isAr ? 'ضريبة المخرجات مطروحاً منها ضريبة المدخلات' : 'Output VAT minus Recoverable Input VAT'}
              </div>
            </div>
            <div className="text-xl font-black font-mono">{formatMoney(Math.abs(metrics.netVatDue), currency, lang)}</div>
          </div>
        </div>

        {/* Profit & Loss Statement (P&L) */}
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 shadow-sm">
          <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3 mb-4">
            <div className="flex items-center gap-2">
              <div className="w-9 h-9 rounded-xl bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 flex items-center justify-center">
                <TrendingUp className="w-5 h-5" />
              </div>
              <div>
                <h3 className="font-extrabold text-sm text-slate-900 dark:text-white">
                  {isAr ? 'قائمة الأرباح والخسائر التشغيلية (P&L)' : 'Profit & Loss Statement (P&L)'}
                </h3>
                <p className="text-[11px] text-slate-500">
                  {isAr ? 'الإيرادات والمصروفات صافية بدون ضريبة القيمة المضافة' : 'Net operating revenues & expenses (excl. VAT)'}
                </p>
              </div>
            </div>
            <span className="px-2.5 py-1 rounded-full text-[11px] font-bold bg-indigo-100 text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300">
              {isAr ? `هامش ${profitMargin}%` : `${profitMargin}% Margin`}
            </span>
          </div>

          <div className="space-y-3 text-sm">
            <div className="flex items-center justify-between p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60">
              <span className="font-semibold text-slate-600 dark:text-slate-300">
                {isAr ? 'إجمالي الإيرادات الصافية (بدون ضريبة)' : 'Net Sales Revenue (Excl. VAT)'}
              </span>
              <span className="font-extrabold font-mono text-slate-900 dark:text-white">
                {formatMoney(netSalesExclVat, currency, lang)}
              </span>
            </div>
            <div className="flex items-center justify-between p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60">
              <span className="font-semibold text-slate-600 dark:text-slate-300">
                {isAr ? 'المصروفات والمشتريات التشغيلية (بدون ضريبة)' : 'Operating Expenses & COGS (Excl. VAT)'}
              </span>
              <span className="font-extrabold font-mono text-rose-600">
                -{formatMoney(netExpensesExclVat, currency, lang)}
              </span>
            </div>
            <div className="flex items-center justify-between p-3 rounded-xl bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200/70 dark:border-amber-800/40">
              <span className="font-semibold text-amber-800 dark:text-amber-300">
                {isAr ? 'الذمم الآجلة غير المحصّلة (قيد التحصيل)' : 'Outstanding Receivables (Unpaid)'}
              </span>
              <span className="font-extrabold font-mono text-amber-700 dark:text-amber-300">
                {formatMoney(metrics.overdueAmount, currency, lang)}
              </span>
            </div>
            <div className="flex items-center justify-between p-4 rounded-xl bg-slate-900 dark:bg-slate-800 text-white">
              <div className="flex items-center gap-2">
                <Calculator className="w-5 h-5 text-emerald-400" />
                <span className="font-extrabold">{isAr ? 'صافي الربح التشغيلي التقديري' : 'Estimated Net Operating Profit'}</span>
              </div>
              <span className={`text-lg font-black font-mono ${metrics.netProfit >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                {formatMoney(metrics.netProfit, currency, lang)}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Top Selling Products & Customer/Supplier Statements */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 no-print">
        {/* Top Products */}
        <div className="lg:col-span-5 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 shadow-sm">
          <div className="flex items-center justify-between mb-4">
            <h3 className="font-extrabold text-sm text-slate-900 dark:text-white flex items-center gap-2">
              <Package className="w-4 h-4 text-teal-600" />
              {isAr ? 'الأصناف الأكثر مبيعاً وإيراداً' : 'Top Performing Products'}
            </h3>
            <span className="text-[11px] font-bold text-slate-400">{topProducts.length} {isAr ? 'صنف' : 'items'}</span>
          </div>

          <div className="space-y-2.5">
            {topProducts.length === 0 ? (
              <p className="text-xs text-slate-400 text-center py-6">{isAr ? 'لا توجد مبيعات مسجلة بعد' : 'No sales recorded yet'}</p>
            ) : (
              topProducts.slice(0, 6).map((item, idx) => {
                const maxRev = topProducts[0]?.revenue || 1;
                const pct = Math.max(8, Math.round((item.revenue / maxRev) * 100));
                const catalogMatch = products.find((p) => p.id === item.id);
                const totalStock = catalogMatch
                  ? Object.values(catalogMatch.stockByBranch || {}).reduce((s, v) => s + Number(v || 0), 0)
                  : null;
                return (
                  <div key={item.id} className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/50 space-y-1.5">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-bold text-slate-800 dark:text-slate-100 truncate">
                        {idx + 1}. {isAr ? item.nameAr : item.nameEn}
                      </span>
                      <span className="font-mono font-extrabold text-teal-600 shrink-0">
                        {formatMoney(item.revenue, currency, lang)}
                      </span>
                    </div>
                    <div className="w-full h-1.5 rounded-full bg-slate-200 dark:bg-slate-700 overflow-hidden">
                      <div className="h-full rounded-full bg-teal-500" style={{ width: `${pct}%` }} />
                    </div>
                    <div className="flex items-center justify-between text-[11px] text-slate-500">
                      <span>{isAr ? `الكمية المباعة: ${item.qtySold}` : `Sold: ${item.qtySold}`}</span>
                      {totalStock !== null && totalStock < 900 && (
                        <span>{isAr ? `المتوفر بكل الفروع: ${totalStock}` : `Total Stock: ${totalStock}`}</span>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* Account Statements (Customer / Supplier) */}
        <div className="lg:col-span-7 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
            <h3 className="font-extrabold text-sm text-slate-900 dark:text-white flex items-center gap-2">
              {selectedPartyType === 'customer' ? (
                <Users className="w-4 h-4 text-sky-600" />
              ) : (
                <Truck className="w-4 h-4 text-amber-600" />
              )}
              {isAr ? 'كشف حساب العملاء والموردين' : 'Customer & Supplier Statements'}
            </h3>

            <div className="flex items-center gap-2">
              <div className="inline-flex rounded-xl bg-slate-100 dark:bg-slate-800 p-0.5 text-xs font-bold">
                <button
                  onClick={() => {
                    setSelectedPartyType('customer');
                    setSelectedPartyId('');
                  }}
                  className={`px-3 py-1 rounded-lg transition ${
                    selectedPartyType === 'customer' ? 'bg-white dark:bg-slate-700 text-teal-600 shadow-sm' : 'text-slate-500'
                  }`}
                >
                  {isAr ? 'العملاء' : 'Customers'}
                </button>
                <button
                  onClick={() => {
                    setSelectedPartyType('supplier');
                    setSelectedPartyId('');
                  }}
                  className={`px-3 py-1 rounded-lg transition ${
                    selectedPartyType === 'supplier' ? 'bg-white dark:bg-slate-700 text-teal-600 shadow-sm' : 'text-slate-500'
                  }`}
                >
                  {isAr ? 'الموردون' : 'Suppliers'}
                </button>
              </div>
              <button
                onClick={handleExportStatement}
                className="p-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200"
                title={isAr ? 'تصدير كشف الحساب CSV' : 'Export Statement CSV'}
              >
                <FileSpreadsheet className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 mb-4 p-3 rounded-xl bg-slate-50 dark:bg-slate-800/50">
            <select
              value={activeParty?.id || ''}
              onChange={(e) => setSelectedPartyId(e.target.value)}
              className="flex-1 min-w-[200px] px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-bold"
            >
              {statementParties.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>

            {activeParty && (
              <div className="text-end">
                <div className="text-[11px] text-slate-500">{isAr ? 'الرصيد الحالي المستحق' : 'Current Balance Due'}</div>
                <div className="text-sm font-black font-mono text-rose-600">
                  {formatMoney(activeParty.balance || 0, currency, lang)}
                </div>
              </div>
            )}
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-700 text-slate-500">
                  <th className="py-2 text-start font-bold">{isAr ? 'التاريخ' : 'Date'}</th>
                  <th className="py-2 text-start font-bold">{isAr ? 'المرجع' : 'Ref'}</th>
                  <th className="py-2 text-start font-bold">{isAr ? 'البيان' : 'Description'}</th>
                  <th className="py-2 text-end font-bold">{isAr ? 'مدين' : 'Debit'}</th>
                  <th className="py-2 text-end font-bold">{isAr ? 'دائن' : 'Credit'}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {statementLines.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-8 text-center text-slate-400">
                      {isAr ? 'لا توجد حركات مالية مسجلة لهذا الحساب حالياً' : 'No ledger transactions found for this party'}
                    </td>
                  </tr>
                ) : (
                  statementLines.map((line, i) => (
                    <tr key={i} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                      <td className="py-2.5 text-slate-500 font-mono">
                        {new Date(line.date).toLocaleDateString(isAr ? 'ar-SA' : 'en-GB')}
                      </td>
                      <td className="py-2.5 font-mono font-bold text-slate-800 dark:text-slate-200">{line.ref}</td>
                      <td className="py-2.5 text-slate-600 dark:text-slate-300">{line.desc}</td>
                      <td className="py-2.5 text-end font-mono text-rose-600 font-semibold">
                        {line.debit > 0 ? formatMoney(line.debit, currency, lang) : '-'}
                      </td>
                      <td className="py-2.5 text-end font-mono text-emerald-600 font-semibold">
                        {line.credit > 0 ? formatMoney(line.credit, currency, lang) : '-'}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
