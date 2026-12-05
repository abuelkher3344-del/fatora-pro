import Dexie from 'dexie';

export const db = new Dexie('FatoraProEnterpriseDB');

db.version(1).stores({
  invoices: 'id, number, type, status, branchId, customerId, date, dueDate, paymentMethod, updatedAt',
  products: 'id, sku, barcode, nameAr, nameEn, category, updatedAt',
  customers: 'id, name, phone, vatNumber, updatedAt',
  suppliers: 'id, name, phone, vatNumber, updatedAt',
  expenses: 'id, date, supplierName, category, branchId, updatedAt',
  vouchers: 'id, type, partyType, partyId, date, updatedAt',
  branches: 'id, nameAr, isMain, updatedAt',
  stockTransfers: 'id, date, fromBranchId, toBranchId, productId',
  users: 'id, email, role, branchId, active',
  auditLogs: '++id, timestamp, userId, action, entity',
  kvStore: 'key, updatedAt',
});

export const COMPANY_LS_KEY = 'fp_company_profile_v2';
export const PRINTER_LS_KEY = 'fp_printer_settings_v2';
export const CLEAN_MIGRATION_KEY = 'fp_clean_slate_v2';

// Clean default company profile — zero fake hardcoded business names!
export const DEFAULT_COMPANY = {
  nameAr: '',
  nameEn: '',
  vatNumber: '',
  crNumber: '',
  phone: '',
  email: '',
  addressAr: '',
  addressEn: '',
  iban: '',
  bankName: '',
  defaultCurrency: 'SAR',
  defaultVatRate: 15,
  logoDataUrl: '',
  stampDataUrl: '',
  signatureDataUrl: '',
  footerAr: 'شكراً لتعاملكم معنا',
  footerEn: 'Thank you for your business!',
  customFooterNotes: '',
};

export const DEFAULT_PRINTER = {
  paperSize: 'A4', // A4 | A5 | 80mm | 58mm
  connectionMode: 'system', // system | bluetooth | usb
  fontSize: 13,
  showLogo: true,
  showBarcode: true,
  showQR: true,
  showStamp: true,
  showSignature: true,
  autoCopies: 1,
  silentQuickPrint: false,
  footerAr: 'شكراً لتعاملكم معنا',
  footerEn: 'Thank you for your business!',
  customFooterNotes: '',
};

export const DEFAULT_SYNC = {
  syncCode: `FATORA-${Math.random().toString(36).slice(2, 6).toUpperCase()}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`,
  provider: 'local_channel',
  cloudUrl: '',
  cloudKey: '',
  autoSync: true,
  lastSyncedAt: null,
};

export function readCompanyFromLocalStorage() {
  try {
    const raw = localStorage.getItem(COMPANY_LS_KEY);
    if (!raw) return null;
    return { ...DEFAULT_COMPANY, ...JSON.parse(raw) };
  } catch {
    return null;
  }
}

export function saveCompanyToLocalStorage(companyObj) {
  try {
    localStorage.setItem(COMPANY_LS_KEY, JSON.stringify(companyObj));
  } catch {}
}

export function readPrinterFromLocalStorage() {
  try {
    const raw = localStorage.getItem(PRINTER_LS_KEY);
    if (!raw) return null;
    return { ...DEFAULT_PRINTER, ...JSON.parse(raw) };
  } catch {
    return null;
  }
}

export function savePrinterToLocalStorage(printerObj) {
  try {
    localStorage.setItem(PRINTER_LS_KEY, JSON.stringify(printerObj));
  } catch {}
}

/**
 * Initializes a 100% Clean Slate database for real business use.
 * Zero fake companies, zero dummy invoices, zero fake products or demo customers.
 */
export async function initCleanDatabase() {
  const nowIso = new Date().toISOString();

  // If upgrading from older v1 demo-seeded DB (never customized by user), wipe fake demo rows cleanly once
  if (!localStorage.getItem(CLEAN_MIGRATION_KEY)) {
    const existingComp = (await db.kvStore.get('company'))?.value;
    if (existingComp?.nameAr === 'شركة آفاق التجارة المتقدمة المحدودة') {
      await clearAllBusinessData(true);
    }
    localStorage.setItem(CLEAN_MIGRATION_KEY, '1');
  }

  const branchCount = await db.branches.count();
  if (branchCount === 0) {
    await db.branches.put({
      id: 'br-main',
      nameAr: 'الفرع الرئيسي',
      nameEn: 'Main Branch',
      city: '',
      address: '',
      phone: '',
      isMain: true,
      updatedAt: nowIso,
    });
  }

  const userCount = await db.users.count();
  if (userCount === 0) {
    await db.users.put({
      id: 'u-admin',
      name: 'المدير العام',
      email: '',
      role: 'admin',
      branchId: 'br-main',
      active: true,
    });
  }

  const custCount = await db.customers.count();
  if (custCount === 0) {
    await db.customers.put({
      id: 'c-walkin',
      code: 'CUST-0000',
      name: 'عميل نقدي',
      phone: '',
      email: '',
      vatNumber: '',
      address: '',
      postalCode: '',
      balance: 0,
      updatedAt: nowIso,
    });
  }

  // Ensure kvStore syncs with localStorage company & printer settings
  const lsComp = readCompanyFromLocalStorage();
  const dbComp = (await db.kvStore.get('company'))?.value;
  if (lsComp) {
    await db.kvStore.put({ key: 'company', value: lsComp, updatedAt: nowIso });
  } else if (!dbComp) {
    await db.kvStore.put({ key: 'company', value: DEFAULT_COMPANY, updatedAt: nowIso });
    saveCompanyToLocalStorage(DEFAULT_COMPANY);
  }

  const lsPrint = readPrinterFromLocalStorage();
  const dbPrint = (await db.kvStore.get('printer'))?.value;
  if (lsPrint) {
    await db.kvStore.put({ key: 'printer', value: lsPrint, updatedAt: nowIso });
  } else if (!dbPrint) {
    await db.kvStore.put({ key: 'printer', value: DEFAULT_PRINTER, updatedAt: nowIso });
    savePrinterToLocalStorage(DEFAULT_PRINTER);
  }

  const dbSync = await db.kvStore.get('sync');
  if (!dbSync) {
    await db.kvStore.put({ key: 'sync', value: DEFAULT_SYNC, updatedAt: nowIso });
  }
}

/**
 * Wipes all transactional records back to a clean slate.
 * Optionally preserves the user's configured Company Identity unless resetCompany=true.
 */
export async function clearAllBusinessData(resetCompany = false) {
  const nowIso = new Date().toISOString();
  await Promise.all([
    db.invoices.clear(),
    db.products.clear(),
    db.customers.clear(),
    db.suppliers.clear(),
    db.expenses.clear(),
    db.vouchers.clear(),
    db.branches.clear(),
    db.stockTransfers.clear(),
    db.users.clear(),
    db.auditLogs.clear(),
  ]);

  await db.branches.put({
    id: 'br-main',
    nameAr: 'الفرع الرئيسي',
    nameEn: 'Main Branch',
    city: '',
    address: '',
    phone: '',
    isMain: true,
    updatedAt: nowIso,
  });

  await db.users.put({
    id: 'u-admin',
    name: 'المدير العام',
    email: '',
    role: 'admin',
    branchId: 'br-main',
    active: true,
  });

  await db.customers.put({
    id: 'c-walkin',
    code: 'CUST-0000',
    name: 'عميل نقدي',
    phone: '',
    email: '',
    vatNumber: '',
    address: '',
    postalCode: '',
    balance: 0,
    updatedAt: nowIso,
  });

  if (resetCompany) {
    await db.kvStore.put({ key: 'company', value: DEFAULT_COMPANY, updatedAt: nowIso });
    saveCompanyToLocalStorage(DEFAULT_COMPANY);
  }
}

/**
 * OPTIONAL: Triggered ONLY when the user explicitly clicks "تحميل بيانات تجريبية للمعاينة" in Settings.
 */
export async function loadOptionalDemoData() {
  const now = new Date();
  const daysAgo = (n) => new Date(now.getTime() - n * 86400000).toISOString();
  const daysAhead = (n) => new Date(now.getTime() + n * 86400000).toISOString();

  await db.branches.bulkPut([
    { id: 'br-main', nameAr: 'الفرع الرئيسي', nameEn: 'Main Branch', city: 'الرياض', address: 'طريق الملك فهد', phone: '011-000-0000', isMain: true, updatedAt: daysAgo(10) },
    { id: 'br-2', nameAr: 'الفرع الثاني (معاينة)', nameEn: 'Branch 2 (Demo)', city: 'جدة', address: 'شارع التحلية', phone: '012-000-0000', isMain: false, updatedAt: daysAgo(5) },
  ]);

  await db.users.bulkPut([
    { id: 'u-admin', name: 'المدير العام', email: 'admin@example.com', role: 'admin', branchId: 'br-main', active: true },
    { id: 'u-acc', name: 'المحاسب المالي', email: 'accountant@example.com', role: 'accountant', branchId: 'br-main', active: true },
    { id: 'u-cashier', name: 'كاشير الفرع', email: 'cashier@example.com', role: 'cashier', branchId: 'br-main', active: true },
  ]);

  await db.products.bulkPut([
    { id: 'demo-p1', sku: 'PRD-101', barcode: '6281000001012', nameAr: 'منتج تجريبي 1 — جهاز نقطة بيع', nameEn: 'Demo Item 1 — POS Device', category: 'أجهزة', unit: 'جهاز', price: 420, cost: 260, wholesalePrice: 380, taxRate: 15, minStock: 5, location: 'رف A-01', notes: '', stockByBranch: { 'br-main': 18, 'br-2': 8 }, updatedAt: daysAgo(3) },
    { id: 'demo-p2', sku: 'PRD-102', barcode: '6281000001029', nameAr: 'منتج تجريبي 2 — قارئ باركود', nameEn: 'Demo Item 2 — Barcode Scanner', category: 'أجهزة', unit: 'حبة', price: 245, cost: 140, wholesalePrice: 215, taxRate: 15, minStock: 5, location: 'رف A-02', notes: '', stockByBranch: { 'br-main': 24, 'br-2': 12 }, updatedAt: daysAgo(2) },
    { id: 'demo-p3', sku: 'PRD-103', barcode: '6281000001036', nameAr: 'منتج تجريبي 3 — رولات ورق حراري', nameEn: 'Demo Item 3 — Thermal Paper Box', category: 'مستلزمات', unit: 'كرتون', price: 135, cost: 80, wholesalePrice: 115, taxRate: 15, minStock: 10, location: 'رف B-04', notes: '', stockByBranch: { 'br-main': 5, 'br-2': 15 }, updatedAt: daysAgo(1) },
    { id: 'demo-p4', sku: 'SRV-104', barcode: '6281000001043', nameAr: 'خدمة تجريبية — تركيب وإعداد', nameEn: 'Demo Service — Setup & Training', category: 'خدمات', unit: 'خدمة', price: 650, cost: 150, wholesalePrice: 550, taxRate: 15, minStock: 0, location: '', notes: '', stockByBranch: { 'br-main': 999, 'br-2': 999 }, updatedAt: daysAgo(4) },
  ]);

  await db.customers.bulkPut([
    { id: 'c-walkin', code: 'CUST-0000', name: 'عميل نقدي', phone: '', email: '', vatNumber: '', address: '', postalCode: '', balance: 0, updatedAt: daysAgo(10) },
    { id: 'demo-c1', code: 'CUST-0001', name: 'عميل تجريبي — مؤسسة النور', phone: '+966501112233', email: 'client1@example.com', vatNumber: '310000000100003', address: 'الرياض، حي العليا، طريق الملك فهد', postalCode: '12214', balance: 1150, updatedAt: daysAgo(2) },
    { id: 'demo-c2', code: 'CUST-0002', name: 'عميل تجريبي — متجر الأفق', phone: '+966554443322', email: 'client2@example.com', vatNumber: '310000000200003', address: 'جدة، حي الروضة، شارع الأمير سلطان', postalCode: '23435', balance: 0, updatedAt: daysAgo(1) },
  ]);

  await db.suppliers.bulkPut([
    { id: 'demo-s1', code: 'SUP-0001', name: 'مورد تجريبي — التوريدات السريعة', phone: '+966110000000', email: 'vendor@example.com', vatNumber: '300000000100003', address: 'الدمام، المنطقة الصناعية', postalCode: '32211', balance: 0, updatedAt: daysAgo(5) },
  ]);

  await db.invoices.bulkPut([
    {
      id: 'demo-inv-1',
      number: 'INV-2026-1001',
      type: 'tax_invoice',
      status: 'paid',
      branchId: 'br-main',
      customerId: 'demo-c2',
      customerName: 'عميل تجريبي — متجر الأفق',
      customerPhone: '+966554443322',
      customerVat: '310000000200003',
      date: daysAgo(1),
      dueDate: daysAgo(1),
      currency: 'SAR',
      vatRate: 15,
      paymentMethod: 'card',
      discountTotal: 0,
      subtotal: 1085,
      vatAmount: 162.75,
      total: 1247.75,
      paidAmount: 1247.75,
      createdBy: 'المدير العام',
      notes: 'فاتورة معاينة تجريبية',
      items: [
        { productId: 'demo-p1', nameAr: 'منتج تجريبي 1 — جهاز نقطة بيع', nameEn: 'Demo Item 1 — POS Device', qty: 2, price: 420, discount: 0 },
        { productId: 'demo-p2', nameAr: 'منتج تجريبي 2 — قارئ باركود', nameEn: 'Demo Item 2 — Barcode Scanner', qty: 1, price: 245, discount: 0 },
      ],
      updatedAt: daysAgo(1),
    },
    {
      id: 'demo-inv-2',
      number: 'QT-2026-1002',
      type: 'quotation',
      status: 'draft',
      branchId: 'br-main',
      customerId: 'demo-c1',
      customerName: 'عميل تجريبي — مؤسسة النور',
      customerPhone: '+966501112233',
      customerVat: '310000000100003',
      date: daysAgo(0),
      dueDate: daysAhead(14),
      currency: 'SAR',
      vatRate: 15,
      paymentMethod: 'transfer',
      discountTotal: 0,
      subtotal: 1000,
      vatAmount: 150,
      total: 1150,
      paidAmount: 0,
      createdBy: 'المدير العام',
      notes: 'عرض سعر تجريبي قابل للتحويل لفاتورة ضريبية',
      items: [
        { productId: 'demo-p4', nameAr: 'خدمة تجريبية — تركيب وإعداد', nameEn: 'Demo Service — Setup', qty: 1, price: 650, discount: 0 },
        { productId: 'demo-p3', nameAr: 'منتج تجريبي 3 — رولات ورق حراري', nameEn: 'Demo Paper Box', qty: 2, price: 175, discount: 0 },
      ],
      updatedAt: daysAgo(0),
    },
  ]);

  await db.expenses.bulkPut([
    { id: 'demo-exp-1', date: daysAgo(2), supplierName: 'مورد تجريبي — التوريدات السريعة', category: 'مشتريات مخزون', subtotal: 600, vatAmount: 90, total: 690, branchId: 'br-main', notes: 'مصروف معاينة تجريبي', updatedAt: daysAgo(2) },
  ]);

  await db.auditLogs.add({
    timestamp: now.toISOString(),
    userId: 'u-admin',
    userName: 'المدير العام',
    role: 'admin',
    action: 'LOAD_DEMO_DATA',
    entity: 'system',
    details: 'تحميل بيانات تجريبية اختيارية للمعاينة',
  });
}
