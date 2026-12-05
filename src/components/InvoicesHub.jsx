import React, { useState, useMemo, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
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
  ChevronDown,
  Search,
  RotateCcw,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { DOC_TYPES, INVOICE_STATUS, PAYMENT_METHODS } from '../i18n/translations';
import { CURRENCIES, formatMoney, buildWhatsAppInvoiceUrl } from '../utils/exportUtils';

const createEmptyItem = () => ({
  productId: '',
  nameAr: '',
  nameEn: '',
  qty: 1,
  price: 0,
  discount: 0,
});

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
    openReturnForInvoice,
    getInvoiceReturnSummary,
    navigateTo,
    showToast,
  } = useApp();

  const [filterType, setFilterType] = useState('ALL');
  const [modalOpen, setModalOpen] = useState(false);
  const [openDropdownIdx, setOpenDropdownIdx] = useState(null);
  const dropdownContainerRef = useRef(null);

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
    items: [createEmptyItem()],
  });

  // Close product combobox dropdown on outside click
  useEffect(() => {
    if (openDropdownIdx === null) return;
    const handleOutside = (e) => {
      if (dropdownContainerRef.current && !dropdownContainerRef.current.contains(e.target)) {
        setOpenDropdownIdx(null);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [openDropdownIdx]);

  // Lock background page scroll while wide modal is open
  useEffect(() => {
    if (!modalOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [modalOpen]);

  const openNewDocModal = () => {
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
      items: [createEmptyItem()],
    });
    setOpenDropdownIdx(null);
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
    setForm((prev) => ({
      ...prev,
      items: [...prev.items, createEmptyItem()],
    }));
  };

  const updateLine = (idx, patch) => {
    setForm((prev) => ({
      ...prev,
      items: prev.items.map((it, i) => (i === idx ? { ...it, ...patch } : it)),
    }));
  };

  const removeLine = (idx) => {
    setForm((prev) => {
      if (prev.items.length <= 1) {
        return { ...prev, items: [createEmptyItem()] };
      }
      return { ...prev, items: prev.items.filter((_, i) => i !== idx) };
    });
    if (openDropdownIdx === idx) setOpenDropdownIdx(null);
  };

  const getMatchingProducts = (query) => {
    const q = (query || '').trim().toLowerCase();
    if (!q) return products;
    return products.filter(
      (p) =>
        (p.nameAr || '').toLowerCase().includes(q) ||
        (p.nameEn || '').toLowerCase().includes(q) ||
        (p.sku || '').toLowerCase().includes(q)
    );
  };

  const rawSub = form.items.reduce(
    (s, i) => s + Math.max(0, Number(i.qty || 0) * Number(i.price || 0) - Number(i.discount || 0)),
    0
  );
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
        <div className="flex flex-wrap items-center gap-2 self-start">
          <button
            onClick={() => navigateTo('returns')}
            className="inline-flex items-center gap-2 px-4 py-3 rounded-2xl bg-rose-50 dark:bg-rose-950/60 hover:bg-rose-100 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800 font-extrabold text-xs sm:text-sm transition"
          >
            <RotateCcw className="w-4 h-4" />
            <span>{lang === 'ar' ? 'المرتجعات والإشعارات الدائنة' : 'Returns & Credit Notes'}</span>
          </button>
          <button
            onClick={openNewDocModal}
            className="inline-flex items-center gap-2 px-5 py-3 rounded-2xl bg-gradient-to-r from-teal-600 to-emerald-600 text-white font-extrabold text-xs sm:text-sm shadow-md"
          >
            <Plus className="w-4 h-4" />
            <span>{lang === 'ar' ? 'إصدار مستند جديد' : 'Create Document'}</span>
          </button>
        </div>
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

      {/* Mobile-First Invoice Cards (< md) */}
      <div className="md:hidden space-y-3">
        {filtered.map((inv) => {
          const dm = DOC_TYPES[inv.type] || DOC_TYPES.tax_invoice;
          const st = INVOICE_STATUS[inv.status] || INVOICE_STATUS.paid;
          const isReturnable = inv.type === 'tax_invoice' || inv.type === 'simplified_invoice';
          const retSummary = isReturnable ? getInvoiceReturnSummary(inv) : null;
          return (
            <div key={inv.id} className="enterprise-card rounded-2xl p-4 space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div dir="ltr" className="font-mono font-black text-sm text-slate-900 dark:text-white text-start">
                    {inv.number}
                  </div>
                  {inv.originalInvoiceNumber && (
                    <div className="text-[11px] font-bold text-rose-600 mt-0.5">
                      {lang === 'ar' ? `مرجع الفاتورة: #${inv.originalInvoiceNumber}` : `Ref Invoice: #${inv.originalInvoiceNumber}`}
                    </div>
                  )}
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
                <div className={`font-black text-sm tabular-nums ${inv.type === 'credit_note' ? 'text-rose-600 dark:text-rose-400' : 'text-teal-700 dark:text-teal-400'}`}>
                  {inv.type === 'credit_note' ? '-' : ''}{formatMoney(inv.total, inv.currency, lang)}
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
                {isReturnable && !retSummary?.isFullyReturned && (
                  <button
                    onClick={() => openReturnForInvoice(inv.id)}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 border border-rose-200/80 dark:border-rose-800 text-xs font-extrabold"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>{lang === 'ar' ? 'إنشاء مرتجع' : 'Return'}</span>
                  </button>
                )}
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
      {filtered.length > 0 && (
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
                const isReturnable = inv.type === 'tax_invoice' || inv.type === 'simplified_invoice';
                const retSummary = isReturnable ? getInvoiceReturnSummary(inv) : null;
                return (
                  <tr key={inv.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                    <td className="py-3 px-2 whitespace-nowrap">
                      <div dir="ltr" className="font-mono font-extrabold text-start">{inv.number}</div>
                      {inv.originalInvoiceNumber && (
                        <div className="text-[10px] font-bold text-rose-600">
                          {lang === 'ar' ? `مرجع: #${inv.originalInvoiceNumber}` : `Ref: #${inv.originalInvoiceNumber}`}
                        </div>
                      )}
                    </td>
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
                      {inv.type === 'credit_note' ? '-' : ''}{formatMoney(inv.vatAmount, inv.currency, lang)}
                    </td>
                    <td className={`py-3 px-2 text-end font-black tabular-nums whitespace-nowrap ${inv.type === 'credit_note' ? 'text-rose-600 dark:text-rose-400' : ''}`}>
                      {inv.type === 'credit_note' ? '-' : ''}{formatMoney(inv.total, inv.currency, lang)}
                    </td>
                    <td className="py-3 px-2 text-center whitespace-nowrap">
                      <span className={`inline-block whitespace-nowrap px-2.5 py-1 rounded-lg text-[11px] font-extrabold ${st.badge}`}>{st[lang]}</span>
                    </td>
                    <td className="py-3 px-2 text-end whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        {isReturnable && !retSummary?.isFullyReturned && (
                          <button
                            onClick={() => openReturnForInvoice(inv.id)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 border border-rose-200/80 dark:border-rose-800 text-[11px] font-extrabold hover:bg-rose-100 whitespace-nowrap"
                            title={lang === 'ar' ? 'إنشاء مرتجع (إشعار دائن)' : 'Create Return / Credit Note'}
                          >
                            <RotateCcw className="w-3.5 h-3.5" />
                            <span>{lang === 'ar' ? 'إنشاء مرتجع' : 'Return'}</span>
                          </button>
                        )}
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
      )}

      {/* Wide Create Document Modal (Rendered via Portal directly to document.body so it spans 92vw / max 1120px on Desktop & Fullscreen on Mobile) */}
      {modalOpen &&
        createPortal(
          <div
            dir={lang === 'ar' ? 'rtl' : 'ltr'}
            className="fixed inset-0 z-[100] bg-slate-950/75 backdrop-blur-sm flex items-center justify-center sm:p-5 overflow-hidden no-print"
            onClick={(e) => {
              if (e.target === e.currentTarget) setModalOpen(false);
            }}
          >
            <form
              onSubmit={handleSubmit}
              className="w-full h-full sm:h-auto sm:w-[92vw] sm:max-w-[1120px] sm:max-h-[92vh] bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 sm:rounded-3xl shadow-2xl border border-slate-200/80 dark:border-slate-800 flex flex-col overflow-hidden"
            >
              {/* Modal Sticky Header */}
              <div className="flex items-center justify-between px-5 sm:px-7 py-4 border-b border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-900/95 shrink-0">
                <div className="flex items-center gap-3">
                  <span className="w-10 h-10 rounded-2xl bg-gradient-to-br from-teal-600 to-emerald-600 text-white flex items-center justify-center shadow-sm">
                    <FileText className="w-5 h-5" />
                  </span>
                  <div>
                    <h2 className="text-base sm:text-xl font-black text-slate-900 dark:text-white">
                      {lang === 'ar' ? 'إصدار مستند محاسبي جديد' : 'New Accounting Document'}
                    </h2>
                    <p className="text-[11px] sm:text-xs text-slate-500">
                      {lang === 'ar'
                        ? 'أدخل بيانات العميل والأصناف ليتم إصدار الفاتورة مع رمز ZATCA QR جاهزة للطباعة والواتساب'
                        : 'Fill customer details and items to issue an official ZATCA QR document ready for print & WhatsApp'}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  aria-label="Close"
                  className="p-2.5 rounded-xl bg-slate-200/70 hover:bg-slate-300/80 dark:bg-slate-800 dark:hover:bg-slate-700 transition"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* Modal Scrollable Body */}
              <div className="flex-1 overflow-y-auto px-5 sm:px-7 py-5 space-y-6">
                {/* Document Metadata Row */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                  <div>
                    <label className="block text-xs font-extrabold text-slate-600 dark:text-slate-300 mb-1.5">
                      {lang === 'ar' ? 'نوع المستند' : 'Document Type'}
                    </label>
                    <select
                      value={form.type}
                      onChange={(e) => setForm({ ...form, type: e.target.value })}
                      className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm font-bold focus:outline-none focus:ring-2 focus:ring-teal-500"
                    >
                      {Object.entries(DOC_TYPES).map(([k, v]) => (
                        <option key={k} value={k}>
                          {v[lang]}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-extrabold text-slate-600 dark:text-slate-300 mb-1.5">
                      {lang === 'ar' ? 'اختيار عميل مسجل' : 'Saved Customer'}
                    </label>
                    <select
                      value={form.customerId}
                      onChange={(e) => handleSelectCustomer(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm font-bold focus:outline-none focus:ring-2 focus:ring-teal-500"
                    >
                      {customers.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name} {c.phone ? `(${c.phone})` : ''}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-extrabold text-slate-600 dark:text-slate-300 mb-1.5">
                      {lang === 'ar' ? 'العملة' : 'Currency'}
                    </label>
                    <select
                      value={form.currency}
                      onChange={(e) => setForm({ ...form, currency: e.target.value })}
                      className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm font-bold focus:outline-none focus:ring-2 focus:ring-teal-500"
                    >
                      {CURRENCIES.map((c) => (
                        <option key={c.code} value={c.code}>
                          {c.code} — {lang === 'ar' ? c.nameAr : c.nameEn}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-extrabold text-slate-600 dark:text-slate-300 mb-1.5">
                      {lang === 'ar' ? 'نسبة الضريبة (%)' : 'VAT Rate (%)'}
                    </label>
                    <input
                      type="number"
                      min={0}
                      max={50}
                      step="0.5"
                      value={form.vatRate}
                      onChange={(e) => setForm({ ...form, vatRate: Number(e.target.value) })}
                      className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm font-bold focus:outline-none focus:ring-2 focus:ring-teal-500"
                    />
                  </div>
                </div>

                {/* Direct Customer Name, Customer Phone & Customer VAT */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 p-4 rounded-2xl bg-teal-50/70 dark:bg-teal-950/25 border border-teal-200/80 dark:border-teal-900">
                  <div>
                    <label className="text-xs font-extrabold text-slate-700 dark:text-slate-200 flex items-center gap-1.5 mb-1.5">
                      <User className="w-4 h-4 text-teal-600" />
                      {lang === 'ar' ? 'اسم العميل' : 'Customer Name'}
                    </label>
                    <input
                      type="text"
                      value={form.customerName}
                      onChange={(e) => setForm({ ...form, customerName: e.target.value })}
                      placeholder={lang === 'ar' ? 'أدخل اسم العميل أو المؤسسة...' : 'Enter customer name...'}
                      className="w-full px-3.5 py-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-sm font-bold focus:outline-none focus:ring-2 focus:ring-teal-500"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-extrabold text-slate-700 dark:text-slate-200 flex items-center gap-1.5 mb-1.5">
                      <Phone className="w-4 h-4 text-teal-600" />
                      {lang === 'ar' ? 'رقم هاتف العميل (للإظهار وواتساب)' : 'Customer Phone (Print & WhatsApp)'}
                    </label>
                    <input
                      type="tel"
                      dir="ltr"
                      value={form.customerPhone}
                      onChange={(e) => setForm({ ...form, customerPhone: e.target.value })}
                      placeholder="+966 5X XXX XXXX"
                      className="w-full px-3.5 py-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-sm font-mono font-bold focus:outline-none focus:ring-2 focus:ring-teal-500"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-extrabold text-slate-700 dark:text-slate-200 mb-1.5">
                      {lang === 'ar' ? 'الرقم الضريبي للعميل (اختياري)' : 'Customer VAT (Optional)'}
                    </label>
                    <input
                      type="text"
                      dir="ltr"
                      value={form.customerVat}
                      onChange={(e) => setForm({ ...form, customerVat: e.target.value })}
                      placeholder="310..."
                      className="w-full px-3.5 py-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-teal-500"
                    />
                  </div>
                </div>

                {/* Line Items — Clean Single-Row Horizontal Responsive Table (ZERO Duplicate Product Name!) */}
                <div className="space-y-3" ref={dropdownContainerRef}>
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <h3 className="text-sm font-black text-slate-900 dark:text-white">
                        {lang === 'ar' ? 'الأصناف والخدمات' : 'Items & Services'}
                      </h3>
                      <p className="text-[11px] text-slate-500">
                        {lang === 'ar'
                          ? 'اكتب اسم الصنف أو اختره مباشرة من المخزون في نفس الخانة، وسيُحسب الإجمالي تلقائياً'
                          : 'Type any item/service or pick directly from inventory in the same box — totals auto-calculate'}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={addLine}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-teal-50 hover:bg-teal-100 dark:bg-teal-950/60 dark:hover:bg-teal-900 text-teal-700 dark:text-teal-300 text-xs font-extrabold border border-teal-200/80 dark:border-teal-800 transition"
                    >
                      <Plus className="w-4 h-4" />
                      <span>{lang === 'ar' ? 'إضافة صنف' : 'Add Item'}</span>
                    </button>
                  </div>

                  <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 overflow-visible">
                    {/* Desktop Column Header Row */}
                    <div className="hidden md:grid md:grid-cols-12 gap-3 px-4 py-2.5 bg-slate-100 dark:bg-slate-800/90 border-b border-slate-200 dark:border-slate-700 text-xs font-extrabold text-slate-600 dark:text-slate-300 rounded-t-2xl">
                      <div className="col-span-5">
                        {lang === 'ar' ? 'اسم الصنف / البحث أو الاختيار من المخزون' : 'Item / Search or Pick from Inventory'}
                      </div>
                      <div className="col-span-2 text-center">{lang === 'ar' ? 'الكمية' : 'Qty'}</div>
                      <div className="col-span-2 text-center">{lang === 'ar' ? 'سعر الوحدة' : 'Unit Price'}</div>
                      <div className="col-span-2 text-end">{lang === 'ar' ? 'الإجمالي' : 'Line Total'}</div>
                      <div className="col-span-1 text-center">{lang === 'ar' ? 'حذف' : 'Del'}</div>
                    </div>

                    {/* Rows */}
                    <div className="divide-y divide-slate-200/80 dark:divide-slate-700/80">
                      {form.items.map((it, idx) => {
                        const lineTotal = Math.max(0, Number(it.qty || 0) * Number(it.price || 0) - Number(it.discount || 0));
                        const matchedProducts = getMatchingProducts(it.nameAr);
                        const isDropOpen = openDropdownIdx === idx && products.length > 0;

                        return (
                          <div
                            key={idx}
                            className="grid grid-cols-12 gap-2.5 sm:gap-3 p-3 sm:px-4 sm:py-3 items-center"
                          >
                            {/* Single Unified Item Input + Inline Searchable Inventory Picker */}
                            <div className="col-span-12 md:col-span-5 relative">
                              <label className="md:hidden block text-[11px] font-bold text-slate-500 mb-1">
                                {lang === 'ar' ? 'اسم الصنف / البحث من المخزون' : 'Item / Search Inventory'}
                              </label>
                              <div className="relative flex items-center">
                                <input
                                  type="text"
                                  required
                                  value={it.nameAr}
                                  onFocus={() => {
                                    if (products.length > 0) setOpenDropdownIdx(idx);
                                  }}
                                  onChange={(e) => {
                                    updateLine(idx, {
                                      productId: '',
                                      nameAr: e.target.value,
                                      nameEn: e.target.value,
                                    });
                                    if (products.length > 0) setOpenDropdownIdx(idx);
                                  }}
                                  placeholder={
                                    products.length > 0
                                      ? lang === 'ar'
                                        ? 'اكتب اسم الصنف أو اختر من المخزون...'
                                        : 'Type item name or pick from catalog...'
                                      : lang === 'ar'
                                      ? 'اكتب اسم الصنف أو الخدمة *'
                                      : 'Enter item or service name *'
                                  }
                                  className={`w-full ${
                                    products.length > 0 ? 'pe-10' : 'pe-3.5'
                                  } ps-3.5 py-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-sm font-bold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-500`}
                                />
                                {products.length > 0 && (
                                  <button
                                    type="button"
                                    onClick={() => setOpenDropdownIdx(isDropOpen ? null : idx)}
                                    title={lang === 'ar' ? 'عرض أصناف المخزون' : 'Browse inventory'}
                                    className="absolute end-1.5 p-1.5 rounded-lg text-slate-400 hover:text-teal-600 hover:bg-teal-50 dark:hover:bg-teal-950/50 transition"
                                  >
                                    <ChevronDown className={`w-4 h-4 transition-transform ${isDropOpen ? 'rotate-180 text-teal-600' : ''}`} />
                                  </button>
                                )}
                              </div>

                              {/* Floating Searchable Inventory Suggestions */}
                              {isDropOpen && (
                                <div className="absolute z-40 top-full inset-x-0 mt-1.5 max-h-56 overflow-y-auto rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-xl divide-y divide-slate-100 dark:divide-slate-800">
                                  {matchedProducts.length === 0 ? (
                                    <div className="px-3.5 py-3 text-xs text-slate-400 flex items-center gap-2">
                                      <Search className="w-3.5 h-3.5" />
                                      <span>
                                        {lang === 'ar'
                                          ? 'لا يوجد صنف مطابق — سيُضاف كبند مخصص'
                                          : 'No catalog match — will be saved as custom item'}
                                      </span>
                                    </div>
                                  ) : (
                                    matchedProducts.map((p) => (
                                      <button
                                        key={p.id}
                                        type="button"
                                        onMouseDown={(e) => e.preventDefault()}
                                        onClick={() => {
                                          updateLine(idx, {
                                            productId: p.id,
                                            nameAr: p.nameAr,
                                            nameEn: p.nameEn || p.nameAr,
                                            price: Number(p.price || 0),
                                          });
                                          setOpenDropdownIdx(null);
                                        }}
                                        className="w-full px-3.5 py-2.5 text-start hover:bg-teal-50 dark:hover:bg-teal-950/50 flex items-center justify-between gap-2 transition"
                                      >
                                        <div className="min-w-0">
                                          <div className="text-xs font-extrabold text-slate-900 dark:text-white truncate">
                                            {lang === 'ar' ? p.nameAr : p.nameEn || p.nameAr}
                                          </div>
                                          {p.sku && (
                                            <div className="text-[10px] font-mono text-slate-400">SKU: {p.sku}</div>
                                          )}
                                        </div>
                                        <span className="text-xs font-black font-mono text-teal-700 dark:text-teal-400 shrink-0">
                                          {formatMoney(p.price, form.currency, lang)}
                                        </span>
                                      </button>
                                    ))
                                  )}
                                </div>
                              )}
                            </div>

                            {/* Quantity */}
                            <div className="col-span-4 md:col-span-2">
                              <label className="md:hidden block text-[11px] font-bold text-slate-500 mb-1">
                                {lang === 'ar' ? 'الكمية' : 'Qty'}
                              </label>
                              <input
                                type="number"
                                min={1}
                                step="1"
                                value={it.qty}
                                onChange={(e) => updateLine(idx, { qty: Math.max(1, Number(e.target.value) || 1) })}
                                className="w-full px-3 py-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-sm font-extrabold text-center tabular-nums focus:outline-none focus:ring-2 focus:ring-teal-500"
                              />
                            </div>

                            {/* Unit Price */}
                            <div className="col-span-4 md:col-span-2">
                              <label className="md:hidden block text-[11px] font-bold text-slate-500 mb-1">
                                {lang === 'ar' ? 'سعر الوحدة' : 'Unit Price'}
                              </label>
                              <input
                                type="number"
                                min={0}
                                step="0.01"
                                value={it.price}
                                onChange={(e) => updateLine(idx, { price: Number(e.target.value) || 0 })}
                                className="w-full px-3 py-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-sm font-extrabold text-center font-mono tabular-nums focus:outline-none focus:ring-2 focus:ring-teal-500"
                              />
                            </div>

                            {/* Auto-Calculated Line Total */}
                            <div className="col-span-3 md:col-span-2 text-end">
                              <label className="md:hidden block text-[11px] font-bold text-slate-500 mb-1">
                                {lang === 'ar' ? 'الإجمالي' : 'Total'}
                              </label>
                              <div className="px-3 py-2.5 rounded-xl bg-teal-50/70 dark:bg-teal-950/40 border border-teal-200/70 dark:border-teal-900 text-sm font-black text-teal-800 dark:text-teal-300 font-mono tabular-nums truncate">
                                {formatMoney(lineTotal, form.currency, lang)}
                              </div>
                            </div>

                            {/* Delete Line Button */}
                            <div className="col-span-1 flex justify-center pt-5 md:pt-0">
                              <button
                                type="button"
                                onClick={() => removeLine(idx)}
                                title={lang === 'ar' ? 'حذف الصنف' : 'Remove item'}
                                className="p-2.5 rounded-xl text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/50 transition"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>

                {/* Payment, Overall Discount, Notes + Grand Summary */}
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start pt-4 border-t border-slate-200 dark:border-slate-800">
                  <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    <div>
                      <label className="block text-xs font-extrabold text-slate-600 dark:text-slate-300 mb-1.5">
                        {lang === 'ar' ? 'طريقة الدفع' : 'Payment Method'}
                      </label>
                      <select
                        value={form.paymentMethod}
                        onChange={(e) => setForm({ ...form, paymentMethod: e.target.value })}
                        className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm font-bold"
                      >
                        {Object.entries(PAYMENT_METHODS).map(([k, v]) => (
                          <option key={k} value={k}>
                            {v[lang]}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs font-extrabold text-slate-600 dark:text-slate-300 mb-1.5">
                        {lang === 'ar' ? 'خصم إضافي على الفاتورة (اختياري)' : 'Invoice Discount (Optional)'}
                      </label>
                      <input
                        type="number"
                        min={0}
                        step="0.01"
                        value={form.discountTotal}
                        onChange={(e) => setForm({ ...form, discountTotal: Number(e.target.value) || 0 })}
                        className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm font-mono font-bold"
                      />
                    </div>

                    <div className="sm:col-span-2">
                      <label className="block text-xs font-extrabold text-slate-600 dark:text-slate-300 mb-1.5">
                        {lang === 'ar' ? 'ملاحظات المستند (اختياري)' : 'Document Notes (Optional)'}
                      </label>
                      <input
                        type="text"
                        value={form.notes}
                        onChange={(e) => setForm({ ...form, notes: e.target.value })}
                        placeholder={lang === 'ar' ? 'ملاحظات إضافية تظهر على الفاتورة...' : 'Optional notes displayed on invoice...'}
                        className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm"
                      />
                    </div>
                  </div>

                  <div className="lg:col-span-5 p-5 rounded-2xl bg-slate-900 text-white space-y-2 text-sm shadow-lg">
                    <div className="flex justify-between text-slate-300">
                      <span>{lang === 'ar' ? 'المجموع قبل الضريبة:' : 'Subtotal:'}</span>
                      <span className="font-mono font-bold tabular-nums">{formatMoney(netSub, form.currency, lang)}</span>
                    </div>
                    {Number(form.discountTotal || 0) > 0 && (
                      <div className="flex justify-between text-rose-300 text-xs">
                        <span>{lang === 'ar' ? 'الخصم الإضافي:' : 'Discount:'}</span>
                        <span className="font-mono font-bold tabular-nums">-{formatMoney(form.discountTotal, form.currency, lang)}</span>
                      </div>
                    )}
                    <div className="flex justify-between text-slate-300">
                      <span>{lang === 'ar' ? `الضريبة (${form.vatRate}%):` : `VAT (${form.vatRate}%):`}</span>
                      <span className="font-mono font-bold tabular-nums">{formatMoney(vatAmt, form.currency, lang)}</span>
                    </div>
                    <div className="flex justify-between pt-3 border-t border-slate-700 text-base font-black text-amber-300">
                      <span>{lang === 'ar' ? 'الإجمالي النهائي:' : 'Grand Total:'}</span>
                      <span className="font-mono tabular-nums">{formatMoney(grandTotal, form.currency, lang)}</span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Modal Sticky Footer */}
              <div className="flex items-center justify-end gap-3 px-5 sm:px-7 py-4 border-t border-slate-200 dark:border-slate-800 bg-slate-50/90 dark:bg-slate-900/95 shrink-0">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-5 py-2.5 rounded-xl text-xs sm:text-sm font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800 transition"
                >
                  {lang === 'ar' ? 'إلغاء' : 'Cancel'}
                </button>
                <button
                  type="submit"
                  className="px-7 py-2.5 rounded-2xl bg-gradient-to-r from-teal-600 to-emerald-600 hover:brightness-105 text-white font-black text-xs sm:text-sm shadow-md transition"
                >
                  {lang === 'ar' ? 'حفظ وإصدار مع ZATCA QR' : 'Issue with ZATCA QR'}
                </button>
              </div>
            </form>
          </div>,
          document.body
        )}
    </div>
  );
}
