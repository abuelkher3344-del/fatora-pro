import React, { useState, useRef } from 'react';
import {
  Sparkles,
  Mic,
  MicOff,
  FileText,
  Camera,
  TrendingUp,
  Send,
  CheckCircle2,
  Copy,
  MessageCircle,
  Loader2,
  Settings,
  AlertTriangle,
  Receipt,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import {
  parseInvoiceFromNaturalText,
  scanReceiptExpense,
  runCfoAnalysis,
} from '../services/geminiService';
import { formatMoney } from '../utils/exportUtils';
import { DOC_TYPES, PAYMENT_METHODS } from '../i18n/translations';

export default function AiCfoHub() {
  const {
    lang,
    company,
    products,
    customers,
    metrics,
    apiKey,
    aiModel,
    effectiveDemoMode,
    createInvoice,
    openInPrintStudio,
    saveExpense,
    navigateTo,
    showToast,
  } = useApp();

  const isAr = lang === 'ar';
  const currency = company.defaultCurrency || 'SAR';

  const [subTab, setSubTab] = useState('invoice'); // invoice | receipt | cfo

  // 1. AI Smart Invoice Creator state
  const [promptText, setPromptText] = useState('');
  const [isListening, setIsListening] = useState(false);
  const [isParsingInvoice, setIsParsingInvoice] = useState(false);
  const [draftInvoice, setDraftInvoice] = useState(null);
  const [draftMeta, setDraftMeta] = useState(null);
  const recognitionRef = useRef(null);

  // 2. AI Receipt Scanner state
  const [receiptPreview, setReceiptPreview] = useState('');
  const [receiptFile, setReceiptFile] = useState(null);
  const [isScanningReceipt, setIsScanningReceipt] = useState(false);
  const [scannedExpense, setScannedExpense] = useState(null);

  // 3. AI CFO Advisor state
  const [isAnalyzingCfo, setIsAnalyzingCfo] = useState(false);
  const [cfoReport, setCfoReport] = useState(null);

  // Voice Dictation (Web Speech API)
  const toggleVoiceDictation = () => {
    const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRec) {
      showToast(
        isAr
          ? 'المتصفح لا يدعم الإملاء الصوتي المباشر — يمكنك الكتابة النصية بحرية.'
          : 'Web Speech API not supported in this browser — type your instruction below.',
        'info'
      );
      return;
    }
    if (isListening && recognitionRef.current) {
      recognitionRef.current.stop();
      setIsListening(false);
      return;
    }
    const rec = new SpeechRec();
    rec.lang = isAr ? 'ar-SA' : 'en-US';
    rec.interimResults = false;
    rec.onresult = (event) => {
      const transcript = event.results?.[0]?.[0]?.transcript || '';
      if (transcript) {
        setPromptText((prev) => (prev ? `${prev} ${transcript}` : transcript));
      }
    };
    rec.onerror = () => setIsListening(false);
    rec.onend = () => setIsListening(false);
    recognitionRef.current = rec;
    setIsListening(true);
    rec.start();
  };

  const handleGenerateInvoiceDraft = async (customText) => {
    const text = (customText ?? promptText).trim();
    if (!text) return;
    setIsParsingInvoice(true);
    try {
      const res = await parseInvoiceFromNaturalText({
        apiKey,
        model: aiModel,
        demoMode: effectiveDemoMode,
        text,
        products,
        customers,
        vatRate: company.defaultVatRate ?? 15,
        currency,
      });
      setDraftInvoice(res.data);
      setDraftMeta({ usedDemo: res.usedDemo, fallbackReason: res.fallbackReason });
    } finally {
      setIsParsingInvoice(false);
    }
  };

  const handleConfirmAiInvoice = async () => {
    if (!draftInvoice) return;
    const created = await createInvoice(draftInvoice);
    showToast(isAr ? `تم إصدار الفاتورة ${created.number} بنجاح!` : `Invoice ${created.number} issued!`);
    setDraftInvoice(null);
    setPromptText('');
    openInPrintStudio(created.id);
  };

  const handleReceiptFileChange = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result || '');
      const base64 = dataUrl.includes(',') ? dataUrl.split(',')[1] : '';
      setReceiptPreview(file.type.startsWith('image/') ? dataUrl : '');
      setReceiptFile({ name: file.name, mimeType: file.type || 'image/jpeg', base64 });
    };
    reader.readAsDataURL(file);
  };

  const handleScanReceipt = async (useSample = false) => {
    setIsScanningReceipt(true);
    try {
      const payload = useSample
        ? { name: 'فاتورة_مشتريات_مورد_تجريبية.jpg', mimeType: 'image/jpeg', base64: '' }
        : receiptFile;
      const res = await scanReceiptExpense({
        apiKey,
        model: aiModel,
        demoMode: effectiveDemoMode || useSample,
        filePayload: payload,
        vatRate: company.defaultVatRate ?? 15,
      });
      setScannedExpense(res.data);
    } finally {
      setIsScanningReceipt(false);
    }
  };

  const handleSaveScannedExpense = async () => {
    if (!scannedExpense) return;
    await saveExpense({
      ...scannedExpense,
      date: scannedExpense.date ? new Date(scannedExpense.date).toISOString() : new Date().toISOString(),
    });
    setScannedExpense(null);
    setReceiptFile(null);
    setReceiptPreview('');
  };

  const handleRunCfo = async () => {
    setIsAnalyzingCfo(true);
    try {
      const res = await runCfoAnalysis({
        apiKey,
        model: aiModel,
        demoMode: effectiveDemoMode,
        metrics,
        overdueInvoices: metrics.overdueInvoices,
        lowStockProducts: metrics.lowStockProducts,
        currency,
        lang,
      });
      setCfoReport({ ...res.data, usedDemo: res.usedDemo });
    } finally {
      setIsAnalyzingCfo(false);
    }
  };

  const draftTotals = draftInvoice
    ? (() => {
        const sub = (draftInvoice.items || []).reduce(
          (s, it) => s + Number(it.qty || 0) * Number(it.price || 0) - Number(it.discount || 0),
          0
        );
        const net = Math.max(0, sub - Number(draftInvoice.discountTotal || 0));
        const vat = Number(((net * Number(draftInvoice.vatRate ?? 15)) / 100).toFixed(2));
        return { net, vat, total: Number((net + vat).toFixed(2)) };
      })()
    : null;

  return (
    <div className="space-y-6">
      {/* AI Suite Header */}
      <div className="bg-gradient-to-l from-indigo-700 via-teal-700 to-emerald-700 rounded-2xl p-5 text-white shadow-md flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <Sparkles className="w-6 h-6 text-amber-300" />
            <h2 className="text-xl font-black">
              {isAr ? 'جناح الذكاء الاصطناعي والمستشار المالي (Gemini AI Suite)' : 'Gemini AI Billing & CFO Advisory Suite'}
            </h2>
          </div>
          <p className="text-xs text-teal-50/90 mt-1">
            {effectiveDemoMode
              ? isAr
                ? `وضع المحاكاة الذكي مفعّل تلقائياً — يمكنك تجربة جميع الأدوات فوراً أو إضافة مفتاح Gemini AI (${aiModel}) من الإعدادات.`
                : `Smart Demo Mode active — try all tools instantly or connect your live Gemini API key (${aiModel}) in Settings.`
              : isAr
              ? `متصل مباشرة بـ Gemini AI عبر النموذج المحدث (${aiModel}).`
              : `Connected live to Gemini AI using modern model (${aiModel}).`}
          </p>
        </div>

        <button
          onClick={() => navigateTo('settings')}
          className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white/15 hover:bg-white/25 backdrop-blur text-xs font-bold transition"
        >
          <Settings className="w-4 h-4" />
          {effectiveDemoMode ? (isAr ? 'تفعيل مفتاح Gemini API' : 'Add Gemini API Key') : (isAr ? 'إعدادات النموذج' : 'AI Settings')}
        </button>
      </div>

      {/* 3 Tool Sub-tabs */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        {[
          {
            id: 'invoice',
            icon: FileText,
            titleAr: '1. منشئ الفواتير بالنص والصوت',
            titleEn: '1. Text & Voice Invoice Creator',
            descAr: 'أملِ تفاصيل البيع بالعامية أو الفصحى لتتحول لفاتورة ضريبية',
            descEn: 'Dictate or type sales instructions into a ZATCA invoice',
          },
          {
            id: 'receipt',
            icon: Camera,
            titleAr: '2. ماسح إيصالات المصروفات OCR',
            titleEn: '2. AI Receipt & VAT OCR Scanner',
            descAr: 'صوّر فاتورة المورد لاستخراج المبلغ وضريبة المدخلات تلقائياً',
            descEn: 'Scan vendor receipts to extract subtotal & recoverable VAT',
          },
          {
            id: 'cfo',
            icon: TrendingUp,
            titleAr: '3. المستشار المالي والضريبي CFO',
            titleEn: '3. AI CFO & Collection Advisor',
            descAr: 'تحليل الأرباح، توقعات الشهر القادم، ورسائل تحصيل واتساب',
            descEn: 'KPI health score, profit forecast & WhatsApp reminders',
          },
        ].map((tab) => {
          const Icon = tab.icon;
          const active = subTab === tab.id;
          return (
            <button
              key={tab.id}
              onClick={() => setSubTab(tab.id)}
              className={`text-start p-4 rounded-2xl border transition ${
                active
                  ? 'border-teal-500 bg-teal-50/70 dark:bg-teal-950/40 shadow-sm'
                  : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-teal-300'
              }`}
            >
              <div className="flex items-center gap-2 font-extrabold text-sm text-slate-900 dark:text-white">
                <Icon className={`w-4 h-4 ${active ? 'text-teal-600' : 'text-slate-400'}`} />
                {isAr ? tab.titleAr : tab.titleEn}
              </div>
              <p className="text-[11px] text-slate-500 mt-1">{isAr ? tab.descAr : tab.descEn}</p>
            </button>
          );
        })}
      </div>

      {/* TAB 1: AI Smart Invoice Creator */}
      {subTab === 'invoice' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-6 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 shadow-sm space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-extrabold text-sm text-slate-900 dark:text-white">
                {isAr ? 'اكتب أو أملِ طلب الفاتورة بحرية' : 'Type or Dictate Invoice Request'}
              </h3>
              <button
                type="button"
                onClick={toggleVoiceDictation}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold transition ${
                  isListening
                    ? 'bg-rose-600 text-white animate-pulse'
                    : 'bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-200'
                }`}
              >
                {isListening ? <MicOff className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5 text-teal-600" />}
                {isListening ? (isAr ? 'إيقاف التسجيل' : 'Stop Mic') : isAr ? 'إملاء صوتي' : 'Voice Input'}
              </button>
            </div>

            <textarea
              rows={4}
              value={promptText}
              onChange={(e) => setPromptText(e.target.value)}
              placeholder={
                isAr
                  ? 'مثال: اصدر فاتورة ضريبية لشركة النخبة لعدد 2 طابعة حرارية و 3 كرتون ورق حراري مع خصم 50 ريال والدفع تحويل بنكي'
                  : 'Example: Create a tax invoice for Al-Nukhbah for 2 thermal printers and 3 paper boxes with 50 SAR discount paid by bank transfer'
              }
              className="w-full p-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm focus:outline-none focus:ring-2 focus:ring-teal-500"
            />

            {/* Quick Example Chips */}
            <div className="space-y-1.5">
              <div className="text-[11px] font-bold text-slate-400">
                {isAr ? 'أمثلة سريعة للتجربة بنقرة واحدة:' : 'One-click sample instructions:'}
              </div>
              <div className="flex flex-wrap gap-2">
                {[
                  isAr
                    ? 'فاتورة ضريبية لمؤسسة الريادة: 2 طابعة حرارية + 2 قارئ باركود، خصم 100 ريال، تحويل بنكي'
                    : 'Tax invoice for Al-Riyadah: 2 thermal printers + 2 barcode scanners, discount 100, transfer',
                  isAr
                    ? 'عرض سعر لشركة النخبة: 4 درج نقود و 3 راوتر شبكة، الدفع آجل'
                    : 'Quotation for Al-Nukhbah: 4 cash drawers and 3 routers, credit payment',
                ].map((sample, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => {
                      setPromptText(sample);
                      handleGenerateInvoiceDraft(sample);
                    }}
                    className="text-[11px] text-start px-3 py-1.5 rounded-xl bg-teal-50 dark:bg-teal-950/50 text-teal-700 dark:text-teal-300 hover:bg-teal-100 font-semibold transition"
                  >
                    ✨ {sample}
                  </button>
                ))}
              </div>
            </div>

            <button
              onClick={() => handleGenerateInvoiceDraft()}
              disabled={isParsingInvoice || !promptText.trim()}
              className="w-full py-3 rounded-xl bg-teal-600 hover:bg-teal-700 disabled:opacity-50 text-white font-extrabold text-sm flex items-center justify-center gap-2 transition shadow-sm"
            >
              {isParsingInvoice ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
              {isAr ? 'تحليل الأمر وتجهيز مسودة الفاتورة' : 'Generate Smart Invoice Draft'}
            </button>
          </div>

          {/* Live AI Parsed Invoice Preview */}
          <div className="lg:col-span-6 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 shadow-sm">
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-extrabold text-sm text-slate-900 dark:text-white">
                {isAr ? 'معاينة مسودة الفاتورة الذكية' : 'AI Parsed Invoice Draft'}
              </h3>
              {draftMeta && (
                <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-indigo-100 text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300">
                  {draftMeta.usedDemo ? (isAr ? 'وضع المحاكاة الذكي' : 'Smart Demo') : aiModel}
                </span>
              )}
            </div>

            {!draftInvoice ? (
              <div className="py-14 text-center text-slate-400 text-xs space-y-2">
                <Sparkles className="w-8 h-8 mx-auto opacity-40" />
                <p>{isAr ? 'اكتب أو اختر أحد الأمثلة السريعة لتجهيز الفاتورة الضريبية تلقائياً.' : 'Enter or pick a sample prompt to auto-build an invoice draft.'}</p>
              </div>
            ) : (
              <div className="space-y-4 text-xs">
                <div className="grid grid-cols-2 gap-3 p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60">
                  <div>
                    <div className="text-slate-400">{isAr ? 'نوع المستند' : 'Document Type'}</div>
                    <div className="font-extrabold text-slate-800 dark:text-white mt-0.5">
                      {isAr ? DOC_TYPES[draftInvoice.type]?.ar : DOC_TYPES[draftInvoice.type]?.en}
                    </div>
                  </div>
                  <div>
                    <div className="text-slate-400">{isAr ? 'العميل المطابق' : 'Matched Customer'}</div>
                    <div className="font-extrabold text-slate-800 dark:text-white mt-0.5">{draftInvoice.customerName}</div>
                  </div>
                  <div>
                    <div className="text-slate-400">{isAr ? 'طريقة الدفع' : 'Payment Method'}</div>
                    <div className="font-bold text-teal-600 mt-0.5">
                      {isAr ? PAYMENT_METHODS[draftInvoice.paymentMethod]?.ar : PAYMENT_METHODS[draftInvoice.paymentMethod]?.en}
                    </div>
                  </div>
                  <div>
                    <div className="text-slate-400">{isAr ? 'الخصم الإضافي' : 'Discount'}</div>
                    <div className="font-bold text-rose-600 mt-0.5">
                      {formatMoney(draftInvoice.discountTotal || 0, currency, lang)}
                    </div>
                  </div>
                </div>

                <div className="border border-slate-200 dark:border-slate-700 rounded-xl overflow-hidden">
                  <table className="w-full text-xs">
                    <thead className="bg-slate-50 dark:bg-slate-800 text-slate-500">
                      <tr>
                        <th className="p-2.5 text-start">{isAr ? 'الصنف' : 'Item'}</th>
                        <th className="p-2.5 text-center">{isAr ? 'الكمية' : 'Qty'}</th>
                        <th className="p-2.5 text-end">{isAr ? 'السعر' : 'Price'}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {(draftInvoice.items || []).map((it, idx) => (
                        <tr key={idx}>
                          <td className="p-2.5 font-bold">{isAr ? it.nameAr : it.nameEn || it.nameAr}</td>
                          <td className="p-2.5 text-center font-mono">{it.qty}</td>
                          <td className="p-2.5 text-end font-mono">{formatMoney(it.price, currency, lang)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {draftTotals && (
                  <div className="p-3.5 rounded-xl bg-teal-50 dark:bg-teal-950/40 space-y-1.5">
                    <div className="flex justify-between">
                      <span>{isAr ? 'الإجمالي قبل الضريبة' : 'Subtotal'}</span>
                      <span className="font-mono font-bold">{formatMoney(draftTotals.net, currency, lang)}</span>
                    </div>
                    <div className="flex justify-between">
                      <span>{isAr ? `الضريبة (${draftInvoice.vatRate}%)` : `VAT (${draftInvoice.vatRate}%)`}</span>
                      <span className="font-mono font-bold">{formatMoney(draftTotals.vat, currency, lang)}</span>
                    </div>
                    <div className="flex justify-between text-sm font-black text-teal-800 dark:text-teal-300 pt-1 border-t border-teal-200 dark:border-teal-800">
                      <span>{isAr ? 'الإجمالي النهائي شامل الضريبة' : 'Grand Total incl. VAT'}</span>
                      <span className="font-mono">{formatMoney(draftTotals.total, currency, lang)}</span>
                    </div>
                  </div>
                )}

                <button
                  onClick={handleConfirmAiInvoice}
                  className="w-full py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold flex items-center justify-center gap-2 shadow-sm transition"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  {isAr ? 'اعتماد وإصدار الفاتورة الضريبية وفتح الطباعة' : 'Issue Official Invoice & Open Print Studio'}
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: AI Receipt & Expense Scanner */}
      {subTab === 'receipt' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-5 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 shadow-sm space-y-4">
            <h3 className="font-extrabold text-sm text-slate-900 dark:text-white flex items-center gap-2">
              <Camera className="w-4 h-4 text-teal-600" />
              {isAr ? 'ارفع صورة الإيصال أو فاتورة المورد' : 'Upload Vendor Receipt / Bill'}
            </h3>

            <label className="block border-2 border-dashed border-slate-300 dark:border-slate-700 hover:border-teal-500 rounded-2xl p-6 text-center cursor-pointer transition bg-slate-50/70 dark:bg-slate-800/40">
              <input type="file" accept="image/*,application/pdf" onChange={handleReceiptFileChange} className="hidden" />
              {receiptPreview ? (
                <img src={receiptPreview} alt="Receipt" className="max-h-48 mx-auto rounded-xl object-contain" />
              ) : (
                <div className="space-y-2">
                  <Receipt className="w-10 h-10 text-teal-600 mx-auto" />
                  <div className="text-xs font-bold text-slate-700 dark:text-slate-200">
                    {receiptFile ? receiptFile.name : isAr ? 'اضغط لالتقاط صورة بالكاميرا أو اختيار ملف PDF/صورة' : 'Click to capture photo or choose image/PDF'}
                  </div>
                </div>
              )}
            </label>

            <div className="flex flex-col sm:flex-row gap-2">
              <button
                onClick={() => handleScanReceipt(false)}
                disabled={isScanningReceipt || !receiptFile}
                className="flex-1 py-2.5 rounded-xl bg-teal-600 hover:bg-teal-700 disabled:opacity-50 text-white font-extrabold text-xs flex items-center justify-center gap-1.5"
              >
                {isScanningReceipt ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
                {isAr ? 'استخراج البيانات بالذكاء الاصطناعي' : 'Extract Receipt OCR'}
              </button>
              <button
                onClick={() => handleScanReceipt(true)}
                disabled={isScanningReceipt}
                className="px-4 py-2.5 rounded-xl bg-indigo-50 hover:bg-indigo-100 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 font-bold text-xs"
              >
                {isAr ? 'تجربة إيصال جاهز' : 'Try Sample Receipt'}
              </button>
            </div>
          </div>

          <div className="lg:col-span-7 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 shadow-sm">
            <h3 className="font-extrabold text-sm text-slate-900 dark:text-white mb-4">
              {isAr ? 'بيانات المصروف وضريبة المدخلات المستخرجة' : 'Extracted Expense & Recoverable Input VAT'}
            </h3>

            {!scannedExpense ? (
              <div className="py-12 text-center text-xs text-slate-400">
                {isAr
                  ? 'قم برفع صورة إيصال أو اضغط "تجربة إيصال جاهز" لاستخراج المورد والضريبة القابلة للاسترداد تلقائياً.'
                  : 'Upload a vendor receipt or click "Try Sample Receipt" to extract supplier & recoverable input VAT.'}
              </div>
            ) : (
              <div className="space-y-3 text-xs">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block font-bold text-slate-500 mb-1">{isAr ? 'اسم المورد' : 'Supplier Name'}</label>
                    <input
                      value={scannedExpense.supplierName || ''}
                      onChange={(e) => setScannedExpense({ ...scannedExpense, supplierName: e.target.value })}
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-bold"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-slate-500 mb-1">{isAr ? 'الرقم الضريبي للمورد' : 'Supplier VAT #'}</label>
                    <input
                      dir="ltr"
                      value={scannedExpense.supplierVat || ''}
                      onChange={(e) => setScannedExpense({ ...scannedExpense, supplierVat: e.target.value })}
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-slate-500 mb-1">{isAr ? 'التصنيف المحاسبي' : 'Category'}</label>
                    <input
                      value={scannedExpense.category || ''}
                      onChange={(e) => setScannedExpense({ ...scannedExpense, category: e.target.value })}
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-slate-500 mb-1">{isAr ? 'التاريخ' : 'Date'}</label>
                    <input
                      type="date"
                      value={scannedExpense.date || ''}
                      onChange={(e) => setScannedExpense({ ...scannedExpense, date: e.target.value })}
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-3 p-3 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200/70 dark:border-emerald-800/40">
                  <div>
                    <label className="block text-[11px] font-bold text-slate-500 mb-1">{isAr ? 'قبل الضريبة' : 'Subtotal'}</label>
                    <input
                      type="number"
                      step="0.01"
                      value={scannedExpense.subtotal || 0}
                      onChange={(e) => {
                        const sub = Number(e.target.value || 0);
                        const vat = Number(((sub * (company.defaultVatRate ?? 15)) / 100).toFixed(2));
                        setScannedExpense({ ...scannedExpense, subtotal: sub, vatAmount: vat, total: Number((sub + vat).toFixed(2)) });
                      }}
                      className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono font-bold"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-emerald-700 dark:text-emerald-400 mb-1">
                      {isAr ? 'ضريبة المدخلات' : 'Input VAT'}
                    </label>
                    <input
                      type="number"
                      step="0.01"
                      value={scannedExpense.vatAmount || 0}
                      onChange={(e) => {
                        const vat = Number(e.target.value || 0);
                        setScannedExpense({ ...scannedExpense, vatAmount: vat, total: Number((Number(scannedExpense.subtotal || 0) + vat).toFixed(2)) });
                      }}
                      className="w-full px-2.5 py-1.5 rounded-lg border border-emerald-300 dark:border-emerald-700 bg-white dark:bg-slate-900 font-mono font-bold text-emerald-700"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-500 mb-1">{isAr ? 'الإجمالي' : 'Total'}</label>
                    <input
                      type="number"
                      step="0.01"
                      value={scannedExpense.total || 0}
                      onChange={(e) => setScannedExpense({ ...scannedExpense, total: Number(e.target.value || 0) })}
                      className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono font-black"
                    />
                  </div>
                </div>

                <button
                  onClick={handleSaveScannedExpense}
                  className="w-full py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold flex items-center justify-center gap-2 shadow-sm"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  {isAr ? 'اعتماد وحفظ في المصروفات والإقرار الضريبي' : 'Save Expense & Credit Input VAT'}
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 3: AI CFO & Tax Advisor */}
      {subTab === 'cfo' && (
        <div className="space-y-5">
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 shadow-sm flex flex-wrap items-center justify-between gap-4">
            <div>
              <h3 className="font-extrabold text-base text-slate-900 dark:text-white">
                {isAr ? 'تحليل المستشار المالي الذكي (AI CFO Diagnostic)' : 'Executive AI CFO Diagnostic'}
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                {isAr
                  ? 'يحلل فواتيرك، مصروفاتك، الإقرار الضريبي، المخزون المنخفض، والذمم المتأخرة في ثوانٍ.'
                  : 'Analyzes live sales, expenses, net VAT exposure, low stock, and overdue receivables.'}
              </p>
            </div>
            <button
              onClick={handleRunCfo}
              disabled={isAnalyzingCfo}
              className="px-5 py-3 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white font-extrabold text-xs flex items-center gap-2 shadow-sm transition"
            >
              {isAnalyzingCfo ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
              {isAr ? 'تشغيل التحليل المالي والضريبي الآن' : 'Run AI CFO Analysis Now'}
            </button>
          </div>

          {cfoReport && (
            <div className="space-y-5">
              {/* Score + Summary + Forecast */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                <div className="lg:col-span-3 bg-gradient-to-br from-teal-600 to-indigo-700 text-white rounded-2xl p-5 flex flex-col items-center justify-center text-center shadow-sm">
                  <div className="text-xs font-bold opacity-90">{isAr ? 'مؤشر الصحة المالية' : 'Financial Health Score'}</div>
                  <div className="text-5xl font-black font-mono my-2">{cfoReport.healthScore}/100</div>
                  <div className="text-[11px] bg-white/15 px-3 py-1 rounded-full font-bold">
                    {cfoReport.healthScore >= 85 ? (isAr ? 'أداء قوي ومستقر' : 'Strong & Healthy') : isAr ? 'يتطلب تحصيل سريع' : 'Action Recommended'}
                  </div>
                </div>

                <div className="lg:col-span-6 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 shadow-sm space-y-3">
                  <h4 className="font-extrabold text-sm text-slate-900 dark:text-white">
                    {isAr ? 'الملخص التنفيذي للمستشار' : 'Executive CFO Summary'}
                  </h4>
                  <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                    {isAr ? cfoReport.summaryAr : cfoReport.summaryEn}
                  </p>
                  <div className="space-y-2 pt-2">
                    {(cfoReport.recommendations || []).map((rec, i) => (
                      <div key={i} className="flex items-start gap-2 text-xs p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60">
                        <AlertTriangle className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
                        <span className="text-slate-700 dark:text-slate-200 font-semibold">{rec}</span>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="lg:col-span-3 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 shadow-sm flex flex-col justify-center">
                  <div className="text-xs font-bold text-slate-500">
                    {isAr ? 'توقع صافي الربح للشهر القادم' : 'Next-Month Profit Forecast'}
                  </div>
                  <div className="text-2xl font-black font-mono text-emerald-600 my-2">
                    {formatMoney(cfoReport.forecastNextMonth, currency, lang)}
                  </div>
                  <div className="text-[11px] text-slate-500">
                    {isAr ? 'بناءً على وتيرة المبيعات الحالية وتحصيل الذمم.' : 'Projected from current sales trajectory & collections.'}
                  </div>
                </div>
              </div>

              {/* Overdue Client Collection Messages */}
              {cfoReport.collectionDrafts?.length > 0 && (
                <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 shadow-sm space-y-4">
                  <h4 className="font-extrabold text-sm text-slate-900 dark:text-white flex items-center gap-2">
                    <MessageCircle className="w-4 h-4 text-emerald-600" />
                    {isAr ? 'رسائل تذكير وتحصيل جاهزة للعملاء المتأخرين' : 'AI Overdue Payment Reminder Drafts'}
                  </h4>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {cfoReport.collectionDrafts.map((draft, idx) => {
                      const msgText = isAr ? draft.messageAr : draft.messageEn;
                      const phoneClean = (draft.customerPhone || '').replace(/[^\d]/g, '');
                      const waUrl = phoneClean
                        ? `https://wa.me/${phoneClean}?text=${encodeURIComponent(msgText)}`
                        : `https://wa.me/?text=${encodeURIComponent(msgText)}`;
                      return (
                        <div key={idx} className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 space-y-3">
                          <div className="flex items-center justify-between gap-2">
                            <div>
                              <div className="font-extrabold text-xs text-slate-900 dark:text-white">{draft.customerName}</div>
                              <div className="text-[11px] text-slate-500 font-mono">{draft.invoiceNumber}</div>
                            </div>
                            <span className="px-2.5 py-1 rounded-lg bg-rose-100 text-rose-700 dark:bg-rose-950 dark:text-rose-300 font-mono font-bold text-xs">
                              {formatMoney(draft.amount, currency, lang)}
                            </span>
                          </div>
                          <p className="text-xs whitespace-pre-line text-slate-600 dark:text-slate-300 bg-white dark:bg-slate-900 p-3 rounded-xl border border-slate-200/70 dark:border-slate-700">
                            {msgText}
                          </p>
                          <div className="flex items-center gap-2">
                            <button
                              onClick={() => {
                                navigator.clipboard?.writeText(msgText);
                                showToast(isAr ? 'تم نسخ رسالة التذكير!' : 'Reminder copied!');
                              }}
                              className="flex-1 py-2 rounded-xl bg-slate-200/80 hover:bg-slate-300/80 dark:bg-slate-700 text-xs font-bold flex items-center justify-center gap-1.5"
                            >
                              <Copy className="w-3.5 h-3.5" />
                              {isAr ? 'نسخ الرسالة' : 'Copy Text'}
                            </button>
                            <a
                              href={waUrl}
                              target="_blank"
                              rel="noreferrer"
                              className="flex-1 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center justify-center gap-1.5"
                            >
                              <MessageCircle className="w-3.5 h-3.5" />
                              {isAr ? 'إرسال واتساب' : 'Send WhatsApp'}
                            </a>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
