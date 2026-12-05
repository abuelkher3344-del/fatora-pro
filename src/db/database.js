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

export const DEFAULT_COMPANY = {
  nameAr: 'شركة آفاق التجارة المتقدمة المحدودة',
  nameEn: 'Afaq Advanced Trading LLC',
  vatNumber: '310482915600003',
  crNumber: '1010847291',
  phone: '+966 55 123 4567',
  email: 'billing@afaq-trading.sa',
  addressAr: 'طريق الملك فهد، حي العليا، الرياض، المملكة العربية السعودية',
  addressEn: 'King Fahd Rd, Olaya District, Riyadh, Saudi Arabia',
  iban: 'SA44 8000 0215 6080 1942 7531',
  bankName: 'مصرف الراجحي — Al Rajhi Bank',
  defaultCurrency: 'SAR',
  defaultVatRate: 15,
  logoDataUrl: '',
  stampDataUrl: '',
  signatureDataUrl: '',
};

export const DEFAULT_PRINTER = {
  paperSize: '80mm', // 80mm | 58mm | A4 | A5
  connectionMode: 'system', // system | bluetooth | usb
  fontSize: 13,
  showLogo: true,
  showBarcode: true,
  showQR: true,
  showStamp: true,
  showSignature: true,
  autoCopies: 1,
  silentQuickPrint: false,
  footerAr: 'شكراً لتسوقكم معنا — البضاعة المباعة تُرد وتُستبدل خلال 14 يوماً وفق الشروط',
  footerEn: 'Thank you for your business! Returns accepted within 14 days with receipt.',
};

export const DEFAULT_SYNC = {
  syncCode: `FATORA-${Math.random().toString(36).slice(2, 6).toUpperCase()}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`,
  provider: 'local_channel', // local_channel | firebase | supabase
  cloudUrl: '',
  cloudKey: '',
  autoSync: true,
  lastSyncedAt: null,
};

export async function seedDatabaseIfEmpty() {
  const existingBranches = await db.branches.count();
  if (existingBranches > 0) return;

  const now = new Date();
  const daysAgo = (n) => new Date(now.getTime() - n * 86400000).toISOString();
  const daysAhead = (n) => new Date(now.getTime() + n * 86400000).toISOString();

  await db.branches.bulkPut([
    { id: 'br-main', nameAr: 'الفرع الرئيسي — الرياض', nameEn: 'Main Branch — Riyadh', city: 'الرياض', address: 'طريق الملك فهد', phone: '011-452-8800', isMain: true, updatedAt: daysAgo(30) },
    { id: 'br-jeddah', nameAr: 'فرع جدة التجاري', nameEn: 'Jeddah Commercial Branch', city: 'جدة', address: 'شارع التحلية', phone: '012-664-9900', isMain: false, updatedAt: daysAgo(25) },
    { id: 'br-wh', nameAr: 'المستودع المركزي', nameEn: 'Central Warehouse', city: 'الرياض', address: 'المدينة الصناعية الثانية', phone: '011-265-3300', isMain: false, updatedAt: daysAgo(25) },
  ]);

  await db.users.bulkPut([
    { id: 'u-admin', name: 'خالد المنصور', email: 'khalid@afaq-trading.sa', role: 'admin', branchId: 'br-main', active: true },
    { id: 'u-acc', name: 'سارة العتيبي', email: 'sara@afaq-trading.sa', role: 'accountant', branchId: 'br-main', active: true },
    { id: 'u-cashier', name: 'عمر الحربي', email: 'omar@afaq-trading.sa', role: 'cashier', branchId: 'br-jeddah', active: true },
  ]);

  await db.products.bulkPut([
    { id: 'p-1', sku: 'POS-8001', barcode: '6281000001012', nameAr: 'طابعة فواتير حرارية 80mm بلوتوث + USB', nameEn: '80mm Bluetooth/USB Thermal Receipt Printer', category: 'أجهزة نقاط البيع', price: 420, cost: 260, stockByBranch: { 'br-main': 18, 'br-jeddah': 9, 'br-wh': 45 }, updatedAt: daysAgo(5) },
    { id: 'p-2', sku: 'SCN-2020', barcode: '6281000001029', nameAr: 'قارئ باركود ليزر لاسلكي 2D', nameEn: '2D Wireless Laser Barcode Scanner', category: 'أجهزة نقاط البيع', price: 245, cost: 140, stockByBranch: { 'br-main': 24, 'br-jeddah': 12, 'br-wh': 60 }, updatedAt: daysAgo(4) },
    { id: 'p-3', sku: 'PAP-8050', barcode: '6281000001036', nameAr: 'كرتون ورق حراري 80mm (50 رول)', nameEn: '80mm Thermal Paper Roll Box (50 pcs)', category: 'مستلزمات', price: 135, cost: 82, stockByBranch: { 'br-main': 4, 'br-jeddah': 15, 'br-wh': 110 }, updatedAt: daysAgo(3) },
    { id: 'p-4', sku: 'SRV-ERP1', barcode: '6281000001043', nameAr: 'باقة تركيب وتدريب نظام الكاشير', nameEn: 'POS Setup & Staff Training Package', category: 'خدمات', price: 850, cost: 200, stockByBranch: { 'br-main': 999, 'br-jeddah': 999, 'br-wh': 999 }, updatedAt: daysAgo(10) },
    { id: 'p-5', sku: 'DRW-410', barcode: '6281000001050', nameAr: 'درج كاشير فولاذي 5 خانات', nameEn: 'Heavy-Duty 5-Bill Cash Drawer', category: 'أجهزة نقاط البيع', price: 290, cost: 175, stockByBranch: { 'br-main': 11, 'br-jeddah': 3, 'br-wh': 28 }, updatedAt: daysAgo(6) },
    { id: 'p-6', sku: 'TAB-POS9', barcode: '6281000001067', nameAr: 'حامل تابلت كاشير دوّار ألمنيوم', nameEn: 'Aluminum Swivel POS Tablet Stand', category: 'إكسسوارات', price: 185, cost: 95, stockByBranch: { 'br-main': 16, 'br-jeddah': 8, 'br-wh': 34 }, updatedAt: daysAgo(2) },
    { id: 'p-7', sku: 'NET-RTR5', barcode: '6281000001074', nameAr: 'راوتر 5G للمتاجر والمكاتب', nameEn: 'Enterprise 5G Store Router', category: 'شبكات', price: 680, cost: 470, stockByBranch: { 'br-main': 7, 'br-jeddah': 5, 'br-wh': 20 }, updatedAt: daysAgo(7) },
    { id: 'p-8', sku: 'CLD-PRO1', barcode: '6281000001081', nameAr: 'اشتراك صيانة ودعم فني سنوي', nameEn: 'Annual Maintenance & Support Plan', category: 'خدمات', price: 1200, cost: 300, stockByBranch: { 'br-main': 999, 'br-jeddah': 999, 'br-wh': 999 }, updatedAt: daysAgo(12) },
  ]);

  await db.customers.bulkPut([
    { id: 'c-walkin', name: 'عميل نقدي (كاشير)', phone: '', email: '', vatNumber: '', balance: 0, updatedAt: daysAgo(30) },
    { id: 'c-1', name: 'مؤسسة النخبة للتجزئة', phone: '+966501112233', email: 'finance@elite-retail.sa', vatNumber: '310998877600003', balance: 4830, updatedAt: daysAgo(2) },
    { id: 'c-2', name: 'سلسلة مقاهي مذاق القهوة', phone: '+966554443322', email: 'ap@mazaq-coffee.sa', vatNumber: '311223344500003', balance: 0, updatedAt: daysAgo(1) },
    { id: 'c-3', name: 'شركة الرواد للتموين الغذائي', phone: '+966549998877', email: 'acc@ruwad-foods.sa', vatNumber: '310776655400003', balance: 2990, updatedAt: daysAgo(18) },
  ]);

  await db.suppliers.bulkPut([
    { id: 's-1', name: 'شركة التقنية الحديثة للتوريد', phone: '+966114445566', email: 'sales@moderntech.sa', vatNumber: '300112233400003', balance: 3450, updatedAt: daysAgo(5) },
    { id: 's-2', name: 'مصنع الورق الخليجي', phone: '+966126667788', email: 'orders@gulfpaper.sa', vatNumber: '300998877100003', balance: 0, updatedAt: daysAgo(9) },
    { id: 's-3', name: 'مؤسسة سحاب للخدمات السحابية', phone: '+966530001122', email: 'billing@sahabcloud.sa', vatNumber: '310554433200003', balance: 1150, updatedAt: daysAgo(3) },
  ]);

  await db.invoices.bulkPut([
    {
      id: 'inv-1001',
      number: 'INV-2026-1001',
      type: 'tax_invoice',
      status: 'paid',
      branchId: 'br-main',
      customerId: 'c-2',
      customerName: 'سلسلة مقاهي مذاق القهوة',
      customerPhone: '+966554443322',
      customerVat: '311223344500003',
      date: daysAgo(1),
      dueDate: daysAgo(1),
      currency: 'SAR',
      vatRate: 15,
      paymentMethod: 'card',
      discountTotal: 100,
      subtotal: 2980,
      vatAmount: 447,
      total: 3427,
      paidAmount: 3427,
      createdBy: 'خالد المنصور',
      notes: 'تجهيز فرع القهوة الجديد — شامل التوصيل والتركيب',
      items: [
        { productId: 'p-1', nameAr: 'طابعة فواتير حرارية 80mm بلوتوث + USB', nameEn: '80mm Thermal Printer', qty: 3, price: 420, discount: 0 },
        { productId: 'p-2', nameAr: 'قارئ باركود ليزر لاسلكي 2D', nameEn: '2D Barcode Scanner', qty: 2, price: 245, discount: 0 },
        { productId: 'p-4', nameAr: 'باقة تركيب وتدريب نظام الكاشير', nameEn: 'POS Setup & Training', qty: 1, price: 850, discount: 0 },
        { productId: 'p-5', nameAr: 'درج كاشير فولاذي 5 خانات', nameEn: 'Cash Drawer', qty: 2, price: 290, discount: 100 },
      ],
      updatedAt: daysAgo(1),
    },
    {
      id: 'inv-1002',
      number: 'INV-2026-1002',
      type: 'tax_invoice',
      status: 'overdue',
      branchId: 'br-main',
      customerId: 'c-1',
      customerName: 'مؤسسة النخبة للتجزئة',
      customerPhone: '+966501112233',
      customerVat: '310998877600003',
      date: daysAgo(21),
      dueDate: daysAgo(7),
      currency: 'SAR',
      vatRate: 15,
      paymentMethod: 'credit',
      discountTotal: 0,
      subtotal: 4200,
      vatAmount: 630,
      total: 4830,
      paidAmount: 0,
      createdBy: 'سارة العتيبي',
      notes: 'فاتورة آجلة 14 يوماً — توريد أجهزة نقاط البيع',
      items: [
        { productId: 'p-1', nameAr: 'طابعة فواتير حرارية 80mm بلوتوث + USB', nameEn: '80mm Thermal Printer', qty: 5, price: 420, discount: 0 },
        { productId: 'p-7', nameAr: 'راوتر 5G للمتاجر والمكاتب', nameEn: 'Enterprise 5G Router', qty: 2, price: 680, discount: 0 },
        { productId: 'p-6', nameAr: 'حامل تابلت كاشير دوّار ألمنيوم', nameEn: 'POS Tablet Stand', qty: 4, price: 185, discount: 0 },
      ],
      updatedAt: daysAgo(21),
    },
    {
      id: 'inv-1003',
      number: 'POS-2026-1003',
      type: 'simplified_invoice',
      status: 'paid',
      branchId: 'br-jeddah',
      customerId: 'c-walkin',
      customerName: 'عميل نقدي (كاشير)',
      customerPhone: '',
      customerVat: '',
      date: daysAgo(0),
      dueDate: daysAgo(0),
      currency: 'SAR',
      vatRate: 15,
      paymentMethod: 'cash',
      discountTotal: 0,
      subtotal: 690,
      vatAmount: 103.5,
      total: 793.5,
      paidAmount: 793.5,
      createdBy: 'عمر الحربي',
      notes: 'مبيعات كاشير سريعة',
      items: [
        { productId: 'p-1', nameAr: 'طابعة فواتير حرارية 80mm بلوتوث + USB', nameEn: '80mm Thermal Printer', qty: 1, price: 420, discount: 0 },
        { productId: 'p-3', nameAr: 'كرتون ورق حراري 80mm (50 رول)', nameEn: 'Thermal Paper Box', qty: 2, price: 135, discount: 0 },
      ],
      updatedAt: daysAgo(0),
    },
    {
      id: 'inv-1004',
      number: 'QT-2026-1004',
      type: 'quotation',
      status: 'draft',
      branchId: 'br-main',
      customerId: 'c-3',
      customerName: 'شركة الرواد للتموين الغذائي',
      customerPhone: '+966549998877',
      customerVat: '310776655400003',
      date: daysAgo(2),
      dueDate: daysAhead(12),
      currency: 'SAR',
      vatRate: 15,
      paymentMethod: 'transfer',
      discountTotal: 0,
      subtotal: 2600,
      vatAmount: 390,
      total: 2990,
      paidAmount: 0,
      createdBy: 'خالد المنصور',
      notes: 'عرض سعر لتوريد 3 نقاط بيع مع اشتراك الدعم السنوي — صالح لمدة 14 يوماً',
      items: [
        { productId: 'p-8', nameAr: 'اشتراك صيانة ودعم فني سنوي', nameEn: 'Annual Maintenance Plan', qty: 1, price: 1200, discount: 0 },
        { productId: 'p-1', nameAr: 'طابعة فواتير حرارية 80mm بلوتوث + USB', nameEn: '80mm Thermal Printer', qty: 2, price: 420, discount: 0 },
        { productId: 'p-5', nameAr: 'درج كاشير فولاذي 5 خانات', nameEn: 'Cash Drawer', qty: 2, price: 280, discount: 0 },
      ],
      updatedAt: daysAgo(2),
    },
    {
      id: 'inv-1005',
      number: 'INV-2026-1005',
      type: 'tax_invoice',
      status: 'overdue',
      branchId: 'br-main',
      customerId: 'c-3',
      customerName: 'شركة الرواد للتموين الغذائي',
      customerPhone: '+966549998877',
      customerVat: '310776655400003',
      date: daysAgo(18),
      dueDate: daysAgo(4),
      currency: 'SAR',
      vatRate: 15,
      paymentMethod: 'credit',
      discountTotal: 0,
      subtotal: 2600,
      vatAmount: 390,
      total: 2990,
      paidAmount: 0,
      createdBy: 'سارة العتيبي',
      notes: 'دفعة توريد المستودع الشرقي',
      items: [
        { productId: 'p-7', nameAr: 'راوتر 5G للمتاجر والمكاتب', nameEn: 'Enterprise 5G Router', qty: 2, price: 680, discount: 0 },
        { productId: 'p-8', nameAr: 'اشتراك صيانة ودعم فني سنوي', nameEn: 'Annual Maintenance Plan', qty: 1, price: 1240, discount: 0 },
      ],
      updatedAt: daysAgo(18),
    },
  ]);

  await db.expenses.bulkPut([
    { id: 'exp-1', date: daysAgo(5), supplierName: 'شركة التقنية الحديثة للتوريد', category: 'مشتريات مخزون', subtotal: 3000, vatAmount: 450, total: 3450, branchId: 'br-wh', notes: 'شحنة طابعات حرارية وقارئات باركود', updatedAt: daysAgo(5) },
    { id: 'exp-2', date: daysAgo(9), supplierName: 'مصنع الورق الخليجي', category: 'مشتريات مخزون', subtotal: 1600, vatAmount: 240, total: 1840, branchId: 'br-main', notes: '20 كرتون ورق حراري 80mm', updatedAt: daysAgo(9) },
    { id: 'exp-3', date: daysAgo(3), supplierName: 'مؤسسة سحاب للخدمات السحابية', category: 'اشتراكات وتشغيل', subtotal: 1000, vatAmount: 150, total: 1150, branchId: 'br-main', notes: 'خوادم النسخ الاحتياطي والإنترنت', updatedAt: daysAgo(3) },
  ]);

  await db.vouchers.bulkPut([
    { id: 'v-1', type: 'receipt', partyType: 'customer', partyId: 'c-2', partyName: 'سلسلة مقاهي مذاق القهوة', amount: 3427, method: 'card', date: daysAgo(1), reference: 'INV-2026-1001', notes: 'سداد فاتورة رقم 1001 عبر مدى', updatedAt: daysAgo(1) },
    { id: 'v-2', type: 'payment', partyType: 'supplier', partyId: 's-2', partyName: 'مصنع الورق الخليجي', amount: 1840, method: 'transfer', date: daysAgo(9), reference: 'PO-882', notes: 'تحويل بنكي لتوريد الورق الحراري', updatedAt: daysAgo(9) },
  ]);

  await db.stockTransfers.bulkPut([
    { id: 'tr-1', date: daysAgo(4), fromBranchId: 'br-wh', toBranchId: 'br-main', productId: 'p-1', productName: 'طابعة فواتير حرارية 80mm بلوتوث + USB', qty: 10, userName: 'خالد المنصور', notes: 'تغذية مخزون الفرع الرئيسي' },
  ]);

  await db.auditLogs.bulkAdd([
    { timestamp: daysAgo(1), userId: 'u-admin', userName: 'خالد المنصور', role: 'admin', action: 'CREATE_INVOICE', entity: 'INV-2026-1001', details: 'إصدار فاتورة ضريبية بمبلغ 3,427.00 ر.س مع ZATCA QR' },
    { timestamp: daysAgo(0), userId: 'u-cashier', userName: 'عمر الحربي', role: 'cashier', action: 'POS_SALE', entity: 'POS-2026-1003', details: 'بيع كاشير سريع — فرع جدة بمبلغ 793.50 ر.س' },
    { timestamp: daysAgo(4), userId: 'u-admin', userName: 'خالد المنصور', role: 'admin', action: 'STOCK_TRANSFER', entity: 'tr-1', details: 'نقل 10 وحدات من المستودع المركزي إلى الفرع الرئيسي' },
  ]);

  await db.kvStore.bulkPut([
    { key: 'company', value: DEFAULT_COMPANY, updatedAt: daysAgo(1) },
    { key: 'printer', value: DEFAULT_PRINTER, updatedAt: daysAgo(1) },
    { key: 'sync', value: DEFAULT_SYNC, updatedAt: daysAgo(1) },
  ]);
}
