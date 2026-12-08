import React from 'react';
import {
  TrendingUp,
  Wallet,
  Receipt,
  AlertTriangle,
  ShoppingCart,
  FilePlus2,
  Sparkles,
  Printer,
  Share2,
  Boxes,
  Settings,
  Phone,
  RotateCcw,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { DOC_TYPES, INVOICE_STATUS } from '../i18n/translations';
import { formatMoney } from '../utils/exportUtils';
import { sendInvoicePdfViaWhatsApp } from '../utils/invoicePdfExport';

export default function Dashboard() {
  const {
    lang,
    company,
    invoices,
    branches,
    activeBranchId,
    metrics,
    navigateTo,
    openInPrintStudio,
  } = useApp();

  const currency = company.defaultCurrency || 'SAR';
  const activeBranch = branches.find((b) => b.id === activeBranchId);

  const kpis = [
    {
      labelAr: 'صافي المبيعات (شامل الضريبة)',
      labelEn: 'Net Sales (Incl. VAT)',
      value: formatMoney(metrics.totalSales, currency, lang),
      sub:
        metrics.returnsCount > 0
          ? `${metrics.salesCount} ${lang === 'ar' ? 'فاتورة' : 'bills'} • ${lang === 'ar' ? 'مرتجعات:' : 'Returns:'} -${formatMoney(metrics.returnsTotal, currency, lang)}`
          : `${metrics.salesCount} ${lang === 'ar' ? 'فاتورة مبيعات' : 'sales invoices'}`,
      icon: TrendingUp,
      gradient: 'from-teal-600 to-emerald-600',
    },
    {
      labelAr: 'صافي الربح التقديري',
      labelEn: 'Estimated Net Profit',
      value: formatMoney(metrics.netProfit, currency, lang),
      sub: `${lang === 'ar' ? 'المصروفات:' : 'Expenses:'} ${formatMoney(metrics.totalExpenses, currency, lang)}`,
      icon: Wallet,
      gradient: 'from-indigo-600 to-sky-600',
    },
    {
      labelAr: 'صافي ضريبة القيمة المضافة المستحقة',
      labelEn: 'Net VAT Payable (ZATCA)',
      value: formatMoney(metrics.netVatDue, currency, lang),
      sub: `${lang === 'ar' ? 'مخرجات:' : 'Out:'} ${metrics.outputVat.toFixed(0)} | ${lang === 'ar' ? 'مدخلات:' : 'In:'} ${metrics.inputVat.toFixed(0)}`,
      icon: Receipt,
      gradient: 'from-amber-500 to-orange-600',
    },
    {
      labelAr: 'الذمم المتأخرة للتحصيل',
      labelEn: 'Overdue Receivables',
      value: formatMoney(metrics.overdueAmount, currency, lang),
      sub: `${metrics.overdueInvoices.length} ${lang === 'ar' ? 'فواتير متأخرة' : 'overdue bills'}`,
      icon: AlertTriangle,
      gradient: 'from-rose-500 to-pink-600',
    },
  ];

  // Visual chart data comparing Sales, Expenses, Net Profit, Output VAT, Input VAT
  const chartBars = [
    { label: lang === 'ar' ? 'المبيعات' : 'Sales', val: metrics.totalSales, color: 'bg-teal-500' },
    { label: lang === 'ar' ? 'المصروفات' : 'Expenses', val: metrics.totalExpenses, color: 'bg-rose-500' },
    { label: lang === 'ar' ? 'صافي الربح' : 'Net Profit', val: Math.max(0, metrics.netProfit), color: 'bg-indigo-500' },
    { label: lang === 'ar' ? 'ض. مخرجات' : 'Out VAT', val: metrics.outputVat, color: 'bg-amber-500' },
    { label: lang === 'ar' ? 'ض. مدخلات' : 'In VAT', val: metrics.inputVat, color: 'bg-sky-500' },
  ];
  const maxBar = Math.max(1, ...chartBars.map((b) => b.val));

  return (
    <div className="space-y-6 animate-slide-up">
      {/* Executive Welcome Bar */}
      <div className="rounded-3xl bg-gradient-to-br from-slate-900 via-teal-900 to-emerald-900 text-white p-6 shadow-xl flex flex-col lg:flex-row lg:items-center justify-between gap-5">
        <div className="flex items-start gap-4">
          {company.logoDataUrl && (
            <img
              src={company.logoDataUrl}
              alt={company.nameAr || 'Logo'}
              className="w-16 h-16 rounded-2xl object-contain bg-white p-1.5 shadow-md shrink-0"
            />
          )}
          <div className="space-y-1.5">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/15 text-xs font-extrabold text-amber-300">
              🏢 {lang === 'ar' ? activeBranch?.nameAr || 'الفرع الرئيسي' : activeBranch?.nameEn || 'Main Branch'}
            </span>
            <h1 className="text-2xl sm:text-3xl font-black">
              {company.nameAr?.trim() || company.nameEn?.trim()
                ? lang === 'ar'
                  ? company.nameAr || company.nameEn
                  : company.nameEn || company.nameAr
                : lang === 'ar'
                ? 'مرحباً بك في فاتورة برو'
                : 'Welcome to Fatora Pro'}
            </h1>
            <p className="text-xs sm:text-sm text-teal-100">
              {company.vatNumber?.trim()
                ? lang === 'ar'
                  ? `الرقم الضريبي: ${company.vatNumber} • نظام فوترة إلكترونية ZATCA QR`
                  : `VAT: ${company.vatNumber} • ZATCA TLV QR Invoicing`
                : lang === 'ar'
                ? 'نسخة نظيفة جاهزة لنشاطك التجاري — أضف اسم وشعار منشأتك ورقمك الضريبي من الإعدادات في ثوانٍ.'
                : 'Clean slate ready for your business — configure your company name, logo, and VAT number in Settings.'}
            </p>
          </div>
        </div>

        {/* Fast Action Buttons */}
        <div className="flex flex-wrap gap-2.5">
          {!company.nameAr?.trim() && (
            <button
              onClick={() => navigateTo('settings')}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-2xl bg-emerald-400 hover:bg-emerald-300 text-slate-950 font-black text-xs sm:text-sm shadow-md transition"
            >
              <Settings className="w-4 h-4" />
              <span>{lang === 'ar' ? 'إعداد اسم وشعار منشأتك' : 'Setup Company Profile'}</span>
            </button>
          )}
          <button
            onClick={() => navigateTo('pos')}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-2xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-black text-xs sm:text-sm shadow-md transition"
          >
            <ShoppingCart className="w-4 h-4" />
            <span>{lang === 'ar' ? 'فتح كاشير POS' : 'Open POS'}</span>
          </button>
          <button
            onClick={() => navigateTo('invoices')}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-2xl bg-white/15 hover:bg-white/25 border border-white/20 text-white font-extrabold text-xs sm:text-sm transition"
          >
            <FilePlus2 className="w-4 h-4" />
            <span>{lang === 'ar' ? 'فاتورة ضريبية جديدة' : 'New Invoice'}</span>
          </button>
          <button
            onClick={() => navigateTo('returns')}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-2xl bg-rose-500/25 hover:bg-rose-500/40 border border-rose-300/30 text-white font-extrabold text-xs sm:text-sm transition"
          >
            <RotateCcw className="w-4 h-4 text-rose-200" />
            <span>{lang === 'ar' ? 'المرتجعات' : 'Returns'}</span>
          </button>
          <button
            onClick={() => navigateTo('ai')}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-2xl bg-teal-500/30 hover:bg-teal-500/45 border border-teal-300/30 text-white font-extrabold text-xs sm:text-sm transition"
          >
            <Sparkles className="w-4 h-4 text-amber-300" />
            <span>{lang === 'ar' ? 'فاتورة بالذكاء الاصطناعي' : 'AI Invoice'}</span>
          </button>
        </div>
      </div>

      {/* 4 KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {kpis.map((kpi, idx) => {
          const Icon = kpi.icon;
          return (
            <div key={idx} className="enterprise-card rounded-3xl p-5 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-extrabold text-slate-500 dark:text-slate-400">
                  {lang === 'ar' ? kpi.labelAr : kpi.labelEn}
                </span>
                <div className={`w-10 h-10 rounded-2xl bg-gradient-to-br ${kpi.gradient} text-white flex items-center justify-center shadow-sm`}>
                  <Icon className="w-5 h-5" />
                </div>
              </div>
              <p className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white tabular-nums">
                {kpi.value}
              </p>
              <p className="text-[11px] font-bold text-slate-500 dark:text-slate-400">{kpi.sub}</p>
            </div>
          );
        })}
      </div>

      {/* Financial Bar Chart + Low Stock Alerts */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-8 enterprise-card rounded-3xl p-5 sm:p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-black text-base text-slate-900 dark:text-white">
              {lang === 'ar' ? '📊 الأداء المالي والضريبي المباشر' : '📊 Live Financial & VAT Snapshot'}
            </h2>
            <button
              onClick={() => navigateTo('reports')}
              className="text-xs font-extrabold text-teal-600 dark:text-teal-400 hover:underline"
            >
              {lang === 'ar' ? 'التقرير الضريبي الكامل ←' : 'Full Tax Report →'}
            </button>
          </div>
          <div className="grid grid-cols-5 gap-3 items-end h-48 pt-4">
            {chartBars.map((bar, i) => {
              const heightPct = Math.max(10, Math.round((bar.val / maxBar) * 100));
              return (
                <div key={i} className="flex flex-col items-center gap-2 h-full justify-end">
                  <span className="text-[11px] font-black text-slate-700 dark:text-slate-200 tabular-nums">
                    {Math.round(bar.val).toLocaleString('en-US')}
                  </span>
                  <div className="w-full max-w-[54px] bg-slate-100 dark:bg-slate-800 rounded-2xl h-32 flex items-end overflow-hidden p-1">
                    <div
                      className={`w-full rounded-xl ${bar.color} transition-all duration-500`}
                      style={{ height: `${heightPct}%` }}
                    />
                  </div>
                  <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400 text-center">
                    {bar.label}
                  </span>
                </div>
              );
            })}
          </div>
        </div>

        {/* Low Stock Branch Alert */}
        <div className="lg:col-span-4 enterprise-card rounded-3xl p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="font-black text-sm text-slate-900 dark:text-white flex items-center gap-1.5">
              <Boxes className="w-4 h-4 text-amber-500" />
              {lang === 'ar' ? 'تنبيهات انخفاض المخزون' : 'Low Stock Alerts'}
            </h2>
            <button
              onClick={() => navigateTo('inventory')}
              className="text-xs font-extrabold text-teal-600 dark:text-teal-400"
            >
              {lang === 'ar' ? 'إدارة الفروع' : 'Manage'}
            </button>
          </div>
          {metrics.lowStockProducts.length > 0 ? (
            <div className="space-y-2.5">
              {metrics.lowStockProducts.map((p) => (
                <div
                  key={p.id}
                  className="p-3 rounded-2xl bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200/80 dark:border-amber-800/60 flex items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <p className="text-xs font-extrabold text-slate-900 dark:text-white truncate">
                      {lang === 'ar' ? p.nameAr : p.nameEn}
                    </p>
                    <p className="text-[11px] text-slate-500">SKU: {p.sku}</p>
                  </div>
                  <span className="px-2.5 py-1 rounded-xl bg-rose-100 dark:bg-rose-950 text-rose-700 dark:text-rose-300 text-xs font-black shrink-0">
                    {p.stockByBranch?.[activeBranchId] ?? 0} {lang === 'ar' ? 'متبقي' : 'left'}
                  </span>
                </div>
              ))}
            </div>
          ) : (
            <div className="p-6 text-center text-xs font-bold text-emerald-600 dark:text-emerald-400">
              ✅ {lang === 'ar' ? 'جميع المنتجات في الفرع الحالي متوفرة بكميات ممتازة!' : 'All stock levels in this branch are healthy!'}
            </div>
          )}
        </div>
      </div>

      {/* Recent Documents Table */}
      <div className="enterprise-card rounded-3xl p-5 sm:p-6 space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="font-black text-base text-slate-900 dark:text-white">
            {lang === 'ar' ? '🧾 أحدث الفواتير والمستندات' : '🧾 Recent Invoices & Documents'}
          </h2>
          <button
            onClick={() => navigateTo('invoices')}
            className="text-xs font-extrabold text-teal-600 dark:text-teal-400 hover:underline"
          >
            {lang === 'ar' ? 'عرض الكل' : 'View All'}
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-start text-xs sm:text-sm">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                <th className="py-2.5 px-2 text-start">{lang === 'ar' ? 'الرقم' : 'No.'}</th>
                <th className="py-2.5 px-2 text-start">{lang === 'ar' ? 'النوع' : 'Type'}</th>
                <th className="py-2.5 px-2 text-start">{lang === 'ar' ? 'العميل' : 'Customer'}</th>
                <th className="py-2.5 px-2 text-end">{lang === 'ar' ? 'الإجمالي' : 'Total'}</th>
                <th className="py-2.5 px-2 text-center">{lang === 'ar' ? 'الحالة' : 'Status'}</th>
                <th className="py-2.5 px-2 text-end">{lang === 'ar' ? 'إجراءات' : 'Actions'}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {invoices.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-10 text-center space-y-2">
                    <p className="text-sm font-extrabold text-slate-600 dark:text-slate-300">
                      {lang === 'ar' ? 'لا توجد فواتير صادرة بعد — قاعدة البيانات نظيفة وجاهزة لعملك!' : 'No invoices issued yet — clean workspace ready for your business!'}
                    </p>
                    <button
                      onClick={() => navigateTo('invoices')}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-extrabold"
                    >
                      <FilePlus2 className="w-4 h-4" />
                      {lang === 'ar' ? 'إصدار أول فاتورة الآن' : 'Issue First Invoice'}
                    </button>
                  </td>
                </tr>
              ) : (
                invoices.slice(0, 6).map((inv) => {
                  const dm = DOC_TYPES[inv.type] || DOC_TYPES.tax_invoice;
                  const st = INVOICE_STATUS[inv.status] || INVOICE_STATUS.paid;
                  return (
                    <tr key={inv.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/50">
                      <td dir="ltr" className="py-3 px-2 font-mono font-extrabold text-start whitespace-nowrap">
                        {inv.number}
                      </td>
                      <td className="py-3 px-2 whitespace-nowrap">
                        <span className={`inline-block whitespace-nowrap px-2.5 py-1 rounded-lg text-[11px] font-extrabold ${dm.color}`}>
                          {dm[lang]}
                        </span>
                      </td>
                      <td className="py-3 px-2">
                        <div className="font-bold">{inv.customerName}</div>
                        {inv.customerPhone && (
                          <div dir="ltr" className="text-[11px] font-mono text-slate-500 flex items-center gap-1">
                            <Phone className="w-3 h-3 text-teal-600" />
                            {inv.customerPhone}
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-2 text-end font-black tabular-nums whitespace-nowrap">
                        {formatMoney(inv.total, inv.currency, lang)}
                      </td>
                      <td className="py-3 px-2 text-center whitespace-nowrap">
                        <span className={`inline-block whitespace-nowrap px-2.5 py-1 rounded-lg text-[11px] font-extrabold ${st.badge}`}>
                          {st[lang]}
                        </span>
                      </td>
                      <td className="py-3 px-2 text-end whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            onClick={() => openInPrintStudio(inv.id)}
                            className="p-2 rounded-xl bg-teal-50 dark:bg-teal-950/60 text-teal-700 dark:text-teal-300 hover:bg-teal-100"
                            title={lang === 'ar' ? 'معاينة وطباعة' : 'Print Preview'}
                          >
                            <Printer className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => sendInvoicePdfViaWhatsApp({ invoice: inv, company, lang })}
                            className="p-2 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100"
                            title={lang === 'ar' ? 'إرسال الفاتورة PDF عبر واتساب' : 'Send PDF via WhatsApp'}
                          >
                            <Share2 className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
