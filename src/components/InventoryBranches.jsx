import React, { useState } from 'react';
import { Boxes, Building2, ArrowLeftRight, Plus, PackageCheck } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { formatMoney } from '../utils/exportUtils';

export default function InventoryBranches() {
  const {
    lang,
    products,
    branches,
    stockTransfers,
    company,
    activeBranchId,
    saveProduct,
    saveBranch,
    transferStock,
  } = useApp();

  const [tab, setTab] = useState('products'); // products | branches | transfers
  const [prodForm, setProdForm] = useState({
    sku: '',
    barcode: '',
    nameAr: '',
    nameEn: '',
    category: 'منتجات عامة',
    price: '',
    cost: '',
    initialQty: 20,
  });
  const [branchForm, setBranchForm] = useState({ nameAr: '', nameEn: '', city: '', address: '', phone: '' });
  const [transferForm, setTransferForm] = useState({
    productId: products[0]?.id || '',
    fromBranchId: branches[2]?.id || branches[0]?.id || '',
    toBranchId: branches[0]?.id || '',
    qty: 5,
    notes: '',
  });

  const handleAddProduct = async (e) => {
    e.preventDefault();
    if (!prodForm.nameAr.trim()) return;
    const stockByBranch = {};
    branches.forEach((b) => {
      stockByBranch[b.id] = b.id === activeBranchId ? Number(prodForm.initialQty || 0) : 0;
    });
    await saveProduct({
      sku: prodForm.sku || `SKU-${Math.floor(1000 + Math.random() * 9000)}`,
      barcode: prodForm.barcode || `6281000${Math.floor(100000 + Math.random() * 899999)}`,
      nameAr: prodForm.nameAr.trim(),
      nameEn: prodForm.nameEn.trim() || prodForm.nameAr.trim(),
      category: prodForm.category || 'عام',
      price: Number(prodForm.price || 0),
      cost: Number(prodForm.cost || 0),
      stockByBranch,
    });
    setProdForm({ sku: '', barcode: '', nameAr: '', nameEn: '', category: 'منتجات عامة', price: '', cost: '', initialQty: 20 });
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
      qty: Number(transferForm.qty),
      notes: transferForm.notes,
    });
    if (ok) setTransferForm((prev) => ({ ...prev, qty: 5, notes: '' }));
  };

  const getBranchName = (id) => {
    const b = branches.find((br) => br.id === id);
    return b ? (lang === 'ar' ? b.nameAr : b.nameEn || b.nameAr) : id;
  };

  return (
    <div className="space-y-6 animate-slide-up">
      <div>
        <h1 className="text-2xl font-black text-slate-900 dark:text-white flex items-center gap-2.5">
          <span className="w-10 h-10 rounded-2xl bg-gradient-to-br from-indigo-600 to-teal-600 text-white flex items-center justify-center shadow-md">
            <Boxes className="w-5 h-5" />
          </span>
          {lang === 'ar' ? 'المخزون وتعدد الفروع والمستودعات' : 'Multi-Branch & Multi-Warehouse Inventory'}
        </h1>
        <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1">
          {lang === 'ar'
            ? 'إدارة الأصناف والباركود، متابعة رصيد كل فرع ومستودع، ونقل البضائع بين الفروع بسجل رسمي.'
            : 'Track SKU & barcode catalog, monitor stock per branch/warehouse, and transfer inventory seamlessly.'}
        </p>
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
              tab === id
                ? 'bg-teal-600 text-white shadow-md'
                : 'enterprise-card text-slate-700 dark:text-slate-200'
            }`}
          >
            <Icon className="w-4 h-4" />
            <span>{lang === 'ar' ? ar : en}</span>
          </button>
        ))}
      </div>

      {/* TAB 1: PRODUCTS */}
      {tab === 'products' && (
        <div className="space-y-5">
          <form onSubmit={handleAddProduct} className="enterprise-card rounded-3xl p-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <input
              required
              placeholder={lang === 'ar' ? 'اسم المنتج بالعربية *' : 'Product Name (AR) *'}
              value={prodForm.nameAr}
              onChange={(e) => setProdForm({ ...prodForm, nameAr: e.target.value })}
              className="px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-bold"
            />
            <input
              placeholder={lang === 'ar' ? 'الاسم بالإنجليزية' : 'Product Name (EN)'}
              value={prodForm.nameEn}
              onChange={(e) => setProdForm({ ...prodForm, nameEn: e.target.value })}
              className="px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs"
            />
            <input
              placeholder={lang === 'ar' ? 'الباركود (تلقائي إن تُرك فارغاً)' : 'Barcode (Auto if blank)'}
              value={prodForm.barcode}
              onChange={(e) => setProdForm({ ...prodForm, barcode: e.target.value })}
              className="px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-mono"
            />
            <input
              placeholder={lang === 'ar' ? 'التصنيف' : 'Category'}
              value={prodForm.category}
              onChange={(e) => setProdForm({ ...prodForm, category: e.target.value })}
              className="px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs"
            />
            <input
              required
              type="number"
              step="0.01"
              placeholder={lang === 'ar' ? 'سعر البيع *' : 'Sale Price *'}
              value={prodForm.price}
              onChange={(e) => setProdForm({ ...prodForm, price: e.target.value })}
              className="px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-bold"
            />
            <input
              type="number"
              step="0.01"
              placeholder={lang === 'ar' ? 'التكلفة' : 'Cost'}
              value={prodForm.cost}
              onChange={(e) => setProdForm({ ...prodForm, cost: e.target.value })}
              className="px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs"
            />
            <input
              type="number"
              placeholder={lang === 'ar' ? 'الرصيد الافتتاحي بالفرع' : 'Initial Stock'}
              value={prodForm.initialQty}
              onChange={(e) => setProdForm({ ...prodForm, initialQty: e.target.value })}
              className="px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-bold"
            />
            <button
              type="submit"
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-extrabold text-xs"
            >
              <Plus className="w-4 h-4" />
              <span>{lang === 'ar' ? 'إضافة منتج' : 'Add Product'}</span>
            </button>
          </form>

          <div className="enterprise-card rounded-3xl p-4 sm:p-5 overflow-x-auto">
            <table className="w-full text-start text-xs sm:text-sm">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                  <th className="py-2.5 px-2 text-start">SKU / Barcode</th>
                  <th className="py-2.5 px-2 text-start">{lang === 'ar' ? 'المنتج' : 'Product'}</th>
                  <th className="py-2.5 px-2 text-end">{lang === 'ar' ? 'السعر' : 'Price'}</th>
                  {branches.map((b) => (
                    <th key={b.id} className="py-2.5 px-2 text-center text-[11px]">
                      {lang === 'ar' ? b.nameAr.split('—')[0] : b.nameEn?.split('—')[0] || b.nameAr}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {products.map((p) => (
                  <tr key={p.id}>
                    <td dir="ltr" className="py-3 px-2 font-mono text-[11px] text-slate-500">
                      <div className="font-bold text-slate-700 dark:text-slate-300">{p.sku}</div>
                      <div>{p.barcode}</div>
                    </td>
                    <td className="py-3 px-2">
                      <p className="font-extrabold text-slate-900 dark:text-white">{lang === 'ar' ? p.nameAr : p.nameEn}</p>
                      <p className="text-[11px] text-slate-400">{p.category}</p>
                    </td>
                    <td className="py-3 px-2 text-end font-black text-teal-700 dark:text-teal-400 tabular-nums">
                      {formatMoney(p.price, company.defaultCurrency, lang)}
                    </td>
                    {branches.map((b) => {
                      const q = p.stockByBranch?.[b.id] ?? 0;
                      return (
                        <td key={b.id} className="py-3 px-2 text-center">
                          <span
                            className={`px-2.5 py-1 rounded-lg text-xs font-black ${
                              q < 10
                                ? 'bg-rose-100 text-rose-700 dark:bg-rose-950 dark:text-rose-300'
                                : 'bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-200'
                            }`}
                          >
                            {q > 500 ? '∞' : q}
                          </span>
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 2: BRANCHES & WAREHOUSES */}
      {tab === 'branches' && (
        <div className="space-y-5">
          <form onSubmit={handleAddBranch} className="enterprise-card rounded-3xl p-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
            <input
              required
              placeholder={lang === 'ar' ? 'اسم الفرع أو المستودع *' : 'Branch / Warehouse Name *'}
              value={branchForm.nameAr}
              onChange={(e) => setBranchForm({ ...branchForm, nameAr: e.target.value })}
              className="px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-bold"
            />
            <input
              placeholder={lang === 'ar' ? 'المدينة' : 'City'}
              value={branchForm.city}
              onChange={(e) => setBranchForm({ ...branchForm, city: e.target.value })}
              className="px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs"
            />
            <input
              placeholder={lang === 'ar' ? 'العنوان' : 'Address'}
              value={branchForm.address}
              onChange={(e) => setBranchForm({ ...branchForm, address: e.target.value })}
              className="px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs"
            />
            <input
              placeholder={lang === 'ar' ? 'الهاتف' : 'Phone'}
              value={branchForm.phone}
              onChange={(e) => setBranchForm({ ...branchForm, phone: e.target.value })}
              className="px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs"
            />
            <button type="submit" className="px-4 py-2.5 rounded-xl bg-teal-600 text-white font-extrabold text-xs">
              + {lang === 'ar' ? 'إضافة فرع' : 'Add Branch'}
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
                        {lang === 'ar' ? 'الفرع الرئيسي' : 'HQ'}
                      </span>
                    )}
                  </div>
                  <div>
                    <h3 className="font-black text-base">{lang === 'ar' ? b.nameAr : b.nameEn || b.nameAr}</h3>
                    <p className="text-xs text-slate-500 mt-0.5">{b.city} — {b.address}</p>
                    <p className="text-xs text-slate-400 mt-0.5">{b.phone}</p>
                  </div>
                  <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex justify-between text-xs font-extrabold">
                    <span>{totalItems} {lang === 'ar' ? 'وحدة مخزون' : 'units'}</span>
                    <span className="text-teal-600 dark:text-teal-400">{formatMoney(totalValue, company.defaultCurrency, lang)}</span>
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
              {products.filter((p) => (p.stockByBranch?.[branches[0]?.id] || 0) < 500).map((p) => (
                <option key={p.id} value={p.id}>{lang === 'ar' ? p.nameAr : p.nameEn}</option>
              ))}
            </select>
            <select
              value={transferForm.fromBranchId}
              onChange={(e) => setTransferForm({ ...transferForm, fromBranchId: e.target.value })}
              className="px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-bold"
            >
              {branches.map((b) => (
                <option key={b.id} value={b.id}>{lang === 'ar' ? `من: ${b.nameAr}` : `From: ${b.nameEn}`}</option>
              ))}
            </select>
            <select
              value={transferForm.toBranchId}
              onChange={(e) => setTransferForm({ ...transferForm, toBranchId: e.target.value })}
              className="px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-bold"
            >
              {branches.map((b) => (
                <option key={b.id} value={b.id}>{lang === 'ar' ? `إلى: ${b.nameAr}` : `To: ${b.nameEn}`}</option>
              ))}
            </select>
            <input
              type="number"
              min={1}
              value={transferForm.qty}
              onChange={(e) => setTransferForm({ ...transferForm, qty: e.target.value })}
              placeholder={lang === 'ar' ? 'الكمية' : 'Qty'}
              className="px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-bold"
            />
            <button type="submit" className="px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-extrabold text-xs">
              {lang === 'ar' ? 'تنفيذ النقل الآن' : 'Transfer Stock'}
            </button>
          </form>

          <div className="enterprise-card rounded-3xl p-5 space-y-2.5">
            <h3 className="font-black text-sm">{lang === 'ar' ? 'سجل التحويلات المخزنية بين الفروع' : 'Inter-Branch Transfer Ledger'}</h3>
            {stockTransfers.map((tr) => (
              <div key={tr.id} className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/70 flex flex-wrap items-center justify-between gap-2 text-xs">
                <div>
                  <p className="font-extrabold text-slate-900 dark:text-white">{tr.productName}</p>
                  <p className="text-slate-500 mt-0.5">
                    {getBranchName(tr.fromBranchId)} ← {getBranchName(tr.toBranchId)} • {tr.userName}
                  </p>
                </div>
                <span className="px-3 py-1 rounded-xl bg-indigo-100 dark:bg-indigo-950 text-indigo-700 dark:text-indigo-300 font-black">
                  +{tr.qty} {lang === 'ar' ? 'وحدة' : 'units'}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
