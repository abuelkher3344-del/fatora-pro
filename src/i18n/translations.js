export const DOC_TYPES = {
  tax_invoice: { ar: 'فاتورة ضريبية', en: 'Tax Invoice', prefix: 'INV', color: 'bg-teal-100 text-teal-800 dark:bg-teal-950/70 dark:text-teal-300' },
  simplified_invoice: { ar: 'فاتورة ضريبية مبسطة', en: 'Simplified Tax Invoice', prefix: 'POS', color: 'bg-sky-100 text-sky-800 dark:bg-sky-950/70 dark:text-sky-300' },
  quotation: { ar: 'عرض سعر', en: 'Quotation', prefix: 'QT', color: 'bg-violet-100 text-violet-800 dark:bg-violet-950/70 dark:text-violet-300' },
  purchase_order: { ar: 'أمر شراء', en: 'Purchase Order', prefix: 'PO', color: 'bg-amber-100 text-amber-800 dark:bg-amber-950/70 dark:text-amber-300' },
  credit_note: { ar: 'إشعار دائن / مرتجع', en: 'Credit Note / Return', prefix: 'CN', color: 'bg-rose-100 text-rose-800 dark:bg-rose-950/70 dark:text-rose-300' },
  debit_note: { ar: 'إشعار مدين', en: 'Debit Note', prefix: 'DN', color: 'bg-orange-100 text-orange-800 dark:bg-orange-950/70 dark:text-orange-300' },
};

export const PAYMENT_METHODS = {
  cash: { ar: 'نقدي (كاش)', en: 'Cash' },
  card: { ar: 'شبكة / مدى', en: 'Card / Mada' },
  transfer: { ar: 'تحويل بنكي', en: 'Bank Transfer' },
  credit: { ar: 'آجل / ذمم', en: 'Credit / Receivable' },
};

export const INVOICE_STATUS = {
  paid: { ar: 'مدفوعة', en: 'Paid', badge: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/70 dark:text-emerald-300' },
  partial: { ar: 'مدفوعة جزئياً', en: 'Partially Paid', badge: 'bg-sky-100 text-sky-700 dark:bg-sky-950/70 dark:text-sky-300' },
  credit: { ar: 'آجلة (ذمم)', en: 'On Credit', badge: 'bg-amber-100 text-amber-800 dark:bg-amber-950/70 dark:text-amber-300' },
  overdue: { ar: 'متأخرة السداد', en: 'Overdue', badge: 'bg-rose-100 text-rose-700 dark:bg-rose-950/70 dark:text-rose-300' },
  draft: { ar: 'مسودة / عرض', en: 'Draft / Quote', badge: 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300' },
  partially_returned: { ar: 'مرتجع جزئياً', en: 'Partially Returned', badge: 'bg-amber-100 text-amber-800 dark:bg-amber-950/70 dark:text-amber-300' },
  returned: { ar: 'مرتجع بالكامل', en: 'Fully Returned', badge: 'bg-rose-100 text-rose-800 dark:bg-rose-950/70 dark:text-rose-300' },
};

export const ROLES = {
  admin: {
    ar: 'مدير عام (كامل الصلاحيات)',
    en: 'General Manager (Full Access)',
    shortAr: 'مدير عام',
    shortEn: 'Admin',
    permissions: ['dashboard', 'pos', 'invoices', 'returns', 'inventory', 'parties', 'printer', 'reports', 'team', 'ai', 'settings'],
  },
  accountant: {
    ar: 'محاسب مالي وضريبي',
    en: 'Financial & Tax Accountant',
    shortAr: 'محاسب',
    shortEn: 'Accountant',
    permissions: ['dashboard', 'invoices', 'returns', 'inventory', 'parties', 'printer', 'reports', 'ai'],
  },
  cashier: {
    ar: 'كاشير / نقطة بيع',
    en: 'POS Cashier / Sales',
    shortAr: 'كاشير',
    shortEn: 'Cashier',
    permissions: ['dashboard', 'pos', 'invoices', 'returns', 'printer'],
  },
};

export const UI_TEXT = {
  ar: {
    appName: 'فاتورة برو',
    appSub: 'Fatora Pro ERP',
    nav: {
      dashboard: 'لوحة التحكم',
      pos: 'نقطة البيع POS',
      invoices: 'الفواتير والمستندات',
      returns: 'المرتجعات والإشعارات الدائنة',
      inventory: 'المخزون والفروع',
      parties: 'العملاء والمشتريات',
      printer: 'استوديو الطباعة',
      reports: 'التقارير والضريبة',
      team: 'الموظفون والسجل',
      ai: 'الذكاء الاصطناعي',
      settings: 'الإعدادات والمزامنة',
    },
    mobileNav: {
      dashboard: 'الرئيسية',
      pos: 'الكاشير',
      invoices: 'الفواتير',
      returns: 'المرتجعات',
      printer: 'الطباعة',
      ai: 'الذكاء',
    },
    status: {
      offline: 'وضع بدون إنترنت — جميع البيانات محفوظة محلياً في IndexedDB وستُزامن تلقائياً عند العودة',
      synced: 'متزامن',
      syncing: 'جاري المزامنة...',
      demoAi: 'AI تجريبي ذكي',
      liveAi: 'Gemini AI متصل',
      install: 'تثبيت التطبيق',
    },
  },
  en: {
    appName: 'Fatora Pro',
    appSub: 'Enterprise Cloud ERP',
    nav: {
      dashboard: 'Dashboard',
      pos: 'POS Terminal',
      invoices: 'Invoices & Docs',
      returns: 'Returns & Credit Notes',
      inventory: 'Branches & Stock',
      parties: 'CRM & Expenses',
      printer: 'Print Studio',
      reports: 'Tax & Reports',
      team: 'RBAC & Audit',
      ai: 'AI CFO Suite',
      settings: 'Settings & Sync',
    },
    mobileNav: {
      dashboard: 'Home',
      pos: 'POS',
      invoices: 'Invoices',
      returns: 'Returns',
      printer: 'Print',
      ai: 'AI CFO',
    },
    status: {
      offline: 'Offline Mode — All data safely stored in IndexedDB & auto-syncs upon reconnect',
      synced: 'Synced',
      syncing: 'Syncing...',
      demoAi: 'Smart Demo AI',
      liveAi: 'Gemini AI Live',
      install: 'Install App',
    },
  },
};
