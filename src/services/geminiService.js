import { GoogleGenAI } from '@google/genai';

// Official current Gemini models via @google/genai (upgraded from legacy gemini-2.5-flash to gemini-4-hydrogen)
export const GEMINI_MODELS = [
  {
    id: 'gemini-4-hydrogen',
    labelAr: 'Gemini 4 Hydrogen (موصى به — بديل محدث وأسرع عن gemini-2.5-flash للنصوص والصور)',
    labelEn: 'Gemini 4 Hydrogen (Recommended — Modern upgrade over legacy gemini-2.5-flash)',
  },
  {
    id: 'gemini-3.5-flash-lite',
    labelAr: 'Gemini 3.5 Flash-Lite (فائق السرعة والأكثر توفيراً)',
    labelEn: 'Gemini 3.5 Flash-Lite (Ultra-fast & cost-efficient)',
  },
  {
    id: 'gemini-4-argon',
    labelAr: 'Gemini 4 Argon (تحليل مالي وضريبي أعمق)',
    labelEn: 'Gemini 4 Argon (Deeper financial & tax reasoning)',
  },
];

export const DEFAULT_GEMINI_MODEL = 'gemini-4-hydrogen';

function extractText(interaction) {
  if (!interaction) return '';
  if (typeof interaction.output_text === 'string' && interaction.output_text.trim()) {
    return interaction.output_text.trim();
  }
  if (Array.isArray(interaction.steps)) {
    const out = [];
    for (const s of interaction.steps) {
      if (s?.type === 'model_output' && Array.isArray(s.content)) {
        for (const c of s.content) {
          if (c?.type === 'text' && c.text) out.push(c.text);
        }
      }
    }
    return out.join('\n').trim();
  }
  return '';
}

function safeParseJson(raw) {
  const cleaned = String(raw || '')
    .replace(/^```json\s*/i, '')
    .replace(/^```\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();
  try {
    return JSON.parse(cleaned);
  } catch {
    const a = cleaned.indexOf('{');
    const b = cleaned.lastIndexOf('}');
    if (a !== -1 && b > a) return JSON.parse(cleaned.slice(a, b + 1));
    throw new Error('Invalid JSON response');
  }
}

async function runGemini({ apiKey, model, systemInstruction, prompt, filePayload = null, schema = null }) {
  const ai = new GoogleGenAI({ apiKey: apiKey.trim() });
  const parts = [{ type: 'text', text: prompt }];
  if (filePayload?.base64 && filePayload?.mimeType) {
    parts.push({
      type: filePayload.mimeType === 'application/pdf' ? 'document' : 'image',
      data: filePayload.base64,
      mime_type: filePayload.mimeType,
    });
  }
  const req = {
    model: model || DEFAULT_GEMINI_MODEL,
    system_instruction: systemInstruction,
    input: parts.length === 1 ? prompt : parts,
    store: false,
  };
  if (schema) {
    req.response_format = { type: 'text', mime_type: 'application/json', schema };
  }
  const interaction = await ai.interactions.create(req);
  const txt = extractText(interaction);
  return schema ? safeParseJson(txt) : txt;
}

export async function testGeminiConnection(apiKey, model = DEFAULT_GEMINI_MODEL) {
  if (!apiKey?.trim()) return { ok: false, message: 'Missing API key' };
  try {
    const msg = await runGemini({
      apiKey,
      model,
      systemInstruction: 'Respond in 4 words confirming readiness.',
      prompt: 'Ping test.',
    });
    return { ok: true, message: msg || 'Connected!' };
  } catch (err) {
    return { ok: false, message: err?.message || 'Connection failed' };
  }
}

// ---------- 1. AI Smart Invoice Creator (Text / Voice) ----------
function demoParseInvoice({ text, products, customers, vatRate = 15, currency = 'SAR' }) {
  const lower = (text || '').toLowerCase();
  const matchedCustomer =
    customers.find((c) => c.id !== 'c-walkin' && (lower.includes(c.name.toLowerCase()) || c.name.split(' ').some((w) => w.length > 3 && lower.includes(w.toLowerCase())))) ||
    customers[1] ||
    customers[0];

  const discountMatch = lower.match(/خصم\s*(\d+)|discount\s*(\d+)/i);
  const discountTotal = discountMatch ? Number(discountMatch[1] || discountMatch[2] || 0) : 0;

  // Remove discount clauses before parsing item quantities so discount amounts are never misread as item counts
  const textWithoutDiscount = lower.replace(/خصم\s*\d+\s*(?:ريال|ر\.س|جنيه|sar|usd)?/gi, '').replace(/discount\s*\d+/gi, '');
  const genericStopWords = new Set(['حراري', 'حرارية', '80mm', '58mm', 'فواتير', 'نظام', 'جهاز', 'thermal', 'smart', 'enterprise']);

  const items = [];
  for (const p of products) {
    const primaryWords = [...p.nameAr.split(/\s+/), ...p.nameEn.toLowerCase().split(/\s+/)]
      .map((w) => w.replace(/[^\u0600-\u06FFa-z0-9]/gi, ''))
      .filter((w) => w.length > 3 && !genericStopWords.has(w));

    const matchedWord = primaryWords.find((k) => textWithoutDiscount.includes(k.toLowerCase()));
    if (matchedWord) {
      const escaped = matchedWord.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const localQtyMatch =
        textWithoutDiscount.match(new RegExp(`(\\d+)\\s*(?:حبة|قطعة|عدد)?\\s*[^،,+\\n]{0,18}${escaped}`, 'i')) ||
        textWithoutDiscount.match(new RegExp(`${escaped}[^،,+\\n]{0,18}(\\d+)`, 'i'));
      const qty = localQtyMatch ? Math.max(1, Math.min(99, Number(localQtyMatch[1]))) : 1;
      items.push({
        productId: p.id,
        nameAr: p.nameAr,
        nameEn: p.nameEn,
        qty,
        price: p.price,
        discount: 0,
      });
    }
  }

  if (items.length === 0) {
    const fallbackNums = [...textWithoutDiscount.matchAll(/\b(\d{1,2})\b/g)].map((m) => Number(m[1])).filter((n) => n > 0 && n < 100);
    if (products.length > 0) {
      items.push({
        productId: products[0].id,
        nameAr: products[0].nameAr,
        nameEn: products[0].nameEn,
        qty: fallbackNums[0] || 1,
        price: products[0].price,
        discount: 0,
      });
    } else {
      items.push({
        productId: '',
        nameAr: 'بند مبيعات / خدمة',
        nameEn: 'Sales Item / Service',
        qty: fallbackNums[0] || 1,
        price: 100,
        discount: 0,
      });
    }
  }
  const docType = lower.includes('عرض سعر') || lower.includes('quotation') || lower.includes('quote')
    ? 'quotation'
    : lower.includes('مبسطة') || lower.includes('كاشير')
    ? 'simplified_invoice'
    : 'tax_invoice';
  const paymentMethod = lower.includes('آجل') || lower.includes('اجل') || lower.includes('credit')
    ? 'credit'
    : lower.includes('تحويل') || lower.includes('transfer')
    ? 'transfer'
    : lower.includes('مدى') || lower.includes('شبكة') || lower.includes('card')
    ? 'card'
    : 'cash';

  return {
    type: docType,
    customerId: matchedCustomer?.id || 'c-walkin',
    customerName: matchedCustomer?.name || 'عميل نقدي',
    customerPhone: matchedCustomer?.phone || '',
    customerVat: matchedCustomer?.vatNumber || '',
    paymentMethod,
    currency,
    vatRate,
    discountTotal,
    notes: `تم إنشاء المسودة ذكياً من الأمر: "${text.slice(0, 90)}"`,
    items,
  };
}

export async function parseInvoiceFromNaturalText({ apiKey, model, demoMode, text, products, customers, vatRate, currency }) {
  if (demoMode || !apiKey?.trim()) {
    await new Promise((r) => setTimeout(r, 550));
    return { data: demoParseInvoice({ text, products, customers, vatRate, currency }), usedDemo: true };
  }

  const catalogBrief = products.map((p) => `${p.id} | ${p.nameAr} (${p.nameEn}) | Price: ${p.price}`).join('\n');
  const custBrief = customers.map((c) => `${c.id} | ${c.name} | VAT: ${c.vatNumber || 'none'}`).join('\n');

  try {
    const data = await runGemini({
      apiKey,
      model,
      systemInstruction: 'You are an expert ERP billing parser. Convert Arabic (colloquial or MSA) or English sales instructions into a structured invoice JSON matching the catalog where possible.',
      prompt: `Instruction: "${text}"\nDefault VAT%: ${vatRate}, Currency: ${currency}\n\nCatalog:\n${catalogBrief}\n\nCustomers:\n${custBrief}\n\nReturn JSON with type (tax_invoice|simplified_invoice|quotation), customerName, paymentMethod (cash|card|transfer|credit), discountTotal (number), notes, and items array [{productId, nameAr, nameEn, qty, price, discount}].`,
      schema: {
        type: 'object',
        properties: {
          type: { type: 'string' },
          customerName: { type: 'string' },
          paymentMethod: { type: 'string' },
          discountTotal: { type: 'number' },
          notes: { type: 'string' },
          items: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                productId: { type: 'string' },
                nameAr: { type: 'string' },
                nameEn: { type: 'string' },
                qty: { type: 'number' },
                price: { type: 'number' },
                discount: { type: 'number' },
              },
              required: ['nameAr', 'qty', 'price'],
            },
          },
        },
        required: ['type', 'customerName', 'paymentMethod', 'items'],
      },
    });
    const matchedCust = customers.find((c) => c.name.toLowerCase().includes((data.customerName || '').toLowerCase()));
    return {
      data: {
        ...data,
        customerId: matchedCust?.id || 'c-walkin',
        customerPhone: matchedCust?.phone || '',
        customerVat: matchedCust?.vatNumber || '',
        currency,
        vatRate,
        discountTotal: Number(data.discountTotal || 0),
        items: (data.items || []).map((i) => ({ ...i, nameEn: i.nameEn || i.nameAr, discount: Number(i.discount || 0) })),
      },
      usedDemo: false,
    };
  } catch (err) {
    return { data: demoParseInvoice({ text, products, customers, vatRate, currency }), usedDemo: true, fallbackReason: err?.message };
  }
}

// ---------- 2. AI Receipt & Expense Scanner ----------
function demoScanReceipt({ fileName, vatRate = 15 }) {
  const subtotal = 480;
  const vatAmount = Number(((subtotal * vatRate) / 100).toFixed(2));
  return {
    supplierName: 'شركة الإمداد التجاري السريع',
    supplierVat: '300445566700003',
    invoiceNumber: `SUP-${Math.floor(10000 + Math.random() * 89999)}`,
    date: new Date().toISOString().slice(0, 10),
    category: 'مصروفات تشغيلية ومستلزمات',
    subtotal,
    vatAmount,
    total: Number((subtotal + vatAmount).toFixed(2)),
    notes: fileName ? `تم استخراج البيانات تلقائياً من الإيصال المرفق (${fileName})` : 'فاتورة مشتريات ممسوحة ذكياً مع استخراج ضريبة المدخلات القابلة للاسترداد',
  };
}

export async function scanReceiptExpense({ apiKey, model, demoMode, filePayload, vatRate = 15 }) {
  if (demoMode || !apiKey?.trim()) {
    await new Promise((r) => setTimeout(r, 650));
    return { data: demoScanReceipt({ fileName: filePayload?.name, vatRate }), usedDemo: true };
  }
  try {
    const data = await runGemini({
      apiKey,
      model,
      systemInstruction: 'You are an expert OCR accounting scanner. Extract vendor details, date, subtotal, recoverable VAT, and grand total accurately from the receipt image/PDF. Return valid JSON.',
      prompt: 'Extract supplierName, supplierVat, invoiceNumber, date (YYYY-MM-DD), category (in Arabic), subtotal (number), vatAmount (number), total (number), and brief notes (in Arabic) from this vendor invoice/receipt.',
      filePayload,
      schema: {
        type: 'object',
        properties: {
          supplierName: { type: 'string' },
          supplierVat: { type: 'string' },
          invoiceNumber: { type: 'string' },
          date: { type: 'string' },
          category: { type: 'string' },
          subtotal: { type: 'number' },
          vatAmount: { type: 'number' },
          total: { type: 'number' },
          notes: { type: 'string' },
        },
        required: ['supplierName', 'date', 'category', 'subtotal', 'vatAmount', 'total'],
      },
    });
    return { data, usedDemo: false };
  } catch (err) {
    return { data: demoScanReceipt({ fileName: filePayload?.name, vatRate }), usedDemo: true, fallbackReason: err?.message };
  }
}

// ---------- 3. AI CFO & Tax Advisor ----------
function demoCfoAnalysis({ metrics, overdueInvoices, lowStockProducts, currency, lang }) {
  const forecastProfit = metrics.netProfit > 0 ? Math.round(metrics.netProfit * 1.18) : 0;
  const collectionDrafts = overdueInvoices.map((inv) => ({
    invoiceNumber: inv.number,
    customerName: inv.customerName,
    customerPhone: inv.customerPhone || '',
    amount: inv.total - (inv.paidAmount || 0),
    messageAr: `السلام عليكم ورحمة الله وبركاته، السادة / ${inv.customerName} المحترمين،\nنود تذكيركم بلطف بموعد استحقاق الفاتورة الضريبية رقم (${inv.number}) بمبلغ (${(inv.total - (inv.paidAmount || 0)).toFixed(2)} ${currency}).\nنرجو التكرم بسداد المبلغ عبر التحويل البنكي أو تزويدنا بإيصال السداد لتحديث كشف حسابكم.\nشاكرين لكم حسن تعاونكم المستمر 🌟`,
    messageEn: `Dear ${inv.customerName},\nThis is a friendly reminder regarding overdue Tax Invoice #${inv.number} with an outstanding balance of ${(inv.total - (inv.paidAmount || 0)).toFixed(2)} ${currency}.\nKindly arrange settlement at your earliest convenience and share the transfer receipt.\nThank you for your continued partnership!`,
  }));

  return {
    healthScore: overdueInvoices.length > 1 ? 82 : 94,
    summaryAr: `بلغ إجمالي مبيعاتك المسجلة ${metrics.totalSales.toFixed(2)} ${currency} مقابل مصروفات ${metrics.totalExpenses.toFixed(2)} ${currency}، بصافي ربح تقديري ${metrics.netProfit.toFixed(2)} ${currency}. صافي ضريبة القيمة المضافة المستحقة للإقرار الضريبي هو ${metrics.netVatDue.toFixed(2)} ${currency}.`,
    summaryEn: `Total recorded sales reached ${metrics.totalSales.toFixed(2)} ${currency} against ${metrics.totalExpenses.toFixed(2)} ${currency} in expenses, yielding an estimated net profit of ${metrics.netProfit.toFixed(2)} ${currency}. Net VAT payable stands at ${metrics.netVatDue.toFixed(2)} ${currency}.`,
    forecastNextMonth: forecastProfit,
    recommendations: lang === 'en'
      ? [
          overdueInvoices.length ? `Accelerate collection on ${overdueInvoices.length} overdue invoice(s) totaling ${metrics.overdueAmount.toFixed(2)} ${currency} to immediately boost operating cash flow.` : 'Excellent receivables health — zero overdue invoices right now!',
          lowStockProducts.length ? `Restock or transfer inventory for ${lowStockProducts.length} low-stock item(s) (${lowStockProducts.map((p) => p.nameEn).slice(0, 2).join(', ')}) to avoid lost POS sales.` : 'Inventory levels across branches are healthy.',
          `Reserve ${Math.max(0, metrics.netVatDue).toFixed(2)} ${currency} in a dedicated tax account ahead of your quarterly VAT filing.`,
        ]
      : [
          overdueInvoices.length ? `تحصيل ${overdueInvoices.length} فواتير متأخرة بقيمة ${metrics.overdueAmount.toFixed(2)} ${currency} سيرفع السيولة النقدية فوراً بنسبة كبيرة.` : 'ممتاز! لا توجد ذمم متأخرة حالياً والتدفق النقدي سليم.',
          lowStockProducts.length ? `يُنصح بنقل أو توريد مخزون عاجل لعدد (${lowStockProducts.length}) صنف منخفض المخزون (${lowStockProducts.map((p) => p.nameAr).slice(0, 2).join('، ')}) لتجنب توقف المبيعات.` : 'مستويات المخزون في جميع الفروع متوازنة وممتازة.',
          `احجز مبلغ ${Math.max(0, metrics.netVatDue).toFixed(2)} ${currency} في حساب مخصص لتغطية الإقرار الضريبي القادم بسلاسة دون ضغط سيولة.`,
        ],
    collectionDrafts,
  };
}

export async function runCfoAnalysis({ apiKey, model, demoMode, metrics, overdueInvoices, lowStockProducts, currency, lang }) {
  if (demoMode || !apiKey?.trim()) {
    await new Promise((r) => setTimeout(r, 650));
    return { data: demoCfoAnalysis({ metrics, overdueInvoices, lowStockProducts, currency, lang }), usedDemo: true };
  }

  try {
    const overdueBrief = overdueInvoices.map((i) => `${i.number} | ${i.customerName} | Due: ${(i.total - (i.paidAmount || 0)).toFixed(2)} ${currency}`).join('\n');
    const data = await runGemini({
      apiKey,
      model,
      systemInstruction: 'You are an executive CFO & Tax Advisor for Middle East SMEs and Enterprises. Provide crisp, actionable bilingual financial analysis and polite professional payment collection messages. Return valid JSON.',
      prompt: `Company KPIs (${currency}):\n- Total Sales: ${metrics.totalSales.toFixed(2)}\n- Total Expenses: ${metrics.totalExpenses.toFixed(2)}\n- Net Profit: ${metrics.netProfit.toFixed(2)}\n- Output VAT: ${metrics.outputVat.toFixed(2)}\n- Input VAT: ${metrics.inputVat.toFixed(2)}\n- Net VAT Due: ${metrics.netVatDue.toFixed(2)}\n- Overdue Amount: ${metrics.overdueAmount.toFixed(2)}\n\nOverdue Invoices:\n${overdueBrief || 'None'}\n\nLow Stock Items: ${lowStockProducts.map((p) => p.nameAr).join(', ') || 'None'}\n\nReturn JSON: healthScore (0-100), summaryAr, summaryEn, forecastNextMonth (number), recommendations (3 strings in ${lang === 'en' ? 'English' : 'Arabic'}), and collectionDrafts (array of {invoiceNumber, customerName, amount, messageAr, messageEn}).`,
      schema: {
        type: 'object',
        properties: {
          healthScore: { type: 'integer' },
          summaryAr: { type: 'string' },
          summaryEn: { type: 'string' },
          forecastNextMonth: { type: 'number' },
          recommendations: { type: 'array', items: { type: 'string' } },
          collectionDrafts: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                invoiceNumber: { type: 'string' },
                customerName: { type: 'string' },
                amount: { type: 'number' },
                messageAr: { type: 'string' },
                messageEn: { type: 'string' },
              },
              required: ['invoiceNumber', 'customerName', 'amount', 'messageAr', 'messageEn'],
            },
          },
        },
        required: ['healthScore', 'summaryAr', 'summaryEn', 'forecastNextMonth', 'recommendations', 'collectionDrafts'],
      },
    });
    // Attach phones from overdueInvoices
    const draftsWithPhones = (data.collectionDrafts || []).map((d) => {
      const match = overdueInvoices.find((i) => i.number === d.invoiceNumber);
      return { ...d, customerPhone: match?.customerPhone || '' };
    });
    return { data: { ...data, collectionDrafts: draftsWithPhones }, usedDemo: false };
  } catch (err) {
    return { data: demoCfoAnalysis({ metrics, overdueInvoices, lowStockProducts, currency, lang }), usedDemo: true, fallbackReason: err?.message };
  }
}
