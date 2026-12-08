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
  Hash,
  MapPin,
  Banknote,
  CreditCard,
  Building,
  Clock,
  Calendar,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { DOC_TYPES, INVOICE_STATUS, PAYMENT_METHODS } from '../i18n/translations';
import { CURRENCIES, formatMoney } from '../utils/exportUtils';
import { INVOICE_DRAFT_LS_KEY } from '../db/database';
import DecimalInput from './DecimalInput';
import { calculateInvoiceTotals, getProductInvoiceUnitPrice } from '../utils/invoiceMath';
import { parseDecimal } from '../utils/numberInput';
import { sendInvoicePdfViaWhatsApp } from '../utils/invoicePdfExport';

const createEmptyItem = () => ({
  productId: '',
  nameAr: '',
  nameEn: '',
  qty: '1',
  price: '',
  priceIncludesTax: false,
  priceInclusive: 0,
  discount: '0',
});

const PAYMENT_OPTIONS = [
  { id: 'cash', icon: Banknote, ar: 'نقدي (Cash)', en: 'Cash' },
  { id: 'credit', icon: Clock, ar: 'آجل (Credit)', en: 'Credit (Receivable)' },
  { id: 'card', icon: CreditCard, ar: 'شبكة / مدى (Card)', en: 'Card / Mada' },
  { id: 'transfer', icon: Building, ar: 'تحويل بنكي (Transfer)', en: 'Bank Transfer' },
];

export default function InvoicesHub() {
  const {
    lang,
    invoices,
    customers,
    products,
    company,
    printerSettings,
    getNextDocumentNumber,
    getNextPartyCode,
    createInvoice,
    deleteInvoice,
    saveParty,
    convertQuotationToInvoice,
    markInvoicePaid,
    openInPrintStudio,
    openReturnForInvoice,
    getInvoiceReturnSummary,
    navigateTo,
    showToast,
  } = useApp();

  const isAr = lang === 'ar';
  const [filterType, setFilterType] = useState('ALL');
  const [modalOpen, setModalOpen] = useState(false);
  const [customNumTouched, setCustomNumTouched] = useState(false);
  const [openDropdownIdx, setOpenDropdownIdx] = useState(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [restoredDraftBanner, setRestoredDraftBanner] = useState(false);
  const [sendingWaId, setSendingWaId] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleteReason, setDeleteReason] = useState('');
  const [deleting, setDeleting] = useState(false);
  const dropdownContainerRef = useRef(null);

  const [form, setForm] = useState({
    number: '',
    type: 'tax_invoice',
    date: new Date().toISOString().slice(0, 10),
    customerId: 'c-walkin',
    customerCode: 'CUST-0000',
    customerName: '',
    customerPhone: '',
    customerVat: '',
    customerAddress: '',
    customerPostalCode: '',
    currency: company.defaultCurrency || 'SAR',
    vatRate: String(company.defaultVatRate ?? 15),
    paymentMethod: 'cash',
    paidAmount: '',
    discountTotal: '',
    notes: '',
    items: [createEmptyItem()],
  });

  // Auto-Draft save while modal is open so no cashier work is ever lost
  useEffect(() => {
    if (!modalOpen) return;
    try {
      const hasContent =
        form.customerName?.trim() ||
        form.items?.some((it) => (it.nameAr || '').trim() || parseDecimal(it.price, 0) > 0);
      if (hasContent) {
        localStorage.setItem(INVOICE_DRAFT_LS_KEY, JSON.stringify({ ...form, savedAt: new Date().toISOString() }));
      }
    } catch {}
  }, [modalOpen, form]);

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
    setCustomNumTouched(false);
    setRestoredDraftBanner(false);
    try {
      const savedDraftRaw = localStorage.getItem(INVOICE_DRAFT_LS_KEY);
      if (savedDraftRaw) {
        const draft = JSON.parse(savedDraftRaw);
        if (draft && Array.isArray(draft.items) && draft.items.length > 0) {
          setForm({
            ...draft,
            number: getNextDocumentNumber(draft.type || 'tax_invoice'),
          });
          setRestoredDraftBanner(true);
          setOpenDropdownIdx(null);
          setModalOpen(true);
          return;
        }
      }
    } catch {}

    setForm({
      number: getNextDocumentNumber('tax_invoice'),
      type: 'tax_invoice',
      date: new Date().toISOString().slice(0, 10),
      customerId: 'c-walkin',
      customerCode: 'CUST-0000',
      customerName: '',
      customerPhone: '',
      customerVat: '',
      customerAddress: '',
      customerPostalCode: '',
      currency: company.defaultCurrency || 'SAR',
      vatRate: String(company.defaultVatRate ?? 15),
      paymentMethod: 'cash',
      paidAmount: '',
      discountTotal: '',
      notes: '',
      items: [createEmptyItem()],
    });
    setOpenDropdownIdx(null);
    setModalOpen(true);
  };

  const discardAutoDraft = () => {
    try {
      localStorage.removeItem(INVOICE_DRAFT_LS_KEY);
    } catch {}
    setRestoredDraftBanner(false);
    setForm({
      number: getNextDocumentNumber('tax_invoice'),
      type: 'tax_invoice',
      date: new Date().toISOString().slice(0, 10),
      customerId: 'c-walkin',
      customerCode: 'CUST-0000',
      customerName: '',
      customerPhone: '',
      customerVat: '',
      customerAddress: '',
      customerPostalCode: '',
      currency: company.defaultCurrency || 'SAR',
      vatRate: String(company.defaultVatRate ?? 15),
      paymentMethod: 'cash',
      paidAmount: '',
      discountTotal: '',
      notes: '',
      items: [createEmptyItem()],
    });
  };

  const handleSendWhatsAppPdf = async (inv) => {
    if (sendingWaId) return;
    setSendingWaId(inv.id);
    try {
      const res = await sendInvoicePdfViaWhatsApp({
        invoice: inv,
        company,
        printerSettings,
        lang,
      });
      if (res.ok && res.mode === 'whatsapp_pdf') {
        showToast(
          isAr
            ? `تم تحميل الفاتورة (${res.filename}) وفتح واتساب العميل (${res.phone || 'اختر العميل'}) — أرفق الملف مباشرة!`
            : `PDF (${res.filename}) downloaded & WhatsApp opened (${res.phone || 'select contact'})!`
        );
      }
    } finally {
      setSendingWaId(null);
    }
  };

  const handleConfirmDeleteInvoice = async () => {
    if (!deleteTarget || deleting) return;
    setDeleting(true);
    try {
      await deleteInvoice(deleteTarget.id, deleteReason.trim());
      setDeleteTarget(null);
      setDeleteReason('');
    } finally {
      setDeleting(false);
    }
  };

  const handleDocTypeChange = (nextType) => {
    setForm((prev) => ({
      ...prev,
      type: nextType,
      number: customNumTouched ? prev.number : getNextDocumentNumber(nextType),
    }));
  };

  const handleSelectCustomer = (custId) => {
    const match = customers.find((c) => c.id === custId);
    if (match && match.id !== 'c-walkin') {
      setForm((prev) => ({
        ...prev,
        customerId: match.id,
        customerCode: match.code || getNextPartyCode('customer'),
        customerName: match.name || '',
        customerPhone: match.phone || '',
        customerVat: match.vatNumber || '',
        customerAddress: match.address || '',
        customerPostalCode: match.postalCode || '',
      }));
    } else {
      setForm((prev) => ({
        ...prev,
        customerId: 'c-walkin',
        customerCode: 'CUST-0000',
        customerName: '',
        customerPhone: '',
        customerVat: '',
        customerAddress: '',
        customerPostalCode: '',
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
        (p.sku || '').toLowerCase().includes(q) ||
        (p.barcode || '').toLowerCase().includes(q)
    );
  };

  // Centralized Accounting Totals (zero rounding drift!)
  const calc = useMemo(
    () =>
      calculateInvoiceTotals({
        items: form.items,
        discountTotal: parseDecimal(form.discountTotal, 0),
        vatRate: parseDecimal(form.vatRate, 0),
        paymentMethod: form.paymentMethod,
        paidAmount: parseDecimal(form.paidAmount, 0),
        type: form.type,
      }),
    [form.items, form.discountTotal, form.vatRate, form.paymentMethod, form.paidAmount, form.type]
  );
  const netSub = calc.subtotal;
  const vatAmt = calc.vatAmount;
  const grandTotal = calc.total;
  const creditPaidNum = calc.paidAmount;
  const creditRemaining = calc.remaining;

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (isSubmitting) return;
    const validItems = form.items.filter((it) => (it.nameAr || it.nameEn || '').trim() && parseDecimal(it.qty, 0) > 0);
    if (!validItems.length) {
      showToast(isAr ? 'أضف بنداً واحداً على الأقل مع الاسم والسعر' : 'Add at least one item', 'error');
      return;
    }
    setIsSubmitting(true);
    try {

    const selectedCust = customers.find((c) => c.id === form.customerId);
    const finalName = form.customerName.trim() || selectedCust?.name || (isAr ? 'عميل نقدي' : 'Walk-in');
    const finalPhone = form.customerPhone.trim() || selectedCust?.phone || '';
    const finalVat = form.customerVat.trim() || selectedCust?.vatNumber || '';
    const finalAddress = form.customerAddress.trim() || selectedCust?.address || '';
    const finalPostal = form.customerPostalCode.trim() || selectedCust?.postalCode || '';

    // Auto-save / resolve customer in CRM so Credit (آجل) sales ALWAYS add debt to the exact customer record
    let finalCustId = selectedCust?.id || 'c-walkin';
    let finalCode = form.customerCode.trim() || selectedCust?.code || 'CUST-0000';

    if (form.customerName.trim() && finalCustId === 'c-walkin') {
      const exists =
        (finalPhone && customers.find((c) => c.id !== 'c-walkin' && c.phone === finalPhone)) ||
        customers.find((c) => c.id !== 'c-walkin' && c.name.trim().toLowerCase() === finalName.toLowerCase());
      if (exists) {
        finalCustId = exists.id;
        finalCode = exists.code || finalCode;
      } else {
        const autoCode = finalCode && finalCode !== 'CUST-0000' ? finalCode : getNextPartyCode('customer');
        const createdCust = await saveParty('customer', {
          code: autoCode,
          name: finalName,
          phone: finalPhone,
          email: '',
          vatNumber: finalVat,
          address: finalAddress,
          postalCode: finalPostal,
          balance: 0,
        });
        if (createdCust) {
          finalCustId = createdCust.id;
          finalCode = createdCust.code;
        }
      }
    }

    // Build ISO date preserving current time if today
    const dateIso = form.date
      ? form.date === new Date().toISOString().slice(0, 10)
        ? new Date().toISOString()
        : new Date(`${form.date}T12:00:00`).toISOString()
      : new Date().toISOString();

    const created = await createInvoice({
      ...form,
      vatRate: parseDecimal(form.vatRate, 0),
      discountTotal: parseDecimal(form.discountTotal, 0),
      number: form.number.trim() || getNextDocumentNumber(form.type),
      date: dateIso,
      paidAmount: form.paymentMethod === 'credit' ? creditPaidNum : grandTotal,
      items: validItems.map((it) => ({
        ...it,
        qty: parseDecimal(it.qty, 1),
        price: parseDecimal(it.price, 0),
        discount: parseDecimal(it.discount, 0),
        nameEn: it.nameEn || it.nameAr,
      })),
      customerId: finalCustId,
      customerCode: finalCode,
      customerName: finalName,
      customerPhone: finalPhone,
      customerVat: finalVat,
      customerAddress: finalAddress,
      customerPostalCode: finalPostal,
    });
    if (!created) return;
    try {
      localStorage.removeItem(INVOICE_DRAFT_LS_KEY);
    } catch {}
    setRestoredDraftBanner(false);
    setModalOpen(false);
    showToast(`${isAr ? 'تم إصدار المستند:' : 'Document issued:'} ${created.number}`);
    openInPrintStudio(created.id);
    } finally {
      setIsSubmitting(false);
    }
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
            {isAr ? 'الفواتير والمستندات المحاسبية (ZATCA)' : 'Accounting Invoices & Documents'}
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1">
            {isAr
              ? 'فواتير ضريبية ومبسطة برقم تسلسلي وكود وعنوان العميل وطرق الدفع الآجلة والفورية ورمز ZATCA TLV QR.'
              : 'Sequential ZATCA Tax Invoices, Simplified Receipts, Credit Sales, Full Customer Details & Convertible Quotations.'}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 self-start">
          <button
            onClick={() => navigateTo('returns')}
            className="inline-flex items-center gap-2 px-4 py-3 rounded-2xl bg-rose-50 dark:bg-rose-950/60 hover:bg-rose-100 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800 font-extrabold text-xs sm:text-sm transition"
          >
            <RotateCcw className="w-4 h-4" />
            <span>{isAr ? 'المرتجعات والإشعارات الدائنة' : 'Returns & Credit Notes'}</span>
          </button>
          <button
            onClick={openNewDocModal}
            className="inline-flex items-center gap-2 px-5 py-3 rounded-2xl bg-gradient-to-r from-teal-600 to-emerald-600 text-white font-extrabold text-xs sm:text-sm shadow-md"
          >
            <Plus className="w-4 h-4" />
            <span>{isAr ? 'إصدار مستند جديد' : 'Create Document'}</span>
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
          {isAr ? `الكل (${invoices.length})` : `All (${invoices.length})`}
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
            {isAr ? 'لا توجد فواتير أو مستندات حالياً' : 'No Invoices or Documents Yet'}
          </h3>
          <p className="text-xs text-slate-500">
            {isAr
              ? 'ابدأ بإصدار أول فاتورة ضريبية برقم تسلسلي وكود وعنوان العميل ورمز ZATCA QR.'
              : 'Issue your first ZATCA Tax Invoice with sequential numbering, full customer profile & WhatsApp sharing.'}
          </p>
          <button
            onClick={openNewDocModal}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-2xl bg-teal-600 hover:bg-teal-700 text-white font-extrabold text-xs"
          >
            <Plus className="w-4 h-4" />
            <span>{isAr ? 'إصدار أول مستند الآن' : 'Create First Document'}</span>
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
          const canCollect = inv.status === 'overdue' || inv.status === 'credit' || inv.status === 'partial';
          return (
            <div key={inv.id} className="enterprise-card rounded-2xl p-4 space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div dir="ltr" className="font-mono font-black text-sm text-slate-900 dark:text-white text-start">
                    {inv.number}
                  </div>
                  {inv.originalInvoiceNumber && (
                    <div className="text-[11px] font-bold text-rose-600 mt-0.5">
                      {isAr ? `مرجع الفاتورة: #${inv.originalInvoiceNumber}` : `Ref Invoice: #${inv.originalInvoiceNumber}`}
                    </div>
                  )}
                  <div className="text-xs font-bold text-slate-700 dark:text-slate-200 mt-0.5 flex flex-wrap items-center gap-1.5">
                    <span>{inv.customerName}</span>
                    {inv.customerCode && inv.customerCode !== 'CUST-0000' && (
                      <span dir="ltr" className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-teal-700 dark:text-teal-400">
                        {inv.customerCode}
                      </span>
                    )}
                  </div>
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
                  {new Date(inv.date).toLocaleDateString(isAr ? 'ar-SA' : 'en-GB')}
                  <span className="mx-1.5">•</span>
                  <span>{PAYMENT_METHODS[inv.paymentMethod]?.[lang] || inv.paymentMethod}</span>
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
                    <span>{isAr ? 'إنشاء مرتجع' : 'Return'}</span>
                  </button>
                )}
                {inv.type === 'quotation' && (
                  <button
                    onClick={() => convertQuotationToInvoice(inv)}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-violet-100 dark:bg-violet-950 text-violet-700 dark:text-violet-300 text-xs font-extrabold"
                  >
                    <ArrowRightLeft className="w-3.5 h-3.5" />
                    <span>{isAr ? 'تحويل لفاتورة' : 'Convert'}</span>
                  </button>
                )}
                {canCollect && (
                  <button
                    onClick={() => markInvoicePaid(inv)}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300 text-xs font-extrabold"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>{isAr ? 'تسجيل السداد' : 'Mark Paid'}</span>
                  </button>
                )}
                <button
                  onClick={() => openInPrintStudio(inv.id)}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-teal-50 dark:bg-teal-950/60 text-teal-700 dark:text-teal-300 text-xs font-extrabold"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>{isAr ? 'طباعة / QR' : 'Print'}</span>
                </button>
                <button
                  type="button"
                  disabled={sendingWaId === inv.id}
                  onClick={() => handleSendWhatsAppPdf(inv)}
                  className="p-2 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 disabled:opacity-50"
                  title={isAr ? 'إرسال الفاتورة PDF عبر واتساب' : 'Send PDF via WhatsApp'}
                >
                  <Share2 className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setDeleteTarget(inv);
                    setDeleteReason('');
                  }}
                  className="p-2 rounded-xl bg-rose-50 dark:bg-rose-950/60 text-rose-600 dark:text-rose-400"
                  title={isAr ? 'حذف الفاتورة بأمان' : 'Delete Invoice'}
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {/* Desktop Invoices Table (>= md) */}
      {filtered.length > 0 && (
        <div className="hidden md:block enterprise-card rounded-3xl p-4 sm:p-5 overflow-x-auto">
          <table className="w-full min-w-[820px] text-start text-xs sm:text-sm">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                <th className="py-2.5 px-2 text-start whitespace-nowrap">{isAr ? 'رقم المستند' : 'Number'}</th>
                <th className="py-2.5 px-2 text-start whitespace-nowrap">{isAr ? 'النوع / الدفع' : 'Type / Pay'}</th>
                <th className="py-2.5 px-2 text-start">{isAr ? 'العميل / الكود' : 'Customer / Code'}</th>
                <th className="py-2.5 px-2 text-start whitespace-nowrap">{isAr ? 'التاريخ' : 'Date'}</th>
                <th className="py-2.5 px-2 text-end whitespace-nowrap">{isAr ? 'الضريبة' : 'VAT'}</th>
                <th className="py-2.5 px-2 text-end whitespace-nowrap">{isAr ? 'الإجمالي' : 'Total'}</th>
                <th className="py-2.5 px-2 text-center whitespace-nowrap">{isAr ? 'الحالة' : 'Status'}</th>
                <th className="py-2.5 px-2 text-end whitespace-nowrap">{isAr ? 'إجراءات' : 'Actions'}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {filtered.map((inv) => {
                const dm = DOC_TYPES[inv.type] || DOC_TYPES.tax_invoice;
                const st = INVOICE_STATUS[inv.status] || INVOICE_STATUS.paid;
                const isReturnable = inv.type === 'tax_invoice' || inv.type === 'simplified_invoice';
                const retSummary = isReturnable ? getInvoiceReturnSummary(inv) : null;
                const canCollect = inv.status === 'overdue' || inv.status === 'credit' || inv.status === 'partial';
                return (
                  <tr key={inv.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                    <td className="py-3 px-2 whitespace-nowrap">
                      <div dir="ltr" className="font-mono font-extrabold text-start">{inv.number}</div>
                      {inv.originalInvoiceNumber && (
                        <div className="text-[10px] font-bold text-rose-600">
                          {isAr ? `مرجع: #${inv.originalInvoiceNumber}` : `Ref: #${inv.originalInvoiceNumber}`}
                        </div>
                      )}
                    </td>
                    <td className="py-3 px-2 whitespace-nowrap space-y-1">
                      <span className={`inline-block whitespace-nowrap px-2.5 py-0.5 rounded-lg text-[11px] font-extrabold ${dm.color}`}>{dm[lang]}</span>
                      <div className="text-[10px] font-bold text-slate-400">
                        {PAYMENT_METHODS[inv.paymentMethod]?.[lang] || inv.paymentMethod}
                      </div>
                    </td>
                    <td className="py-3 px-2">
                      <div className="font-bold flex items-center gap-1.5">
                        <span>{inv.customerName}</span>
                        {inv.customerCode && inv.customerCode !== 'CUST-0000' && (
                          <span dir="ltr" className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-teal-700 dark:text-teal-400">
                            {inv.customerCode}
                          </span>
                        )}
                      </div>
                      {inv.customerPhone && (
                        <div dir="ltr" className="text-[11px] font-mono text-slate-500 flex items-center gap-1">
                          <Phone className="w-3 h-3 text-teal-600" />
                          {inv.customerPhone}
                        </div>
                      )}
                    </td>
                    <td className="py-3 px-2 text-slate-500 text-xs whitespace-nowrap">{new Date(inv.date).toLocaleDateString(isAr ? 'ar-SA' : 'en-GB')}</td>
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
                            title={isAr ? 'إنشاء مرتجع (إشعار دائن)' : 'Create Return / Credit Note'}
                          >
                            <RotateCcw className="w-3.5 h-3.5" />
                            <span>{isAr ? 'إنشاء مرتجع' : 'Return'}</span>
                          </button>
                        )}
                        {inv.type === 'quotation' && (
                          <button
                            onClick={() => convertQuotationToInvoice(inv)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-violet-100 dark:bg-violet-950 text-violet-700 dark:text-violet-300 text-[11px] font-extrabold hover:bg-violet-200 whitespace-nowrap"
                            title={isAr ? 'تحويل لفاتورة ضريبية بضغطة زر' : 'Convert to Tax Invoice'}
                          >
                            <ArrowRightLeft className="w-3.5 h-3.5" />
                            <span>{isAr ? 'تحويل لفاتورة' : 'Convert'}</span>
                          </button>
                        )}
                        {canCollect && (
                          <button
                            onClick={() => markInvoicePaid(inv)}
                            className="p-2 rounded-xl bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300"
                            title={isAr ? 'تسجيل السداد الكامل' : 'Mark Paid'}
                          >
                            <CheckCircle2 className="w-4 h-4" />
                          </button>
                        )}
                        <button
                          onClick={() => openInPrintStudio(inv.id)}
                          className="p-2 rounded-xl bg-teal-50 dark:bg-teal-950/60 text-teal-700 dark:text-teal-300"
                          title={isAr ? 'معاينة وطباعة ZATCA QR' : 'Print / Preview'}
                        >
                          <Printer className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          disabled={sendingWaId === inv.id}
                          onClick={() => handleSendWhatsAppPdf(inv)}
                          className="p-2 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 disabled:opacity-50"
                          title={isAr ? 'إرسال الفاتورة PDF عبر واتساب' : 'Send PDF via WhatsApp'}
                        >
                          <Share2 className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setDeleteTarget(inv);
                            setDeleteReason('');
                          }}
                          className="p-2 rounded-xl bg-rose-50 hover:bg-rose-100 dark:bg-rose-950/60 text-rose-600 dark:text-rose-400"
                          title={isAr ? 'حذف الفاتورة بأمان' : 'Delete Invoice'}
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* Wide Create Document Modal (92vw / max 1140px Desktop & Fullscreen Mobile via Portal) */}
      {modalOpen &&
        createPortal(
          <div
            dir={isAr ? 'rtl' : 'ltr'}
            className="fixed inset-0 z-[100] bg-slate-950/75 backdrop-blur-sm flex items-center justify-center sm:p-4 overflow-hidden no-print"
            onClick={(e) => {
              if (e.target === e.currentTarget) setModalOpen(false);
            }}
          >
            <form
              onSubmit={handleSubmit}
              className="w-full h-full sm:h-auto sm:w-[92vw] sm:max-w-[1140px] sm:max-h-[94vh] bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 sm:rounded-3xl shadow-2xl border border-slate-200/80 dark:border-slate-800 flex flex-col overflow-hidden"
            >
              {/* Modal Sticky Header */}
              <div className="flex items-center justify-between px-5 sm:px-7 py-4 border-b border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-900/95 shrink-0">
                <div className="flex items-center gap-3">
                  <span className="w-10 h-10 rounded-2xl bg-gradient-to-br from-teal-600 to-emerald-600 text-white flex items-center justify-center shadow-sm">
                    <FileText className="w-5 h-5" />
                  </span>
                  <div>
                    <h2 className="text-base sm:text-xl font-black text-slate-900 dark:text-white">
                      {isAr ? 'إصدار مستند محاسبي جديد' : 'New Accounting Document'}
                    </h2>
                    <p className="text-[11px] sm:text-xs text-slate-500">
                      {isAr
                        ? 'ترقيم تسلسلي تلقائي، بيانات عميل كاملة، وطرق دفع متكاملة مع رمز ZATCA QR جاهز للطباعة والواتساب'
                        : 'Sequential numbering, complete customer details, integrated payment methods & ZATCA QR ready for PDF/WhatsApp'}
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
              <div className="flex-1 overflow-y-auto px-5 sm:px-7 py-5 space-y-5">
                {restoredDraftBanner && (
                  <div className="p-3 rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 flex flex-wrap items-center justify-between gap-2 text-xs font-bold text-amber-900 dark:text-amber-200">
                    <span>
                      {isAr
                        ? '💾 تم استعادة المسودة المحفوظة تلقائياً من آخر جلسة حتى لا يضيع عملك.'
                        : '💾 Auto-saved draft restored from your previous session.'}
                    </span>
                    <button
                      type="button"
                      onClick={discardAutoDraft}
                      className="px-3 py-1 rounded-xl bg-amber-200/70 dark:bg-amber-900 text-amber-950 dark:text-amber-100 text-[11px] font-black"
                    >
                      {isAr ? 'بدء فاتورة فارغة' : 'Start Fresh'}
                    </button>
                  </div>
                )}
                {/* Row 1: Invoice No (Sequential Editable), Doc Type, Date, Currency, VAT% */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3.5">
                  <div>
                    <label className="text-xs font-extrabold text-slate-600 dark:text-slate-300 flex items-center gap-1 mb-1.5">
                      <Hash className="w-3.5 h-3.5 text-teal-600" />
                      {isAr ? 'رقم الفاتورة التسلسلي' : 'Invoice No.'}
                    </label>
                    <input
                      type="text"
                      dir="ltr"
                      required
                      value={form.number}
                      onChange={(e) => {
                        setCustomNumTouched(true);
                        setForm({ ...form, number: e.target.value });
                      }}
                      placeholder="INV-2026-1001"
                      className="w-full px-3.5 py-2.5 rounded-xl bg-teal-50/70 dark:bg-teal-950/30 border border-teal-300 dark:border-teal-800 text-sm font-mono font-black text-teal-900 dark:text-teal-200 focus:outline-none focus:ring-2 focus:ring-teal-500"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-extrabold text-slate-600 dark:text-slate-300 mb-1.5">
                      {isAr ? 'نوع المستند' : 'Document Type'}
                    </label>
                    <select
                      value={form.type}
                      onChange={(e) => handleDocTypeChange(e.target.value)}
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
                    <label className="text-xs font-extrabold text-slate-600 dark:text-slate-300 flex items-center gap-1 mb-1.5">
                      <Calendar className="w-3.5 h-3.5 text-teal-600" />
                      {isAr ? 'تاريخ الفاتورة' : 'Invoice Date'}
                    </label>
                    <input
                      type="date"
                      dir="ltr"
                      value={form.date}
                      onChange={(e) => setForm({ ...form, date: e.target.value })}
                      className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm font-mono font-bold focus:outline-none focus:ring-2 focus:ring-teal-500"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-extrabold text-slate-600 dark:text-slate-300 mb-1.5">
                      {isAr ? 'العملة' : 'Currency'}
                    </label>
                    <select
                      value={form.currency}
                      onChange={(e) => setForm({ ...form, currency: e.target.value })}
                      className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm font-bold focus:outline-none focus:ring-2 focus:ring-teal-500"
                    >
                      {CURRENCIES.map((c) => (
                        <option key={c.code} value={c.code}>
                          {c.code} — {isAr ? c.nameAr : c.nameEn}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-extrabold text-slate-600 dark:text-slate-300 mb-1.5">
                      {isAr ? 'نسبة الضريبة (%)' : 'VAT Rate (%)'}
                    </label>
                    <DecimalInput
                      min={0}
                      max={50}
                      decimals={2}
                      placeholder="15"
                      value={form.vatRate}
                      onChange={(val) => setForm({ ...form, vatRate: val })}
                      className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm font-mono font-bold focus:outline-none focus:ring-2 focus:ring-teal-500"
                    />
                  </div>
                </div>

                {/* Row 2: Complete Customer Profile Card (Saved Picker + Name, Code, Phone, VAT, Detailed Address, Postal Code) */}
                <div className="p-4 rounded-2xl bg-teal-50/70 dark:bg-teal-950/25 border border-teal-200/80 dark:border-teal-900 space-y-3.5">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2 border-b border-teal-200/60 dark:border-teal-900/80">
                    <span className="text-xs font-black text-teal-900 dark:text-teal-200 flex items-center gap-1.5">
                      <User className="w-4 h-4 text-teal-600" />
                      {isAr ? 'بيانات العميل الكاملة (تظهر تلقائياً في الفاتورة المطبوعة وملف PDF)' : 'Complete Customer Details (Printed on Invoice & PDF)'}
                    </span>
                    <select
                      value={form.customerId}
                      onChange={(e) => handleSelectCustomer(e.target.value)}
                      className="sm:w-72 px-3 py-1.5 rounded-xl bg-white dark:bg-slate-900 border border-teal-300/80 dark:border-teal-800 text-xs font-extrabold"
                    >
                      {customers.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.code ? `[${c.code}] ` : ''}{c.name} {c.phone ? `(${c.phone})` : ''}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                    <div>
                      <label className="text-[11px] font-extrabold text-slate-700 dark:text-slate-200 flex items-center gap-1 mb-1">
                        <User className="w-3.5 h-3.5 text-teal-600" />
                        {isAr ? 'اسم العميل / المنشأة' : 'Customer Name'}
                      </label>
                      <input
                        type="text"
                        value={form.customerName}
                        onChange={(e) => {
                          const val = e.target.value;
                          setForm((prev) => ({
                            ...prev,
                            customerName: val,
                            customerCode:
                              val.trim() && prev.customerId === 'c-walkin' && prev.customerCode === 'CUST-0000'
                                ? getNextPartyCode('customer')
                                : prev.customerCode,
                          }));
                        }}
                        placeholder={isAr ? 'أدخل اسم العميل أو المؤسسة...' : 'Enter customer name...'}
                        className="w-full px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs sm:text-sm font-bold focus:outline-none focus:ring-2 focus:ring-teal-500"
                      />
                    </div>

                    <div>
                      <label className="text-[11px] font-extrabold text-slate-700 dark:text-slate-200 flex items-center gap-1 mb-1">
                        <Hash className="w-3.5 h-3.5 text-teal-600" />
                        {isAr ? 'كود العميل (Customer Code)' : 'Customer Code'}
                      </label>
                      <input
                        type="text"
                        dir="ltr"
                        value={form.customerCode}
                        onChange={(e) => setForm({ ...form, customerCode: e.target.value })}
                        placeholder="CUST-0001"
                        className="w-full px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs sm:text-sm font-mono font-bold text-teal-800 dark:text-teal-300"
                      />
                    </div>

                    <div>
                      <label className="text-[11px] font-extrabold text-slate-700 dark:text-slate-200 flex items-center gap-1 mb-1">
                        <Phone className="w-3.5 h-3.5 text-teal-600" />
                        {isAr ? 'رقم هاتف العميل' : 'Customer Phone'}
                      </label>
                      <input
                        type="tel"
                        dir="ltr"
                        value={form.customerPhone}
                        onChange={(e) => setForm({ ...form, customerPhone: e.target.value })}
                        placeholder="+966 5X XXX XXXX"
                        className="w-full px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs sm:text-sm font-mono font-bold"
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] font-extrabold text-slate-700 dark:text-slate-200 mb-1">
                        {isAr ? 'الرقم الضريبي للعميل (اختياري)' : 'Customer VAT (Optional)'}
                      </label>
                      <input
                        type="text"
                        dir="ltr"
                        value={form.customerVat}
                        onChange={(e) => setForm({ ...form, customerVat: e.target.value })}
                        placeholder="310..."
                        className="w-full px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs sm:text-sm font-mono"
                      />
                    </div>

                    <div className="sm:col-span-2 lg:col-span-3">
                      <label className="text-[11px] font-extrabold text-slate-700 dark:text-slate-200 flex items-center gap-1 mb-1">
                        <MapPin className="w-3.5 h-3.5 text-teal-600" />
                        {isAr ? 'عنوان العميل بالتفصيل (المدينة، الحي، الشارع، رقم المبنى)' : 'Detailed Customer Address'}
                      </label>
                      <input
                        type="text"
                        value={form.customerAddress}
                        onChange={(e) => setForm({ ...form, customerAddress: e.target.value })}
                        placeholder={isAr ? 'مثال: الرياض، حي العليا، طريق الملك فهد، مبنى 15' : 'City, District, Street, Building'}
                        className="w-full px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs sm:text-sm font-bold"
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] font-extrabold text-slate-700 dark:text-slate-200 mb-1">
                        {isAr ? 'الرمز البريدي (Postal Code)' : 'Postal Code'}
                      </label>
                      <input
                        type="text"
                        dir="ltr"
                        value={form.customerPostalCode}
                        onChange={(e) => setForm({ ...form, customerPostalCode: e.target.value })}
                        placeholder="12214"
                        className="w-full px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs sm:text-sm font-mono font-bold"
                      />
                    </div>
                  </div>
                </div>

                {/* Row 3: Line Items — Clean Single-Row Horizontal Responsive Table */}
                <div className="space-y-3" ref={dropdownContainerRef}>
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <h3 className="text-sm font-black text-slate-900 dark:text-white">
                        {isAr ? 'الأصناف والخدمات' : 'Items & Services'}
                      </h3>
                      <p className="text-[11px] text-slate-500">
                        {isAr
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
                      <span>{isAr ? 'إضافة صنف' : 'Add Item'}</span>
                    </button>
                  </div>

                  <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 overflow-visible">
                    <div className="hidden md:grid md:grid-cols-12 gap-3 px-4 py-2.5 bg-slate-100 dark:bg-slate-800/90 border-b border-slate-200 dark:border-slate-700 text-xs font-extrabold text-slate-600 dark:text-slate-300 rounded-t-2xl">
                      <div className="col-span-5">
                        {isAr ? 'اسم الصنف / البحث أو الاختيار من المخزون' : 'Item / Search or Pick from Inventory'}
                      </div>
                      <div className="col-span-2 text-center">{isAr ? 'الكمية' : 'Qty'}</div>
                      <div className="col-span-2 text-center">{isAr ? 'سعر الوحدة' : 'Unit Price'}</div>
                      <div className="col-span-2 text-end">{isAr ? 'الإجمالي' : 'Line Total'}</div>
                      <div className="col-span-1 text-center">{isAr ? 'حذف' : 'Del'}</div>
                    </div>

                    <div className="divide-y divide-slate-200/80 dark:divide-slate-700/80">
                      {form.items.map((it, idx) => {
                        const lineTotal = Math.max(0, parseDecimal(it.qty, 0) * parseDecimal(it.price, 0) - parseDecimal(it.discount, 0));
                        const matchedProducts = getMatchingProducts(it.nameAr);
                        const isDropOpen = openDropdownIdx === idx && products.length > 0;

                        return (
                          <div
                            key={idx}
                            className="grid grid-cols-12 gap-2.5 sm:gap-3 p-3 sm:px-4 sm:py-3 items-center"
                          >
                            <div className="col-span-12 md:col-span-5 relative">
                              <label className="md:hidden block text-[11px] font-bold text-slate-500 mb-1">
                                {isAr ? 'اسم الصنف / البحث من المخزون' : 'Item / Search Inventory'}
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
                                      ? isAr
                                        ? 'اكتب اسم الصنف أو اختر من المخزون...'
                                        : 'Type item name or pick from catalog...'
                                      : isAr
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
                                    title={isAr ? 'عرض أصناف المخزون' : 'Browse inventory'}
                                    className="absolute end-1.5 p-1.5 rounded-lg text-slate-400 hover:text-teal-600 hover:bg-teal-50 dark:hover:bg-teal-950/50 transition"
                                  >
                                    <ChevronDown className={`w-4 h-4 transition-transform ${isDropOpen ? 'rotate-180 text-teal-600' : ''}`} />
                                  </button>
                                )}
                              </div>

                              {isDropOpen && (
                                <div className="absolute z-40 top-full inset-x-0 mt-1.5 max-h-56 overflow-y-auto rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-xl divide-y divide-slate-100 dark:divide-slate-800">
                                  {matchedProducts.length === 0 ? (
                                    <div className="px-3.5 py-3 text-xs text-slate-400 flex items-center gap-2">
                                      <Search className="w-3.5 h-3.5" />
                                      <span>
                                        {isAr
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
                                          const currentVat = parseDecimal(form.vatRate, 15);
                                          const netUnitPrice = getProductInvoiceUnitPrice(p, currentVat);
                                          updateLine(idx, {
                                            productId: p.id,
                                            nameAr: p.nameAr,
                                            nameEn: p.nameEn || p.nameAr,
                                            price: String(Number(netUnitPrice.toFixed(4))),
                                            priceIncludesTax: Boolean(p.priceIncludesTax),
                                            priceInclusive: p.priceInclusive || 0,
                                          });
                                          setOpenDropdownIdx(null);
                                        }}
                                        className="w-full px-3.5 py-2.5 text-start hover:bg-teal-50 dark:hover:bg-teal-950/50 flex items-center justify-between gap-2 transition"
                                      >
                                        <div className="min-w-0">
                                          <div className="text-xs font-extrabold text-slate-900 dark:text-white truncate">
                                            {isAr ? p.nameAr : p.nameEn || p.nameAr}
                                          </div>
                                          {p.sku && (
                                            <div className="text-[10px] font-mono text-slate-400">
                                              SKU: {p.sku} {p.unit ? `• ${p.unit}` : ''} {p.priceIncludesTax ? (isAr ? '• شامل الضريبة' : '• Incl. VAT') : ''}
                                            </div>
                                          )}
                                        </div>
                                        <span className="text-xs font-black font-mono text-teal-700 dark:text-teal-400 shrink-0">
                                          {formatMoney(p.priceIncludesTax ? (p.priceInclusive ?? p.price) : p.price, form.currency, lang)}
                                        </span>
                                      </button>
                                    ))
                                  )}
                                </div>
                              )}
                            </div>

                            <div className="col-span-4 md:col-span-2">
                              <label className="md:hidden block text-[11px] font-bold text-slate-500 mb-1">
                                {isAr ? 'الكمية' : 'Qty'}
                              </label>
                              <DecimalInput
                                min={0.001}
                                decimals={3}
                                placeholder="1"
                                value={it.qty}
                                onChange={(val) => updateLine(idx, { qty: val })}
                                className="w-full px-3 py-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-sm font-extrabold text-center font-mono tabular-nums focus:outline-none focus:ring-2 focus:ring-teal-500"
                              />
                            </div>

                            <div className="col-span-4 md:col-span-2">
                              <label className="md:hidden block text-[11px] font-bold text-slate-500 mb-1">
                                {isAr ? 'سعر الوحدة (قبل الضريبة)' : 'Unit Price'}
                              </label>
                              <DecimalInput
                                min={0}
                                decimals={4}
                                placeholder="0.00"
                                value={it.price}
                                onChange={(val) =>
                                  updateLine(idx, {
                                    price: val,
                                    priceIncludesTax: false,
                                    priceInclusive: 0,
                                  })
                                }
                                className="w-full px-3 py-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-sm font-extrabold text-center font-mono tabular-nums focus:outline-none focus:ring-2 focus:ring-teal-500"
                              />
                            </div>

                            <div className="col-span-3 md:col-span-2 text-end">
                              <label className="md:hidden block text-[11px] font-bold text-slate-500 mb-1">
                                {isAr ? 'الإجمالي' : 'Total'}
                              </label>
                              <div className="px-3 py-2.5 rounded-xl bg-teal-50/70 dark:bg-teal-950/40 border border-teal-200/70 dark:border-teal-900 text-sm font-black text-teal-800 dark:text-teal-300 font-mono tabular-nums truncate">
                                {formatMoney(lineTotal, form.currency, lang)}
                              </div>
                            </div>

                            <div className="col-span-1 flex justify-center pt-5 md:pt-0">
                              <button
                                type="button"
                                onClick={() => removeLine(idx)}
                                title={isAr ? 'حذف الصنف' : 'Remove item'}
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

                {/* Row 4: Integrated Payment Methods (Cash/Card/Transfer/Credit) + Optional Partial Payment + Notes + Summary */}
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start pt-4 border-t border-slate-200 dark:border-slate-800">
                  <div className="lg:col-span-7 space-y-3.5">
                    <div>
                      <label className="block text-xs font-extrabold text-slate-600 dark:text-slate-300 mb-2">
                        {isAr ? 'طريقة الدفع المتكاملة (Payment Method)' : 'Payment Method'}
                      </label>
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                        {PAYMENT_OPTIONS.map(({ id, icon: Icon, ar, en }) => (
                          <button
                            key={id}
                            type="button"
                            onClick={() => setForm({ ...form, paymentMethod: id, paidAmount: id === 'credit' ? form.paidAmount : '' })}
                            className={`flex flex-col items-center justify-center gap-1 p-2.5 rounded-xl border-2 text-[11px] font-extrabold transition ${
                              form.paymentMethod === id
                                ? id === 'credit'
                                  ? 'border-amber-500 bg-amber-50 dark:bg-amber-950/50 text-amber-800 dark:text-amber-200 shadow-xs'
                                  : 'border-teal-600 bg-teal-50 dark:bg-teal-950/50 text-teal-800 dark:text-teal-200 shadow-xs'
                                : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:border-slate-300'
                            }`}
                          >
                            <Icon className="w-4 h-4" />
                            <span className="text-center leading-tight">{isAr ? ar : en}</span>
                          </button>
                        ))}
                      </div>
                    </div>

                    {form.paymentMethod === 'credit' && (
                      <div className="p-3.5 rounded-2xl bg-amber-50/80 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 grid grid-cols-1 sm:grid-cols-2 gap-3 items-center">
                        <div>
                          <label className="block text-[11px] font-black text-amber-900 dark:text-amber-300 mb-1">
                            {isAr ? 'دفعة مقدمة / مدفوع جزئياً (اتركه 0 للآجل الكامل)' : 'Partial Upfront Paid (0 for full credit)'}
                          </label>
                          <DecimalInput
                            min={0}
                            max={grandTotal}
                            decimals={2}
                            value={form.paidAmount}
                            onChange={(val) => setForm({ ...form, paidAmount: val })}
                            placeholder="0.00"
                            className="w-full px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-amber-300 dark:border-amber-700 text-sm font-mono font-bold"
                          />
                        </div>
                        <div className="text-xs space-y-0.5">
                          <div className="font-extrabold text-amber-900 dark:text-amber-200">
                            {isAr ? 'سيُضاف تلقائياً لمديونية العميل في CRM:' : 'Added to customer CRM balance:'}
                          </div>
                          <div className="font-mono font-black text-base text-rose-700 dark:text-rose-400">
                            {formatMoney(creditRemaining, form.currency, lang)}
                          </div>
                        </div>
                      </div>
                    )}

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div>
                        <label className="block text-xs font-extrabold text-slate-600 dark:text-slate-300 mb-1">
                          {isAr ? 'خصم إضافي (اختياري)' : 'Discount'}
                        </label>
                        <DecimalInput
                          min={0}
                          decimals={2}
                          placeholder="0.00"
                          value={form.discountTotal}
                          onChange={(val) => setForm({ ...form, discountTotal: val })}
                          className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm font-mono font-bold"
                        />
                      </div>
                      <div className="sm:col-span-2">
                        <label className="block text-xs font-extrabold text-slate-600 dark:text-slate-300 mb-1">
                          {isAr ? 'ملاحظات المستند (اختياري)' : 'Document Notes (Optional)'}
                        </label>
                        <input
                          type="text"
                          value={form.notes}
                          onChange={(e) => setForm({ ...form, notes: e.target.value })}
                          placeholder={isAr ? 'ملاحظات إضافية تظهر على الفاتورة...' : 'Optional notes displayed on invoice...'}
                          className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm"
                        />
                      </div>
                    </div>
                  </div>

                  <div className="lg:col-span-5 p-5 rounded-2xl bg-slate-900 text-white space-y-2 text-sm shadow-lg">
                    <div className="flex justify-between text-slate-300">
                      <span>{isAr ? 'المجموع قبل الضريبة:' : 'Subtotal:'}</span>
                      <span className="font-mono font-bold tabular-nums">{formatMoney(netSub, form.currency, lang)}</span>
                    </div>
                    {Number(form.discountTotal || 0) > 0 && (
                      <div className="flex justify-between text-rose-300 text-xs">
                        <span>{isAr ? 'الخصم الإضافي:' : 'Discount:'}</span>
                        <span className="font-mono font-bold tabular-nums">-{formatMoney(form.discountTotal, form.currency, lang)}</span>
                      </div>
                    )}
                    <div className="flex justify-between text-slate-300">
                      <span>{isAr ? `الضريبة (${form.vatRate}%):` : `VAT (${form.vatRate}%):`}</span>
                      <span className="font-mono font-bold tabular-nums">{formatMoney(vatAmt, form.currency, lang)}</span>
                    </div>
                    <div className="flex justify-between pt-3 border-t border-slate-700 text-base font-black text-amber-300">
                      <span>{isAr ? 'الإجمالي النهائي:' : 'Grand Total:'}</span>
                      <span className="font-mono tabular-nums">{formatMoney(grandTotal, form.currency, lang)}</span>
                    </div>
                    {form.paymentMethod === 'credit' && (
                      <div className="flex justify-between pt-1.5 border-t border-slate-800 text-xs text-rose-300 font-bold">
                        <span>{isAr ? 'المتبقي (ذمم آجلة):' : 'Remaining Credit Due:'}</span>
                        <span className="font-mono">{formatMoney(creditRemaining, form.currency, lang)}</span>
                      </div>
                    )}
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
                  {isAr ? 'إلغاء' : 'Cancel'}
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="px-7 py-2.5 rounded-2xl bg-gradient-to-r from-teal-600 to-emerald-600 hover:brightness-105 disabled:opacity-60 text-white font-black text-xs sm:text-sm shadow-md transition"
                >
                  {isSubmitting
                    ? isAr
                      ? 'جاري الحفظ والإصدار...'
                      : 'Saving...'
                    : isAr
                    ? 'حفظ وإصدار مع ZATCA QR'
                    : 'Issue with ZATCA QR'}
                </button>
              </div>
            </form>
          </div>,
          document.body
        )}

      {/* Safe Invoice Delete Confirmation Modal */}
      {deleteTarget &&
        createPortal(
          <div
            dir={isAr ? 'rtl' : 'ltr'}
            className="fixed inset-0 z-[110] bg-slate-950/75 backdrop-blur-sm flex items-center justify-center p-4 no-print"
          >
            <div className="w-full max-w-md bg-white dark:bg-slate-900 rounded-3xl border border-rose-200 dark:border-rose-900 shadow-2xl p-6 space-y-4">
              <div className="flex items-center gap-3">
                <div className="w-11 h-11 rounded-2xl bg-rose-100 dark:bg-rose-950 text-rose-600 flex items-center justify-center shrink-0">
                  <Trash2 className="w-6 h-6" />
                </div>
                <div>
                  <h3 className="font-black text-base text-slate-900 dark:text-white">
                    {isAr ? `تأكيد حذف الفاتورة #${deleteTarget.number}` : `Confirm Delete #${deleteTarget.number}`}
                  </h3>
                  <p className="text-xs text-slate-500">
                    {deleteTarget.customerName} — {formatMoney(deleteTarget.total, deleteTarget.currency, lang)}
                  </p>
                </div>
              </div>

              <div className="p-3.5 rounded-2xl bg-rose-50/80 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900 text-xs text-rose-800 dark:text-rose-200 space-y-1 font-bold leading-relaxed">
                <p>{isAr ? '• سيتم أخذ نسخة احتياطية أمان تلقائياً قبل الحذف.' : '• An automatic safety backup will be saved before deletion.'}</p>
                <p>{isAr ? '• سيتم عكس حركة المخزون وإرجاع الكميات للفرع تلقائياً.' : '• Branch inventory quantities will be accurately reversed.'}</p>
                <p>{isAr ? '• سيتم تحديث رصيد/مديونية العميل وتوثيق العملية في سجل الرقابة (Audit Log).' : '• Customer balance will be updated and logged in Audit Trail.'}</p>
              </div>

              <div>
                <label className="block text-xs font-extrabold text-slate-600 dark:text-slate-300 mb-1">
                  {isAr ? 'سبب الحذف (اختياري — يُسجّل في سجل العمليات)' : 'Reason for deletion (optional)'}
                </label>
                <input
                  type="text"
                  value={deleteReason}
                  onChange={(e) => setDeleteReason(e.target.value)}
                  placeholder={isAr ? 'مثال: إدخال بالخطأ / فاتورة مكررة' : 'e.g. Entered by mistake / duplicate'}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-bold"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setDeleteTarget(null)}
                  className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-bold"
                >
                  {isAr ? 'إلغاء' : 'Cancel'}
                </button>
                <button
                  type="button"
                  disabled={deleting}
                  onClick={handleConfirmDeleteInvoice}
                  className="px-5 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 disabled:opacity-60 text-white text-xs font-black"
                >
                  {deleting ? (isAr ? 'جاري الحذف...' : 'Deleting...') : isAr ? 'تأكيد الحذف الآن' : 'Confirm Delete'}
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
}
