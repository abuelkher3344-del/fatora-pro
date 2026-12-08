import Dexie from 'dexie';
import { ACTIVE_TENANT_ID, getTenantDbName, tenantKey } from '../utils/tenantManager';
import { DEFAULT_SECURITY_CONFIG, hashPassword } from '../utils/securityLicense';

export const db = new Dexie(getTenantDbName(ACTIVE_TENANT_ID));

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

db.version(2).stores({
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
  syncQueue: '++id, status, createdAt, operation, entityId',
  autoBackups: '++id, createdAt, trigger',
});

export const COMPANY_LS_KEY = tenantKey('fp_company_profile_v2');
export const PRINTER_LS_KEY = tenantKey('fp_printer_settings_v2');
export const CLEAN_MIGRATION_KEY = tenantKey('fp_clean_slate_v2');
export const INVOICE_DRAFT_LS_KEY = tenantKey('fp_invoice_auto_draft_v1');

// Clean default company profile — 100% White-Label, zero hardcoded business names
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
  fontSize: 16, // Enlarged comfortable default font size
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
  syncCode: `FP-${ACTIVE_TENANT_ID.slice(-4)}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`,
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
    const parsed = JSON.parse(raw);
    // Smoothly upgrade legacy tiny fontSize (< 16) to comfortable 16
    if (!parsed.fontSize || Number(parsed.fontSize) < 16) {
      parsed.fontSize = 16;
    }
    return { ...DEFAULT_PRINTER, ...parsed };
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
 * Initializes a 100% Clean Slate, tenant-isolated database for real business use.
 */
export async function initCleanDatabase() {
  const nowIso = new Date().toISOString();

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
    const defaultHash = await hashPassword('1234', ACTIVE_TENANT_ID);
    await db.users.put({
      id: 'u-admin',
      name: 'المدير العام',
      email: '',
      role: 'admin',
      branchId: 'br-main',
      passwordHash: defaultHash,
      active: true,
      updatedAt: nowIso,
    });
  } else {
    // Ensure existing users without passwordHash get a hash derived from their pin or default '1234'
    const existingUsers = await db.users.toArray();
    for (const u of existingUsers) {
      if (!u.passwordHash) {
        const h = await hashPassword(u.pin || '1234', ACTIVE_TENANT_ID);
        await db.users.update(u.id, { passwordHash: h });
      }
    }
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

  const dbSecurity = await db.kvStore.get('security');
  if (!dbSecurity) {
    await db.kvStore.put({
      key: 'security',
      value: { ...DEFAULT_SECURITY_CONFIG, tenantId: ACTIVE_TENANT_ID },
      updatedAt: nowIso,
    });
  }
}

/**
 * Wipes transactional records back to a clean slate while preserving security/license config.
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
    db.auditLogs.clear(),
    db.syncQueue.clear(),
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

  await db.products.bulkPut([
    { id: 'demo-p1', sku: 'PRD-101', barcode: '6281000001012', nameAr: 'منتج تجريبي 1 — جهاز نقطة بيع', nameEn: 'Demo Item 1 — POS Device', category: 'أجهزة', unit: 'جهاز', price: 420, priceIncludesTax: false, priceInclusive: 483, cost: 260, wholesalePrice: 380, taxRate: 15, minStock: 5, location: 'رف A-01', notes: '', stockByBranch: { 'br-main': 18, 'br-2': 8 }, updatedAt: daysAgo(3) },
    { id: 'demo-p2', sku: 'PRD-102', barcode: '6281000001029', nameAr: 'منتج تجريبي 2 — قارئ باركود', nameEn: 'Demo Item 2 — Barcode Scanner', category: 'أجهزة', unit: 'حبة', price: 245, priceIncludesTax: false, priceInclusive: 281.75, cost: 140, wholesalePrice: 215, taxRate: 15, minStock: 5, location: 'رف A-02', notes: '', stockByBranch: { 'br-main': 24, 'br-2': 12 }, updatedAt: daysAgo(2) },
    { id: 'demo-p3', sku: 'PRD-103', barcode: '6281000001036', nameAr: 'منتج تجريبي 3 — رولات ورق حراري', nameEn: 'Demo Item 3 — Thermal Paper Box', category: 'مستلزمات', unit: 'كرتون', price: 135, priceIncludesTax: false, priceInclusive: 155.25, cost: 80, wholesalePrice: 115, taxRate: 15, minStock: 10, location: 'رف B-04', notes: '', stockByBranch: { 'br-main': 5, 'br-2': 15 }, updatedAt: daysAgo(1) },
    { id: 'demo-p4', sku: 'SRV-104', barcode: '6281000001043', nameAr: 'باقة شاملة الضريبة (3000 ر.س شامل)', nameEn: 'Tax-Inclusive Package (3000 SAR)', category: 'خدمات', unit: 'باقة', price: 2608.6957, priceIncludesTax: true, priceInclusive: 3000, cost: 1500, wholesalePrice: 0, taxRate: 15, minStock: 0, location: '', notes: '', stockByBranch: { 'br-main': 999, 'br-2': 999 }, updatedAt: daysAgo(4) },
  ]);

  await db.customers.bulkPut([
    { id: 'c-walkin', code: 'CUST-0000', name: 'عميل نقدي', phone: '', email: '', vatNumber: '', address: '', postalCode: '', balance: 0, updatedAt: daysAgo(10) },
    { id: 'demo-c1', code: 'CUST-0001', name: 'عميل تجريبي — مؤسسة النور', phone: '0501112233', email: 'client1@example.com', vatNumber: '310000000100003', address: 'الرياض، حي العليا، طريق الملك فهد', postalCode: '12214', balance: 1150, updatedAt: daysAgo(2) },
    { id: 'demo-c2', code: 'CUST-0002', name: 'عميل تجريبي — متجر الأفق', phone: '0554443322', email: 'client2@example.com', vatNumber: '310000000200003', address: 'جدة، حي الروضة، شارع الأمير سلطان', postalCode: '23435', balance: 0, updatedAt: daysAgo(1) },
  ]);

  await db.suppliers.bulkPut([
    { id: 'demo-s1', code: 'SUP-0001', name: 'مورد تجريبي — التوريدات السريعة', phone: '0110000000', email: 'vendor@example.com', vatNumber: '300000000100003', address: 'الدمام، المنطقة الصناعية', postalCode: '32211', balance: 0, updatedAt: daysAgo(5) },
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
      customerPhone: '0554443322',
      customerVat: '310000000200003',
      customerAddress: 'جدة، حي الروضة، شارع الأمير سلطان',
      customerPostalCode: '23435',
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
