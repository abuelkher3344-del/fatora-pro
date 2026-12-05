import React, { useState, useMemo } from 'react';
import {
  FileText,
  Plus,
  Printer,
  Share2,
  ArrowRightLeft,
  CheckCircle2,
  Trash2,
  X,
  Phone,
  User,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { DOC_TYPES, INVOICE_STATUS, PAYMENT_METHODS } from '../i18n/translations';
import { CURRENCIES, formatMoney, buildWhatsAppInvoiceUrl } from '../utils/exportUtils';

export default function InvoicesHub() {
  const {
    lang,
    invoices,
    customers,
    products,
    company,
    createInvoice,
    saveParty,
    convertQuotationToInvoice,
    markInvoicePaid,
    openInPrintStudio,
    showToast,
  } = useApp();

  const [filterType, setFilterType] = useState('ALL');
  const [modalOpen, setModalOpen] = useState(false);

  const [form, setForm] = useState({
    type: 'tax_invoice',
    customerId: 'c-walkin',
    customerName: '',
    customerPhone: '',
    customerVat: '',
    currency: company.defaultCurrency || 'SAR',
    vatRate: company.defaultVatRate ?? 15,
    paymentMethod: 'transfer',
    discountTotal: 0,
    notes: '',
    items: [
      {
        productId: '',
        nameAr: '',
        nameEn: '',
        qty: 1,
        price: 0,
        discount: 0,
      },
    ],
  });

  const openNewDocModal = () => {
    const firstProd = products[0];
    setForm({
      type: 'tax_invoice',
      customerId: 'c-walkin',
      customerName: '',
      customerPhone: '',
      customerVat: '',
      currency: company.defaultCurrency || 'SAR',
      vatRate: company.defaultVatRate ?? 15,
      paymentMethod: 'transfer',
      discountTotal: 0,
      notes: '',
      items: [
        {
          productId: firstProd?.id || '',
          nameAr: firstProd?.nameAr || '',
          nameEn: firstProd?.nameEn || '',
          qty: 1,
          price: firstProd?.price || 0,
          discount: 0,
        },
      ],
    });
    setModalOpen(true);
  };

  const handleSelectCustomer = (custId) => {
    const match = customers.find((c) => c.id === custId);
    if (match && match.id !== 'c-walkin') {
      setForm((prev) => ({
        ...prev,
        customerId: match.id,
        customerName: match.name || '',
        customerPhone: match.phone || '',
        customerVat: match.vatNumber || '',
      }));
    } else {
      setForm((prev) => ({
        ...prev,
        customerId: 'c-walkin',
        customerName: '',
        customerPhone: '',
        customerVat: '',
      }));
    }
  };

  const filtered = useMemo(
    () => (filterType === 'ALL' ? invoices : invoices.filter((i) => i.type === filterType)),
    [invoices, filterType]
  );

  const addLine = () => {
    const p = products[0];
    setForm((prev) => ({
      ...prev,
      items: [
        ...prev.items,
        { productId: p?.id || '', nameAr: p?.nameAr || '', nameEn: p?.nameEn || '', qty: 1, price: p?.price || 0, discount: 0 },
      ],
    }));
  };

  const updateLine = (idx, patch) => {
    setForm((prev) => ({
      ...prev,
      items: prev.items.map((it, i) => (i === idx ? { ...it, ...patch } : it)),
    }));
  };

  const removeLine = (idx) => {
    setForm((prev) => ({ ...prev, items: prev.items.filter((_, i) => i !== idx) }));
  };

  const rawSub = form.items.reduce((s, i) => s + Number(i.qty || 0) * Number(i.price || 0) - Number(i.discount || 0), 0);
  const netSub = Math.max(0, rawSub - Number(form.discountTotal || 0));
  const vatAmt = Number(((netSub * Number(form.vatRate || 0)) / 100).toFixed(2));
  const grandTotal = Number((netSub + vatAmt).toFixed(2));

  const handleSubmit = async (e) => {
    e.preventDefault();
    const validItems = form.items.filter((it) => (it.nameAr || it.nameEn || '').trim() && Number(it.qty) > 0);
    if (!validItems.length) {
      showToast(lang === 'ar' ? 'أضف بنداً واحداً على الأقل مع الاسم والسعر' : 'Add at least one item', 'error');
      return;
    }
    const selectedCust = customers.find((c) => c.id === form.customerId);
    const finalName = form.customerName.trim() || selectedCust?.name || (lang === 'ar' ? 'عميل نقدي' : 'Walk-in');
    const finalPhone = form.customerPhone.trim() || selectedCust?.phone || '';
    const finalVat = form.customerVat.trim() || selectedCust?.vatNumber || '';

    // Auto-save new customer into CRM if name & phone entered manually
    let finalCustId = selectedCust?.id || 'c-walkin';
    if (form.customerName.trim() && finalCustId === 'c-walkin' && finalPhone) {
      const exists = customers.find((c) => c.phone === finalPhone);
      if (exists) finalCustId = exists.id;
      else await saveParty('customer', { name: finalName, phone: finalPhone, email: '', vatNumber: finalVat, balance: 0 });
    }

    const created = await createInvoice({
      ...form,
      items: validItems.map((it) => ({ ...it, nameEn: it.nameEn || it.nameAr })),
      customerId: finalCustId,
      customerName: finalName,
      customerPhone: finalPhone,
      customerVat: finalVat,
    });
    setModalOpen(false);
    showToast(`${lang === 'ar' ? 'تم إصدار المستند:' : 'Document issued:'} ${created.number}`);
    openInPrintStudio(created.id);
  };

  return (
    <div className="space-y-6 animate-slide-up">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-black text-slate-900 dark:text-white flex items-center gap-2.5">
            <span className="w-10 h-10 rounded-2xl bg-gradient-to-br from-teal-600 to-sky-600 text-white flex items-center justify-center shadow-md">
              <FileText className="w-5 h-5" />
            </span>
            {lang === 'ar' ? 'الفواتير والمستندات المحاسبية (ZATCA)' : 'Accounting Invoices & Documents'}
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1">
            {lang === 'ar'
              ? 'فواتير ضريبية ومبسطة بـ ZATCA TLV QR، عروض أسعار قابلة للتحويل، أوامر شراء، وإشعارات دائنة ومدينة.'
              : 'ZATCA TLV QR Tax Invoices, Simplified Receipts, 1-Click Convertible Quotations, POs, Credit & Debit Notes.'}
          </p>
        </div>
        <button
          onClick={openNewDocModal}
          className="inline-flex items-center gap-2 px-5 py-3 rounded-2xl bg-gradient-to-r from-teal-600 to-emerald-600 text-white font-extrabold text-xs sm:text-sm shadow-md self-start"
        >
          <Plus className="w-4 h-4" />
          <span>{lang === 'ar' ? 'إصدار مستند جديد' : 'Create Document'}</span>
        </button>
      </div>

      {/* Filter Tabs */}
      <div className="flex flex-wrap gap-2">
        <button
          onClick={() => setFilterType('ALL')}
          className={`px-3.5 py-2 rounded-xl text-xs font-extrabold ${
            filterType === 'ALL'
              ? 'bg-slate-900 dark:bg-teal-600 text-white'
              : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300'
          }`}
        >
          {lang === 'ar' ? `الكل (${invoices.length})` : `All (${invoices.length})`}
        </button>
        {Object.entries(DOC_TYPES).map(([k, v]) => (
          <button
            key={k}
            onClick={() => setFilterType(k)}
            className={`px-3.5 py-2 rounded-xl text-xs font-extrabold ${
              filterType === k
                ? 'bg-teal-600 text-white'
                : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300'
            }`}
          >
            {v[lang]}
          </button>
        ))}
      </div>

      {/* Empty State when 0 invoices */}
      {filtered.length === 0 && (
        <div className="enterprise-card rounded-3xl p-10 text-center space-y-3">
          <FileText className="w-10 h-10 text-teal-600 mx-auto opacity-75" />
          <h3 className="font-black text-base text-slate-800 dark:text-white">
            {lang === 'ar' ? 'لا توجد فواتير أو مستندات حالياً' : 'No Invoices or Documents Yet'}
          </h3>
          <p className="text-xs text-slate-500">
            {lang === 'ar'
              ? 'ابدأ بإصدار أول فاتورة ضريبية أو عرض سعر برقم هاتف العميل ورمز ZATCA QR.'
              : 'Issue your first ZATCA Tax Invoice or Quotation with customer phone & WhatsApp sharing.'}
          </p>
          <button
            onClick={openNewDocModal}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-2xl bg-teal-600 hover:bg-teal-700 text-white font-extrabold text-xs"
          >
            <Plus className="w-4 h-4" />
            <span>{lang === 'ar' ? 'إصدار أول مستند الآن' : 'Create First Document'}</span>
          </button>
        </div>
      )}

      {/* Documents List */}
      {/* Mobile-First Invoice Cards (< md) */}
      <div className="md:hidden space-y-3">
        {filtered.map((inv) => {
          const dm = DOC_TYPES[inv.type] || DOC_TYPES.tax_invoice;
          const st = INVOICE_STATUS[inv.status] || INVOICE_STATUS.paid;
          return (
            <div key={inv.id} className="enterprise-card rounded-2xl p-4 space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div dir="ltr" className="font-mono font-black text-sm text-slate-900 dark:text-white text-start">
                    {inv.number}
                  </div>
                  <div className="text-xs font-bold text-slate-700 dark:text-slate-200 mt-0.5">{inv.customerName}</div>
                  {inv.customerPhone && (
                    <div dir="ltr" className="text-[11px] font-mono text-slate-500 flex items-center gap-1 mt-0.5">
                      <Phone className="w-3 h-3 text-teal-600" />
                      {inv.customerPhone}
                    </div>
                  )}
                </div>
                <div className="flex flex-wrap justify-end gap-1.5">
                  <span className={`inline-block whitespace-nowrap px-2.5 py-1 rounded-lg text-[11px] font-extrabold ${dm.color}`}>
                    {dm[lang]}
                  </span>
                  <span className={`inline-block whitespace-nowrap px-2.5 py-1 rounded-lg text-[11px] font-extrabold ${st.badge}`}>
                    {st[lang]}
                  </span>
                </div>
              </div>

              <div className="flex items-center justify-between text-xs pt-2 border-t border-slate-100 dark:border-slate-800">
                <div className="text-slate-500">
                  {new Date(inv.date).toLocaleDateString(lang === 'ar' ? 'ar-SA' : 'en-GB')}
                  <span className="mx-1.5">•</span>
                  <span>{lang === 'ar' ? 'ضريبة:' : 'VAT:'} {formatMoney(inv.vatAmount, inv.currency, lang)}</span>
                </div>
                <div className="font-black text-sm text-teal-700 dark:text-teal-400 tabular-nums">
                  {formatMoney(inv.total, inv.currency, lang)}
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
                {inv.type === 'quotation' && (
                  <button
                    onClick={() => convertQuotationToInvoice(inv)}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-violet-100 dark:bg-violet-950 text-violet-700 dark:text-violet-300 text-xs font-extrabold"
                  >
                    <ArrowRightLeft className="w-3.5 h-3.5" />
                    <span>{lang === 'ar' ? 'تحويل لفاتورة' : 'Convert'}</span>
                  </button>
                )}
                {inv.status === 'overdue' && (
                  <button
                    onClick={() => markInvoicePaid(inv)}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300 text-xs font-extrabold"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>{lang === 'ar' ? 'تسجيل السداد' : 'Mark Paid'}</span>
                  </button>
                )}
                <button
                  onClick={() => openInPrintStudio(inv.id)}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-teal-50 dark:bg-teal-950/60 text-teal-700 dark:text-teal-300 text-xs font-extrabold"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>{lang === 'ar' ? 'طباعة / QR' : 'Print'}</span>
                </button>
                <a
                  href={buildWhatsAppInvoiceUrl(inv, company, lang)}
                  target="_blank"
                  rel="noreferrer"
                  className="p-2 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300"
                  title="WhatsApp"
                >
                  <Share2 className="w-4 h-4" />
                </a>
              </div>
            </div>
          );
        })}
      </div>

      {/* Desktop Invoices Table (>= md) */}
      <div className="hidden md:block enterprise-card rounded-3xl p-4 sm:p-5 overflow-x-auto">
        <table className="w-full min-w-[760px] text-start text-xs sm:text-sm">
          <thead>
            <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
              <th className="py-2.5 px-2 text-start whitespace-nowrap">{lang === 'ar' ? 'رقم المستند' : 'Number'}</th>
              <th className="py-2.5 px-2 text-start whitespace-nowrap">{lang === 'ar' ? 'النوع' : 'Type'}</th>
              <th className="py-2.5 px-2 text-start">{lang === 'ar' ? 'العميل' : 'Customer'}</th>
              <th className="py-2.5 px-2 text-start whitespace-nowrap">{lang === 'ar' ? 'التاريخ' : 'Date'}</th>
              <th className="py-2.5 px-2 text-end whitespace-nowrap">{lang === 'ar' ? 'الضريبة' : 'VAT'}</th>
              <th className="py-2.5 px-2 text-end whitespace-nowrap">{lang === 'ar' ? 'الإجمالي' : 'Total'}</th>
              <th className="py-2.5 px-2 text-center whitespace-nowrap">{lang === 'ar' ? 'الحالة' : 'Status'}</th>
              <th className="py-2.5 px-2 text-end whitespace-nowrap">{lang === 'ar' ? 'إجراءات' : 'Actions'}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            {filtered.map((inv) => {
              const dm = DOC_TYPES[inv.type] || DOC_TYPES.tax_invoice;
              const st = INVOICE_STATUS[inv.status] || INVOICE_STATUS.paid;
              return (
                <tr key={inv.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                  <td dir="ltr" className="py-3 px-2 font-mono font-extrabold text-start whitespace-nowrap">{inv.number}</td>
                  <td className="py-3 px-2 whitespace-nowrap">
                    <span className={`inline-block whitespace-nowrap px-2.5 py-1 rounded-lg text-[11px] font-extrabold ${dm.color}`}>{dm[lang]}</span>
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
                  <td className="py-3 px-2 text-slate-500 text-xs whitespace-nowrap">{new Date(inv.date).toLocaleDateString(lang === 'ar' ? 'ar-SA' : 'en-GB')}</td>
                  <td className="py-3 px-2 text-end tabular-nums text-slate-600 dark:text-slate-300 whitespace-nowrap">
                    {formatMoney(inv.vatAmount, inv.currency, lang)}
                  </td>
                  <td className="py-3 px-2 text-end font-black tabular-nums whitespace-nowrap">
                    {formatMoney(inv.total, inv.currency, lang)}
                  </td>
                  <td className="py-3 px-2 text-center whitespace-nowrap">
                    <span className={`inline-block whitespace-nowrap px-2.5 py-1 rounded-lg text-[11px] font-extrabold ${st.badge}`}>{st[lang]}</span>
                  </td>
                  <td className="py-3 px-2 text-end whitespace-nowrap">
                    <div className="inline-flex items-center gap-1.5">
                      {inv.type === 'quotation' && (
                        <button
                          onClick={() => convertQuotationToInvoice(inv)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-violet-100 dark:bg-violet-950 text-violet-700 dark:text-violet-300 text-[11px] font-extrabold hover:bg-violet-200 whitespace-nowrap"
                          title={lang === 'ar' ? 'تحويل لفاتورة ضريبية بضغطة زر' : 'Convert to Tax Invoice'}
                        >
                          <ArrowRightLeft className="w-3.5 h-3.5" />
                          <span>{lang === 'ar' ? 'تحويل لفاتورة' : 'Convert'}</span>
                        </button>
                      )}
                      {inv.status === 'overdue' && (
                        <button
                          onClick={() => markInvoicePaid(inv)}
                          className="p-2 rounded-xl bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300"
                          title={lang === 'ar' ? 'تسجيل السداد' : 'Mark Paid'}
                        >
                          <CheckCircle2 className="w-4 h-4" />
                        </button>
                      )}
                      <button
                        onClick={() => openInPrintStudio(inv.id)}
                        className="p-2 rounded-xl bg-teal-50 dark:bg-teal-950/60 text-teal-700 dark:text-teal-300"
                        title={lang === 'ar' ? 'معاينة وطباعة ZATCA QR' : 'Print / Preview'}
                      >
                        <Printer className="w-4 h-4" />
                      </button>
                      <a
                        href={buildWhatsAppInvoiceUrl(inv, company, lang)}
                        target="_blank"
                        rel="noreferrer"
                        className="p-2 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300"
                        title="WhatsApp"
                      >
                        <Share2 className="w-4 h-4" />
                      </a>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Create Document Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5 overflow-y-auto">
          <form
            onSubmit={handleSubmit}
            className="w-full max-w-3xl bg-white dark:bg-slate-900 rounded-3xl p-5 sm:p-6 shadow-2xl space-y-5 my-auto max-h-[92vh] overflow-y-auto animate-pop-in"
          >
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
              <h2 className="text-lg font-black">{lang === 'ar' ? 'إصدار مستند محاسبي جديد' : 'New Accounting Document'}</h2>
              <button type="button" onClick={() => setModalOpen(false)} className="p-2 rounded-xl bg-slate-100 dark:bg-slate-800">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <div>
                <label className="text-[11px] font-bold text-slate-500">{lang === 'ar' ? 'نوع المستند' : 'Doc Type'}</label>
                <select
                  value={form.type}
                  onChange={(e) => setForm({ ...form, type: e.target.value })}
                  className="w-full mt-1 px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-extrabold"
                >
                  {Object.entries(DOC_TYPES).map(([k, v]) => (
                    <option key={k} value={k}>{v[lang]}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="text-[11px] font-bold text-slate-500">{lang === 'ar' ? 'اختيار عميل مسجل' : 'Saved Customer'}</label>
                <select
                  value={form.customerId}
                  onChange={(e) => handleSelectCustomer(e.target.value)}
                  className="w-full mt-1 px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-extrabold"
                >
                  {customers.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} {c.phone ? `(${c.phone})` : ''}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="text-[11px] font-bold text-slate-500">{lang === 'ar' ? 'العملة' : 'Currency'}</label>
                <select
                  value={form.currency}
                  onChange={(e) => setForm({ ...form, currency: e.target.value })}
                  className="w-full mt-1 px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-extrabold"
                >
                  {CURRENCIES.map((c) => (
                    <option key={c.code} value={c.code}>{c.code} — {lang === 'ar' ? c.nameAr : c.nameEn}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="text-[11px] font-bold text-slate-500">{lang === 'ar' ? 'نسبة الضريبة (%)' : 'VAT Rate (%)'}</label>
                <input
                  type="number"
                  min={0}
                  max={50}
                  step="0.5"
                  value={form.vatRate}
                  onChange={(e) => setForm({ ...form, vatRate: Number(e.target.value) })}
                  className="w-full mt-1 px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-extrabold"
                />
              </div>
            </div>

            {/* Direct Customer Name, Customer Phone & VAT Row */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 p-3.5 rounded-2xl bg-teal-50/60 dark:bg-teal-950/25 border border-teal-200/70 dark:border-teal-900">
              <div>
                <label className="text-[11px] font-bold text-slate-600 dark:text-slate-300 flex items-center gap-1">
                  <User className="w-3.5 h-3.5 text-teal-600" />
                  {lang === 'ar' ? 'اسم العميل' : 'Customer Name'}
                </label>
                <input
                  type="text"
                  value={form.customerName}
                  onChange={(e) => setForm({ ...form, customerName: e.target.value })}
                  placeholder={lang === 'ar' ? 'أدخل اسم العميل أو المؤسسة...' : 'Enter customer name...'}
                  className="w-full mt-1 px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-bold"
                />
              </div>
              <div>
                <label className="text-[11px] font-bold text-slate-600 dark:text-slate-300 flex items-center gap-1">
                  <Phone className="w-3.5 h-3.5 text-teal-600" />
                  {lang === 'ar' ? 'رقم هاتف العميل (للإظهار وواتساب)' : 'Customer Phone (Print & WhatsApp)'}
                </label>
                <input
                  type="tel"
                  dir="ltr"
                  value={form.customerPhone}
                  onChange={(e) => setForm({ ...form, customerPhone: e.target.value })}
                  placeholder="+966 5X XXX XXXX"
                  className="w-full mt-1 px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-mono font-bold"
                />
              </div>
              <div>
                <label className="text-[11px] font-bold text-slate-600 dark:text-slate-300">
                  {lang === 'ar' ? 'الرقم الضريبي للعميل (اختياري)' : 'Customer VAT (Optional)'}
                </label>
                <input
                  type="text"
                  dir="ltr"
                  value={form.customerVat}
                  onChange={(e) => setForm({ ...form, customerVat: e.target.value })}
                  placeholder="310..."
                  className="w-full mt-1 px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-mono"
                />
              </div>
            </div>

            {/* Line Items */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-black">{lang === 'ar' ? 'الأصناف والخدمات' : 'Line Items'}</span>
                <button type="button" onClick={addLine} className="text-xs font-extrabold text-teal-600 hover:underline">
                  + {lang === 'ar' ? 'إضافة سطر' : 'Add Line'}
                </button>
              </div>
              {form.items.map((it, idx) => (
                <div key={idx} className="grid grid-cols-12 gap-2 items-center bg-slate-50 dark:bg-slate-800/70 p-2.5 rounded-2xl">
                  <div className="col-span-12 sm:col-span-5 space-y-1.5">
                    {products.length > 0 && (
                      <select
                        value={it.productId}
                        onChange={(e) => {
                          const p = products.find((pr) => pr.id === e.target.value);
                          if (p) updateLine(idx, { productId: p.id, nameAr: p.nameAr, nameEn: p.nameEn, price: p.price });
                          else updateLine(idx, { productId: '' });
                        }}
                        className="w-full px-2.5 py-1.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-[11px] font-bold"
                      >
                        <option value="">{lang === 'ar' ? '— أو اختر من منتجات المخزون —' : '— Or pick from catalog —'}</option>
                        {products.map((p) => (
                          <option key={p.id} value={p.id}>{lang === 'ar' ? p.nameAr : p.nameEn}</option>
                        ))}
                      </select>
                    )}
                    <input
                      type="text"
                      required
                      value={it.nameAr}
                      onChange={(e) => updateLine(idx, { nameAr: e.target.value, nameEn: e.target.value })}
                      placeholder={lang === 'ar' ? 'اسم الصنف أو الخدمة *' : 'Item or Service Name *'}
                      className="w-full px-2.5 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-bold"
                    />
                  </div>
                  <input
                    type="number"
                    min={1}
                    value={it.qty}
                    onChange={(e) => updateLine(idx, { qty: Math.max(1, Number(e.target.value)) })}
                    placeholder="Qty"
                    className="col-span-3 sm:col-span-2 px-2.5 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-bold text-center"
                  />
                  <input
                    type="number"
                    min={0}
                    step="0.01"
                    value={it.price}
                    onChange={(e) => updateLine(idx, { price: Number(e.target.value) })}
                    placeholder="Price"
                    className="col-span-4 sm:col-span-2 px-2.5 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-bold text-end"
                  />
                  <input
                    type="number"
                    min={0}
                    value={it.discount}
                    onChange={(e) => updateLine(idx, { discount: Number(e.target.value) })}
                    placeholder={lang === 'ar' ? 'خصم' : 'Disc'}
                    className="col-span-4 sm:col-span-2 px-2.5 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-bold text-end"
                  />
                  <button type="button" onClick={() => removeLine(idx)} className="col-span-1 text-rose-500 flex justify-center">
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>

            {/* Payment + Discount + Summary */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-center pt-3 border-t border-slate-100 dark:border-slate-800">
              <div className="space-y-2.5">
                <select
                  value={form.paymentMethod}
                  onChange={(e) => setForm({ ...form, paymentMethod: e.target.value })}
                  className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-bold"
                >
                  {Object.entries(PAYMENT_METHODS).map(([k, v]) => (
                    <option key={k} value={k}>{v[lang]}</option>
                  ))}
                </select>
                <input
                  type="text"
                  value={form.notes}
                  onChange={(e) => setForm({ ...form, notes: e.target.value })}
                  placeholder={lang === 'ar' ? 'ملاحظات المستند (اختياري)...' : 'Document notes (optional)...'}
                  className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs"
                />
              </div>

              <div className="p-4 rounded-2xl bg-slate-900 text-white space-y-1 text-xs">
                <div className="flex justify-between">
                  <span>{lang === 'ar' ? 'قبل الضريبة:' : 'Subtotal:'}</span>
                  <span>{formatMoney(netSub, form.currency, lang)}</span>
                </div>
                <div className="flex justify-between">
                  <span>{lang === 'ar' ? `الضريبة (${form.vatRate}%):` : `VAT (${form.vatRate}%):`}</span>
                  <span>{formatMoney(vatAmt, form.currency, lang)}</span>
                </div>
                <div className="flex justify-between pt-2 border-t border-slate-700 text-sm font-black text-amber-300">
                  <span>{lang === 'ar' ? 'الإجمالي النهائي:' : 'Grand Total:'}</span>
                  <span>{formatMoney(grandTotal, form.currency, lang)}</span>
                </div>
              </div>
            </div>

            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setModalOpen(false)} className="px-4 py-2.5 rounded-xl text-xs font-bold text-slate-500">
                {lang === 'ar' ? 'إلغاء' : 'Cancel'}
              </button>
              <button
                type="submit"
                className="px-6 py-2.5 rounded-2xl bg-teal-600 hover:bg-teal-700 text-white font-extrabold text-xs sm:text-sm shadow-md"
              >
                {lang === 'ar' ? 'حفظ وإصدار مع ZATCA QR' : 'Issue with ZATCA QR'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
