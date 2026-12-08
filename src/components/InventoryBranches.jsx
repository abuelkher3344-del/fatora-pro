import React, { useState, useMemo } from 'react';
import {
  Boxes,
  Building2,
  ArrowLeftRight,
  Plus,
  PackageCheck,
  Pencil,
  Trash2,
  X,
  Search,
  AlertTriangle,
  MapPin,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { formatMoney } from '../utils/exportUtils';
import DecimalInput from './DecimalInput';
import { extractNetFromInclusive, computeInclusiveFromNet } from '../utils/invoiceMath';
import { parseDecimal } from '../utils/numberInput';

const PRODUCT_UNITS = ['حبة', 'قطعة', 'كرتون', 'علبة', 'كيلو', 'متر', 'لتر', 'جهاز', 'خدمة'];

export default function InventoryBranches() {
  const {
    lang,
    products,
    branches,
    stockTransfers,
    company,
    activeBranchId,
    saveProduct,
    deleteProduct,
    saveBranch,
    transferStock,
  } = useApp();

  const isAr = lang === 'ar';
  const currency = company.defaultCurrency || 'SAR';
  const defaultVat = company.defaultVatRate ?? 15;

  const emptyProdForm = () => ({
    id: '',
    sku: '',
    barcode: '',
    nameAr: '',
    nameEn: '',
    category: 'منتجات عامة',
    unit: 'حبة',
    price: '',
    priceIncludesTax: true,
    cost: '',
    wholesalePrice: '',
    taxRate: String(defaultVat),
    minStock: '5',
    location: '',
    notes: '',
    initialQty: '10',
    stockByBranch: null,
  });

  const [tab, setTab] = useState('products'); // products | branches | transfers
  const [searchQuery, setSearchQuery] = useState('');
  const [prodForm, setProdForm] = useState(emptyProdForm);
  const [branchForm, setBranchForm] = useState({ nameAr: '', nameEn: '', city: '', address: '', phone: '' });
  const [transferForm, setTransferForm] = useState({
    productId: products[0]?.id || '',
    fromBranchId: branches[0]?.id || '',
    toBranchId: branches[1]?.id || branches[0]?.id || '',
    qty: 5,
    notes: '',
  });

  const isEditing = Boolean(prodForm.id);

  // Live net/tax breakdown & profit margin preview in form
  const priceBreakdown = useMemo(() => {
    const raw = parseDecimal(prodForm.price, 0);
    const rate = Math.max(0, parseDecimal(prodForm.taxRate, defaultVat));
    if (raw <= 0) return null;
    if (prodForm.priceIncludesTax) {
      const net = extractNetFromInclusive(raw, rate);
      const vat = Math.max(0, Number((raw - net).toFixed(2)));
      return { inclusive: raw, net, vat };
    }
    const inclusive = computeInclusiveFromNet(raw, rate);
    const vat = Math.max(0, Number((inclusive - raw).toFixed(2)));
    return { inclusive, net: raw, vat };
  }, [prodForm.price, prodForm.priceIncludesTax, prodForm.taxRate, defaultVat]);

  const marginPct = useMemo(() => {
    const p = priceBreakdown ? priceBreakdown.net : parseDecimal(prodForm.price, 0);
    const c = parseDecimal(prodForm.cost, 0);
    if (p <= 0 || c <= 0) return null;
    return (((p - c) / p) * 100).toFixed(1);
  }, [priceBreakdown, prodForm.price, prodForm.cost]);

  const filteredProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return products;
    return products.filter(
      (p) =>
        (p.nameAr || '').toLowerCase().includes(q) ||
        (p.nameEn || '').toLowerCase().includes(q) ||
        (p.sku || '').toLowerCase().includes(q) ||
        (p.barcode || '').toLowerCase().includes(q) ||
        (p.category || '').toLowerCase().includes(q)
    );
  }, [products, searchQuery]);

  // Inventory Summary KPIs
  const invStats = useMemo(() => {
    let totalUnits = 0;
    let totalCostValue = 0;
    let lowCount = 0;
    products.forEach((p) => {
      const activeQty = Number(p.stockByBranch?.[activeBranchId] ?? 0);
      const minTh = Number(p.minStock ?? 5);
      if (activeQty <= minTh && activeQty < 900) lowCount += 1;
      Object.values(p.stockByBranch || {}).forEach((q) => {
        const n = Number(q || 0);
        if (n < 900) {
          totalUnits += n;
          totalCostValue += n * Number(p.cost || p.price || 0);
        }
      });
    });
    return { totalUnits, totalCostValue, lowCount };
  }, [products, activeBranchId]);

  const handleSaveProduct = async (e) => {
    e.preventDefault();
    if (!prodForm.nameAr.trim()) return;
    const stockByBranch = { ...(prodForm.stockByBranch || {}) };
    branches.forEach((b) => {
      if (b.id === activeBranchId) {
        stockByBranch[b.id] = parseDecimal(prodForm.initialQty, 0);
      } else if (stockByBranch[b.id] === undefined) {
        stockByBranch[b.id] = 0;
      }
    });
    const enteredPrice = parseDecimal(prodForm.price, 0);
    const rate = Math.max(0, parseDecimal(prodForm.taxRate, defaultVat));
    const isInc = Boolean(prodForm.priceIncludesTax);
    const netUnitPrice = isInc ? extractNetFromInclusive(enteredPrice, rate) : enteredPrice;
    const inclusiveUnitPrice = isInc ? enteredPrice : computeInclusiveFromNet(enteredPrice, rate);

    await saveProduct({
      id: prodForm.id || undefined,
      sku: prodForm.sku.trim() || `SKU-${String(products.length + 101).padStart(4, '0')}`,
      barcode: prodForm.barcode.trim() || `6281000${Math.floor(100000 + Math.random() * 899999)}`,
      nameAr: prodForm.nameAr.trim(),
      nameEn: prodForm.nameEn.trim() || prodForm.nameAr.trim(),
      category: prodForm.category.trim() || 'عام',
      unit: prodForm.unit || 'حبة',
      price: netUnitPrice,
      priceIncludesTax: isInc,
      priceInclusive: inclusiveUnitPrice,
      cost: parseDecimal(prodForm.cost, 0),
      wholesalePrice: prodForm.wholesalePrice !== '' ? parseDecimal(prodForm.wholesalePrice, 0) : 0,
      taxRate: rate,
      minStock: parseDecimal(prodForm.minStock, 5),
      location: prodForm.location.trim(),
      notes: prodForm.notes.trim(),
      stockByBranch,
    });
    setProdForm(emptyProdForm());
  };

  const handleEditProduct = (p) => {
    const isInc = Boolean(p.priceIncludesTax);
    setProdForm({
      id: p.id,
      sku: p.sku || '',
      barcode: p.barcode || '',
      nameAr: p.nameAr || '',
      nameEn: p.nameEn || '',
      category: p.category || 'منتجات عامة',
      unit: p.unit || 'حبة',
      price: String(isInc ? (p.priceInclusive ?? p.price ?? '') : (p.price ?? '')),
      priceIncludesTax: isInc,
      cost: String(p.cost ?? ''),
      wholesalePrice: p.wholesalePrice ? String(p.wholesalePrice) : '',
      taxRate: String(p.taxRate ?? defaultVat),
      minStock: String(p.minStock ?? 5),
      location: p.location || '',
      notes: p.notes || '',
      initialQty: String(p.stockByBranch?.[activeBranchId] ?? 0),
      stockByBranch: p.stockByBranch || {},
    });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleAddBranch = async (e) => {
    e.preventDefault();
    if (!branchForm.nameAr.trim()) return;
    await saveBranch({ ...branchForm, nameEn: branchForm.nameEn || branchForm.nameAr });
    setBranchForm({ nameAr: '', nameEn: '', city: '', address: '', phone: '' });
  };

  const handleTransfer = async (e) => {
    e.preventDefault();
    const ok = await transferStock({
      productId: transferForm.productId || products[0]?.id,
      fromBranchId: transferForm.fromBranchId,
      toBranchId: transferForm.toBranchId,
      qty: parseDecimal(transferForm.qty, 0),
      notes: transferForm.notes,
    });
    if (ok) setTransferForm((prev) => ({ ...prev, qty: '5', notes: '' }));
  };

  const getBranchName = (id) => {
    const b = branches.find((br) => br.id === id);
    return b ? (isAr ? b.nameAr : b.nameEn || b.nameAr) : id;
  };

  return (
    <div className="space-y-6 animate-slide-up">
      <div>
        <h1 className="text-2xl font-black text-slate-900 dark:text-white flex items-center gap-2.5">
          <span className="w-10 h-10 rounded-2xl bg-gradient-to-br from-indigo-600 to-teal-600 text-white flex items-center justify-center shadow-md">
            <Boxes className="w-5 h-5" />
          </span>
          {isAr ? 'المخزون وتعدد الفروع والمستودعات' : 'Multi-Branch & Multi-Warehouse Inventory'}
        </h1>
        <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1">
          {isAr
            ? 'بطاقة صنف متكاملة (SKU، باركود، وحدة القياس، سعر البيع والتكلفة والجملة، حد التنبيه، وموقع التخزين) مع متابعة رصيد كل فرع.'
            : 'Complete Product Card (SKU, Barcode, Unit, Sale/Cost/Wholesale Price, Reorder Alert, Shelf Location) & Multi-Branch Stock.'}
        </p>
      </div>

      {/* Inventory KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="enterprise-card rounded-2xl p-4">
          <p className="text-[11px] font-bold text-slate-500">{isAr ? 'إجمالي الأصناف' : 'Total Products'}</p>
          <p className="text-xl font-black font-mono text-slate-900 dark:text-white mt-1">{products.length}</p>
        </div>
        <div className="enterprise-card rounded-2xl p-4">
          <p className="text-[11px] font-bold text-slate-500">{isAr ? 'إجمالي الوحدات بالمخزون' : 'Total Stock Units'}</p>
          <p className="text-xl font-black font-mono text-teal-700 dark:text-teal-400 mt-1">{invStats.totalUnits}</p>
        </div>
        <div className="enterprise-card rounded-2xl p-4">
          <p className="text-[11px] font-bold text-slate-500">{isAr ? 'قيمة المخزون التقديرية' : 'Estimated Stock Value'}</p>
          <p className="text-xl font-black font-mono text-indigo-700 dark:text-indigo-400 mt-1">
            {formatMoney(invStats.totalCostValue, currency, lang)}
          </p>
        </div>
        <div className="enterprise-card rounded-2xl p-4">
          <p className="text-[11px] font-bold text-slate-500 flex items-center gap-1">
            <AlertTriangle className="w-3.5 h-3.5 text-rose-500" />
            {isAr ? 'أصناف تحت حد التنبيه' : 'Low Stock Alerts'}
          </p>
          <p className={`text-xl font-black font-mono mt-1 ${invStats.lowCount > 0 ? 'text-rose-600' : 'text-emerald-600'}`}>
            {invStats.lowCount}
          </p>
        </div>
      </div>

      {/* Sub-Tabs */}
      <div className="flex flex-wrap gap-2">
        {[
          { id: 'products', icon: PackageCheck, ar: `الأصناف والمخزون (${products.length})`, en: `Products (${products.length})` },
          { id: 'branches', icon: Building2, ar: `الفروع والمستودعات (${branches.length})`, en: `Branches (${branches.length})` },
          { id: 'transfers', icon: ArrowLeftRight, ar: `نقل البضائع بين الفروع (${stockTransfers.length})`, en: `Stock Transfers (${stockTransfers.length})` },
        ].map(({ id, icon: Icon, ar, en }) => (
          <button
            key={id}
            onClick={() => setTab(id)}
            className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-2xl text-xs sm:text-sm font-extrabold transition ${
              tab === id ? 'bg-teal-600 text-white shadow-md' : 'enterprise-card text-slate-700 dark:text-slate-200'
            }`}
          >
            <Icon className="w-4 h-4" />
            <span>{isAr ? ar : en}</span>
          </button>
        ))}
      </div>

      {/* TAB 1: FULL ENTERPRISE PRODUCT CARD + CATALOG TABLE */}
      {tab === 'products' && (
        <div className="space-y-5">
          <form onSubmit={handleSaveProduct} className="enterprise-card rounded-3xl p-5 sm:p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100 dark:border-slate-800">
              <div className="flex items-center gap-2">
                {isEditing ? <Pencil className="w-4 h-4 text-amber-500" /> : <Plus className="w-4 h-4 text-teal-600" />}
                <h2 className="text-sm sm:text-base font-black text-slate-900 dark:text-white">
                  {isEditing
                    ? isAr
                      ? `تعديل بطاقة الصنف (${prodForm.sku || prodForm.nameAr})`
                      : `Edit Product Card (${prodForm.sku})`
                    : isAr
                    ? 'بطاقة صنف جديدة — الحقول الاحترافية الكاملة'
                    : 'New Enterprise Product Card'}
                </h2>
                {marginPct !== null && (
                  <span className="px-2.5 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300 text-[11px] font-black">
                    {isAr ? `هامش الربح: ${marginPct}%` : `Margin: ${marginPct}%`}
                  </span>
                )}
              </div>
              {isEditing && (
                <button
                  type="button"
                  onClick={() => setProdForm(emptyProdForm())}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-bold text-slate-600 dark:text-slate-300"
                >
                  <X className="w-3.5 h-3.5" />
                  <span>{isAr ? 'إلغاء التعديل' : 'Cancel Edit'}</span>
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
              <div>
                <label className="block text-[11px] font-extrabold text-slate-500 mb-1">
                  {isAr ? 'اسم الصنف / المنتج (عربي) *' : 'Product Name (AR) *'}
                </label>
                <input
                  required
                  placeholder={isAr ? 'مثال: طابعة فواتير حرارية 80mm' : 'Product Name (AR)'}
                  value={prodForm.nameAr}
                  onChange={(e) => setProdForm({ ...prodForm, nameAr: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs sm:text-sm font-bold"
                />
              </div>

              <div>
                <label className="block text-[11px] font-extrabold text-slate-500 mb-1">
                  {isAr ? 'اسم الصنف (إنجليزي)' : 'Product Name (EN)'}
                </label>
                <input
                  dir="ltr"
                  placeholder="e.g. Thermal Printer 80mm"
                  value={prodForm.nameEn}
                  onChange={(e) => setProdForm({ ...prodForm, nameEn: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs sm:text-sm"
                />
              </div>

              <div>
                <label className="block text-[11px] font-extrabold text-slate-500 mb-1">
                  {isAr ? 'كود الصنف (SKU — تلقائي إن تُرك فارغاً)' : 'Item Code / SKU'}
                </label>
                <input
                  dir="ltr"
                  placeholder="SKU-0101"
                  value={prodForm.sku}
                  onChange={(e) => setProdForm({ ...prodForm, sku: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs sm:text-sm font-mono font-bold"
                />
              </div>

              <div>
                <label className="block text-[11px] font-extrabold text-slate-500 mb-1">
                  {isAr ? 'الباركود (Barcode — تلقائي إن تُرك فارغاً)' : 'Barcode (Auto if blank)'}
                </label>
                <input
                  dir="ltr"
                  placeholder="6281000..."
                  value={prodForm.barcode}
                  onChange={(e) => setProdForm({ ...prodForm, barcode: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs sm:text-sm font-mono"
                />
              </div>

              <div>
                <label className="block text-[11px] font-extrabold text-slate-500 mb-1">
                  {isAr ? 'التصنيف / القسم' : 'Category'}
                </label>
                <input
                  placeholder={isAr ? 'أجهزة، مستلزمات، خدمات...' : 'Category'}
                  value={prodForm.category}
                  onChange={(e) => setProdForm({ ...prodForm, category: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs sm:text-sm font-bold"
                />
              </div>

              <div>
                <label className="block text-[11px] font-extrabold text-slate-500 mb-1">
                  {isAr ? 'وحدة القياس' : 'Unit of Measure'}
                </label>
                <select
                  value={prodForm.unit}
                  onChange={(e) => setProdForm({ ...prodForm, unit: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs sm:text-sm font-bold"
                >
                  {PRODUCT_UNITS.map((u) => (
                    <option key={u} value={u}>
                      {u}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <div className="flex items-center justify-between gap-1 mb-1">
                  <label className="text-[11px] font-extrabold text-slate-500">
                    {prodForm.priceIncludesTax
                      ? isAr
                        ? 'سعر البيع (شامل الضريبة) *'
                        : 'Sale Price (Tax-Incl.) *'
                      : isAr
                      ? 'سعر البيع (قبل الضريبة) *'
                      : 'Sale Price (Excl. Tax) *'}
                  </label>
                  <label className="inline-flex items-center gap-1 text-[10px] font-black text-teal-700 dark:text-teal-400 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={Boolean(prodForm.priceIncludesTax)}
                      onChange={(e) => setProdForm({ ...prodForm, priceIncludesTax: e.target.checked })}
                      className="rounded accent-teal-600"
                    />
                    <span>{isAr ? 'شامل الضريبة' : 'Incl. VAT'}</span>
                  </label>
                </div>
                <DecimalInput
                  required
                  min={0}
                  decimals={4}
                  placeholder="3000"
                  value={prodForm.price}
                  onChange={(val) => setProdForm({ ...prodForm, price: val })}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs sm:text-sm font-mono font-black text-teal-700 dark:text-teal-400"
                />
                {priceBreakdown && (
                  <div className="mt-1 text-[10px] font-bold text-slate-500 flex flex-wrap gap-x-2">
                    <span>
                      {isAr ? 'صافي بالفاتورة:' : 'Invoice Net:'}{' '}
                      <strong dir="ltr" className="font-mono text-slate-800 dark:text-slate-200">
                        {priceBreakdown.net.toFixed(2)}
                      </strong>
                    </span>
                    <span>
                      {isAr ? 'ضريبة:' : 'VAT:'}{' '}
                      <strong dir="ltr" className="font-mono text-teal-700 dark:text-teal-400">
                        {priceBreakdown.vat.toFixed(2)}
                      </strong>
                    </span>
                  </div>
                )}
              </div>

              <div>
                <label className="block text-[11px] font-extrabold text-slate-500 mb-1">
                  {isAr ? 'سعر التكلفة / الشراء' : 'Cost Price'}
                </label>
                <DecimalInput
                  min={0}
                  decimals={4}
                  placeholder="0.00"
                  value={prodForm.cost}
                  onChange={(val) => setProdForm({ ...prodForm, cost: val })}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs sm:text-sm font-mono font-bold"
                />
              </div>

              <div>
                <label className="block text-[11px] font-extrabold text-slate-500 mb-1">
                  {isAr ? 'سعر الجملة (اختياري)' : 'Wholesale Price (Optional)'}
                </label>
                <DecimalInput
                  min={0}
                  decimals={4}
                  placeholder="0.00"
                  value={prodForm.wholesalePrice}
                  onChange={(val) => setProdForm({ ...prodForm, wholesalePrice: val })}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs sm:text-sm font-mono"
                />
              </div>

              <div>
                <label className="block text-[11px] font-extrabold text-slate-500 mb-1">
                  {isAr ? `الرصيد في (${getBranchName(activeBranchId)})` : `Stock in Active Branch`}
                </label>
                <DecimalInput
                  min={0}
                  decimals={3}
                  placeholder="10"
                  value={prodForm.initialQty}
                  onChange={(val) => setProdForm({ ...prodForm, initialQty: val })}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs sm:text-sm font-mono font-black"
                />
              </div>

              <div>
                <label className="block text-[11px] font-extrabold text-slate-500 mb-1">
                  {isAr ? 'حد التنبيه لإعادة الطلب (Min Stock)' : 'Min Stock Alert Level'}
                </label>
                <DecimalInput
                  min={0}
                  decimals={2}
                  placeholder="5"
                  value={prodForm.minStock}
                  onChange={(val) => setProdForm({ ...prodForm, minStock: val })}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs sm:text-sm font-mono font-bold"
                />
              </div>

              <div>
                <label className="block text-[11px] font-extrabold text-slate-500 mb-1">
                  {isAr ? 'نسبة الضريبة (%) / موقع الرف' : 'VAT % & Shelf Location'}
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <DecimalInput
                    min={0}
                    max={50}
                    decimals={2}
                    value={prodForm.taxRate}
                    onChange={(val) => setProdForm({ ...prodForm, taxRate: val })}
                    title={isAr ? 'نسبة الضريبة %' : 'VAT %'}
                    className="w-full px-2.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-mono font-bold text-center"
                  />
                  <input
                    placeholder={isAr ? 'رف A-01' : 'Shelf'}
                    value={prodForm.location}
                    onChange={(e) => setProdForm({ ...prodForm, location: e.target.value })}
                    className="w-full px-2.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs"
                  />
                </div>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 pt-1">
              <input
                placeholder={isAr ? 'وصف إضافي أو ملاحظات الصنف (اختياري)...' : 'Product notes / description (optional)...'}
                value={prodForm.notes}
                onChange={(e) => setProdForm({ ...prodForm, notes: e.target.value })}
                className="flex-1 px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs sm:text-sm"
              />
              <button
                type="submit"
                className="inline-flex items-center justify-center gap-2 px-6 py-2.5 rounded-2xl bg-gradient-to-r from-teal-600 to-emerald-600 hover:brightness-105 text-white font-black text-xs sm:text-sm shadow-md shrink-0"
              >
                <Plus className="w-4 h-4" />
                <span>{isEditing ? (isAr ? 'حفظ تعديلات الصنف' : 'Save Product Changes') : isAr ? 'حفظ وإضافة الصنف للمخزون' : 'Save & Add Product'}</span>
              </button>
            </div>
          </form>

          {/* Search Bar + Products Table */}
          <div className="enterprise-card rounded-3xl p-4 sm:p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h3 className="font-black text-sm text-slate-900 dark:text-white">
                {isAr ? `قائمة الأصناف والكميات (${filteredProducts.length})` : `Products Catalog (${filteredProducts.length})`}
              </h3>
              <div className="relative w-full sm:w-72">
                <Search className="w-4 h-4 text-slate-400 absolute start-3 top-1/2 -translate-y-1/2" />
                <input
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={isAr ? 'بحث بالاسم، SKU، الباركود، أو التصنيف...' : 'Search name, SKU, barcode...'}
                  className="w-full ps-9 pe-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-bold"
                />
              </div>
            </div>

            {filteredProducts.length === 0 ? (
              <div className="py-10 text-center text-xs sm:text-sm text-slate-400">
                {isAr ? 'لا توجد أصناف مسجلة بعد — أضف أول صنف من البطاقة بالأعلى.' : 'No products found — add your first product above.'}
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[780px] text-start text-xs sm:text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                      <th className="py-2.5 px-2 text-start">SKU / Barcode</th>
                      <th className="py-2.5 px-2 text-start">{isAr ? 'المنتج / الوحدة' : 'Product / Unit'}</th>
                      <th className="py-2.5 px-2 text-end">{isAr ? 'سعر البيع' : 'Sale Price'}</th>
                      <th className="py-2.5 px-2 text-end">{isAr ? 'التكلفة / الهامش' : 'Cost / Margin'}</th>
                      {branches.map((b) => (
                        <th key={b.id} className="py-2.5 px-2 text-center text-[11px]">
                          {isAr ? b.nameAr.split('—')[0] : b.nameEn?.split('—')[0] || b.nameAr}
                        </th>
                      ))}
                      <th className="py-2.5 px-2 text-end">{isAr ? 'إجراءات' : 'Actions'}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {filteredProducts.map((p) => {
                      const minTh = Number(p.minStock ?? 5);
                      const pMargin = p.price > 0 && p.cost > 0 ? Math.round(((p.price - p.cost) / p.price) * 100) : null;
                      return (
                        <tr key={p.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                          <td dir="ltr" className="py-3 px-2 font-mono text-[11px] text-slate-500">
                            <div className="font-bold text-slate-700 dark:text-slate-300">{p.sku}</div>
                            <div>{p.barcode}</div>
                          </td>
                          <td className="py-3 px-2">
                            <p className="font-extrabold text-slate-900 dark:text-white">{isAr ? p.nameAr : p.nameEn || p.nameAr}</p>
                            <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-slate-400 mt-0.5">
                              <span>{p.category}</span>
                              {p.unit && <span>• {p.unit}</span>}
                              {p.location && (
                                <span className="inline-flex items-center gap-0.5 text-teal-600 dark:text-teal-400 font-bold">
                                  <MapPin className="w-3 h-3" />
                                  {p.location}
                                </span>
                              )}
                            </div>
                          </td>
                          <td className="py-3 px-2 text-end">
                            {p.priceIncludesTax ? (
                              <>
                                <div className="font-black text-teal-700 dark:text-teal-400 tabular-nums">
                                  {formatMoney(p.priceInclusive ?? p.price, currency, lang)}
                                  <span className="ms-1 px-1.5 py-0.5 rounded bg-teal-50 dark:bg-teal-950 text-[9px] font-black text-teal-700 dark:text-teal-300">
                                    {isAr ? 'شامل الضريبة' : 'Incl. VAT'}
                                  </span>
                                </div>
                                <div className="text-[10px] text-slate-500 font-mono">
                                  {isAr ? 'قبل الضريبة:' : 'Net:'} {Number(p.price || 0).toFixed(2)}
                                </div>
                              </>
                            ) : (
                              <div className="font-black text-teal-700 dark:text-teal-400 tabular-nums">
                                {formatMoney(p.price, currency, lang)}
                              </div>
                            )}
                            {Number(p.wholesalePrice || 0) > 0 && (
                              <div className="text-[10px] text-slate-400 font-mono">
                                {isAr ? 'جملة:' : 'WS:'} {Number(p.wholesalePrice).toFixed(2)}
                              </div>
                            )}
                          </td>
                          <td className="py-3 px-2 text-end">
                            <div className="font-mono text-slate-600 dark:text-slate-300">
                              {formatMoney(p.cost || 0, currency, lang)}
                            </div>
                            {pMargin !== null && (
                              <span className="inline-block px-1.5 py-0.5 rounded bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 text-[10px] font-black">
                                +{pMargin}%
                              </span>
                            )}
                          </td>
                          {branches.map((b) => {
                            const q = p.stockByBranch?.[b.id] ?? 0;
                            const isLow = q <= minTh && q < 900;
                            return (
                              <td key={b.id} className="py-3 px-2 text-center">
                                <span
                                  className={`px-2.5 py-1 rounded-lg text-xs font-black ${
                                    isLow
                                      ? 'bg-rose-100 text-rose-700 dark:bg-rose-950 dark:text-rose-300'
                                      : 'bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-200'
                                  }`}
                                >
                                  {q > 500 ? '∞' : q}
                                </span>
                              </td>
                            );
                          })}
                          <td className="py-3 px-2 text-end whitespace-nowrap">
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => handleEditProduct(p)}
                                className="p-2 rounded-xl bg-slate-100 hover:bg-teal-50 dark:bg-slate-800 text-slate-600 hover:text-teal-600"
                                title={isAr ? 'تعديل الصنف' : 'Edit Product'}
                              >
                                <Pencil className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => deleteProduct(p.id)}
                                className="p-2 rounded-xl bg-rose-50 hover:bg-rose-100 dark:bg-rose-950/40 text-rose-600"
                                title={isAr ? 'حذف الصنف' : 'Delete Product'}
                              >
                                <Trash2 className="w-3.5 h-3.5" />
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
          </div>
        </div>
      )}

      {/* TAB 2: BRANCHES & WAREHOUSES */}
      {tab === 'branches' && (
        <div className="space-y-5">
          <form onSubmit={handleAddBranch} className="enterprise-card rounded-3xl p-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
            <input
              required
              placeholder={isAr ? 'اسم الفرع أو المستودع *' : 'Branch / Warehouse Name *'}
              value={branchForm.nameAr}
              onChange={(e) => setBranchForm({ ...branchForm, nameAr: e.target.value })}
              className="px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-bold"
            />
            <input
              placeholder={isAr ? 'المدينة' : 'City'}
              value={branchForm.city}
              onChange={(e) => setBranchForm({ ...branchForm, city: e.target.value })}
              className="px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs"
            />
            <input
              placeholder={isAr ? 'العنوان' : 'Address'}
              value={branchForm.address}
              onChange={(e) => setBranchForm({ ...branchForm, address: e.target.value })}
              className="px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs"
            />
            <input
              placeholder={isAr ? 'الهاتف' : 'Phone'}
              value={branchForm.phone}
              onChange={(e) => setBranchForm({ ...branchForm, phone: e.target.value })}
              className="px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs"
            />
            <button type="submit" className="px-4 py-2.5 rounded-xl bg-teal-600 text-white font-extrabold text-xs">
              + {isAr ? 'إضافة فرع' : 'Add Branch'}
            </button>
          </form>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {branches.map((b) => {
              const totalItems = products.reduce((s, p) => {
                const q = Number(p.stockByBranch?.[b.id] || 0);
                return s + (q > 500 ? 0 : q);
              }, 0);
              const totalValue = products.reduce((s, p) => {
                const q = Number(p.stockByBranch?.[b.id] || 0);
                return s + (q > 500 ? 0 : q * Number(p.cost || p.price));
              }, 0);
              return (
                <div key={b.id} className="enterprise-card rounded-3xl p-5 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="w-10 h-10 rounded-2xl bg-teal-50 dark:bg-teal-950 text-teal-600 flex items-center justify-center">
                      <Building2 className="w-5 h-5" />
                    </span>
                    {b.isMain && (
                      <span className="px-2.5 py-1 rounded-full bg-amber-100 text-amber-800 text-[10px] font-black">
                        {isAr ? 'الفرع الرئيسي' : 'HQ'}
                      </span>
                    )}
                  </div>
                  <div>
                    <h3 className="font-black text-base">{isAr ? b.nameAr : b.nameEn || b.nameAr}</h3>
                    <p className="text-xs text-slate-500 mt-0.5">
                      {b.city} {b.address ? `— ${b.address}` : ''}
                    </p>
                    <p className="text-xs text-slate-400 mt-0.5">{b.phone}</p>
                  </div>
                  <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex justify-between text-xs font-extrabold">
                    <span>
                      {totalItems} {isAr ? 'وحدة مخزون' : 'units'}
                    </span>
                    <span className="text-teal-600 dark:text-teal-400">{formatMoney(totalValue, currency, lang)}</span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* TAB 3: INTER-BRANCH STOCK TRANSFERS */}
      {tab === 'transfers' && (
        <div className="space-y-5">
          <form onSubmit={handleTransfer} className="enterprise-card rounded-3xl p-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
            <select
              value={transferForm.productId}
              onChange={(e) => setTransferForm({ ...transferForm, productId: e.target.value })}
              className="px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-bold"
            >
              {products
                .filter((p) => (p.stockByBranch?.[branches[0]?.id] || 0) < 500)
                .map((p) => (
                  <option key={p.id} value={p.id}>
                    {isAr ? p.nameAr : p.nameEn}
                  </option>
                ))}
            </select>
            <select
              value={transferForm.fromBranchId}
              onChange={(e) => setTransferForm({ ...transferForm, fromBranchId: e.target.value })}
              className="px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-bold"
            >
              {branches.map((b) => (
                <option key={b.id} value={b.id}>
                  {isAr ? `من: ${b.nameAr}` : `From: ${b.nameEn}`}
                </option>
              ))}
            </select>
            <select
              value={transferForm.toBranchId}
              onChange={(e) => setTransferForm({ ...transferForm, toBranchId: e.target.value })}
              className="px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-bold"
            >
              {branches.map((b) => (
                <option key={b.id} value={b.id}>
                  {isAr ? `إلى: ${b.nameAr}` : `To: ${b.nameEn}`}
                </option>
              ))}
            </select>
            <DecimalInput
              min={0.01}
              decimals={3}
              value={transferForm.qty}
              onChange={(val) => setTransferForm({ ...transferForm, qty: val })}
              placeholder={isAr ? 'الكمية' : 'Qty'}
              className="px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-bold font-mono"
            />
            <button type="submit" className="px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-extrabold text-xs">
              {isAr ? 'تنفيذ النقل الآن' : 'Transfer Stock'}
            </button>
          </form>

          <div className="enterprise-card rounded-3xl p-5 space-y-2.5">
            <h3 className="font-black text-sm">{isAr ? 'سجل التحويلات المخزنية بين الفروع' : 'Inter-Branch Transfer Ledger'}</h3>
            {stockTransfers.length === 0 ? (
              <p className="text-xs text-slate-400 text-center py-6">
                {isAr ? 'لا توجد تحويلات مخزنية مسجلة بعد.' : 'No inter-branch transfers recorded yet.'}
              </p>
            ) : (
              stockTransfers.map((tr) => (
                <div key={tr.id} className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/70 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div>
                    <p className="font-extrabold text-slate-900 dark:text-white">{tr.productName}</p>
                    <p className="text-slate-500 mt-0.5">
                      {getBranchName(tr.fromBranchId)} ← {getBranchName(tr.toBranchId)} • {tr.userName}
                    </p>
                  </div>
                  <span className="px-3 py-1 rounded-xl bg-indigo-100 dark:bg-indigo-950 text-indigo-700 dark:text-indigo-300 font-black">
                    +{tr.qty} {isAr ? 'وحدة' : 'units'}
                  </span>
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}
