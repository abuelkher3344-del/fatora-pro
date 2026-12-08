import React, { useState } from 'react';
import {
  Users,
  Truck,
  Receipt,
  ArrowDownCircle,
  ArrowUpCircle,
  Plus,
  Pencil,
  X,
  Phone,
  MapPin,
  Hash,
  Mail,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { formatMoney } from '../utils/exportUtils';
import DecimalInput from './DecimalInput';
import { parseDecimal } from '../utils/numberInput';

const EMPTY_PARTY = {
  id: '',
  code: '',
  name: '',
  phone: '',
  vatNumber: '',
  address: '',
  postalCode: '',
  email: '',
  balance: 0,
};

export default function PartiesExpenses() {
  const {
    lang,
    customers,
    suppliers,
    expenses,
    vouchers,
    company,
    getNextPartyCode,
    saveParty,
    saveExpense,
    recordVoucher,
  } = useApp();

  const isAr = lang === 'ar';
  const [tab, setTab] = useState('customers'); // customers | suppliers | expenses | vouchers
  const [partyForm, setPartyForm] = useState(EMPTY_PARTY);
  const [expForm, setExpForm] = useState({
    supplierName: '',
    category: 'مشتريات مخزون',
    subtotal: '',
    vatRate: company.defaultVatRate ?? 15,
    notes: '',
  });
  const [voucherForm, setVoucherForm] = useState({
    type: 'receipt',
    partyType: 'customer',
    partyId: customers[1]?.id || customers[0]?.id || '',
    amount: '',
    method: 'transfer',
    notes: '',
  });

  const isEditingParty = Boolean(partyForm.id);
  const activePartyType = tab === 'suppliers' ? 'supplier' : 'customer';

  const handleSaveParty = async (e) => {
    e.preventDefault();
    if (!partyForm.name.trim()) return;
    await saveParty(activePartyType, {
      ...partyForm,
      code: partyForm.code.trim() || getNextPartyCode(activePartyType),
      name: partyForm.name.trim(),
      balance: parseDecimal(partyForm.balance, 0),
    });
    setPartyForm(EMPTY_PARTY);
  };

  const handleStartEditParty = (p) => {
    setPartyForm({
      id: p.id,
      code: p.code || '',
      name: p.name || '',
      phone: p.phone || '',
      vatNumber: p.vatNumber || '',
      address: p.address || '',
      postalCode: p.postalCode || '',
      email: p.email || '',
      balance: Number(p.balance || 0),
    });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleQuickCollect = (party) => {
    setVoucherForm({
      type: tab === 'suppliers' ? 'payment' : 'receipt',
      partyType: tab === 'suppliers' ? 'supplier' : 'customer',
      partyId: party.id,
      amount: String(Number(party.balance || 0)),
      method: 'transfer',
      notes: isAr ? `سداد رصيد حساب ${party.name}` : `Settlement for ${party.name}`,
    });
    setTab('vouchers');
  };

  const handleAddExpense = async (e) => {
    e.preventDefault();
    if (!expForm.supplierName.trim() || !expForm.subtotal) return;
    const sub = parseDecimal(expForm.subtotal, 0);
    const vatRateNum = parseDecimal(expForm.vatRate, 0);
    const vat = Number(((sub * vatRateNum) / 100).toFixed(2));
    await saveExpense({
      supplierName: expForm.supplierName.trim(),
      category: expForm.category,
      subtotal: sub,
      vatAmount: vat,
      total: Number((sub + vat).toFixed(2)),
      notes: expForm.notes,
    });
    setExpForm({
      supplierName: '',
      category: 'مشتريات مخزون',
      subtotal: '',
      vatRate: String(company.defaultVatRate ?? 15),
      notes: '',
    });
  };

  const handleAddVoucher = async (e) => {
    e.preventDefault();
    const voucherAmt = parseDecimal(voucherForm.amount, 0);
    if (!voucherAmt || voucherAmt <= 0) return;
    const list = voucherForm.partyType === 'supplier' ? suppliers : customers;
    const party = list.find((p) => p.id === voucherForm.partyId) || list[0];
    await recordVoucher({
      ...voucherForm,
      amount: voucherAmt,
      partyId: party?.id || '',
      partyName: party?.name || '-',
      reference: `VCH-${Math.floor(1000 + Math.random() * 9000)}`,
    });
    setVoucherForm((prev) => ({ ...prev, amount: '', notes: '' }));
  };

  const totalCustomerDebt = customers.reduce((s, c) => s + Number(c.balance || 0), 0);

  return (
    <div className="space-y-6 animate-slide-up">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-black text-slate-900 dark:text-white flex items-center gap-2.5">
            <span className="w-10 h-10 rounded-2xl bg-gradient-to-br from-emerald-600 to-teal-600 text-white flex items-center justify-center shadow-md">
              <Users className="w-5 h-5" />
            </span>
            {isAr ? 'العملاء والموردون والمشتريات وسندات القبض والصرف' : 'Customers, Suppliers, Purchases & Vouchers'}
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 mt-1">
            {isAr
              ? 'ملف عميل ومورد متكامل (الكود، الهاتف، الرقم الضريبي، العنوان التفصيلي، والرمز البريدي) مع تحديث فوري لأرصدة المديونيات الآجلة.'
              : 'Complete Customer & Supplier CRM (Code, Phone, VAT, Detailed Address, Postal Code) with live credit receivables.'}
          </p>
        </div>

        {totalCustomerDebt > 0 && (
          <div className="px-4 py-2.5 rounded-2xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-900 text-xs">
            <span className="text-slate-500 font-bold block">{isAr ? 'إجمالي ذمم العملاء الآجلة:' : 'Total Customer Receivables:'}</span>
            <span className="text-base font-black font-mono text-rose-700 dark:text-rose-400">
              {formatMoney(totalCustomerDebt, company.defaultCurrency, lang)}
            </span>
          </div>
        )}
      </div>

      {/* Sub-Tabs */}
      <div className="flex flex-wrap gap-2">
        {[
          { id: 'customers', icon: Users, ar: `العملاء والذمم (${customers.length})`, en: `Customers (${customers.length})` },
          { id: 'suppliers', icon: Truck, ar: `الموردون (${suppliers.length})`, en: `Suppliers (${suppliers.length})` },
          { id: 'expenses', icon: Receipt, ar: `المشتريات والمصروفات (${expenses.length})`, en: `Expenses (${expenses.length})` },
          { id: 'vouchers', icon: ArrowDownCircle, ar: `سندات القبض والصرف (${vouchers.length})`, en: `Vouchers (${vouchers.length})` },
        ].map(({ id, icon: Icon, ar, en }) => (
          <button
            key={id}
            onClick={() => {
              setTab(id);
              setPartyForm(EMPTY_PARTY);
            }}
            className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-2xl text-xs sm:text-sm font-extrabold transition ${
              tab === id ? 'bg-teal-600 text-white shadow-md' : 'enterprise-card text-slate-700 dark:text-slate-200'
            }`}
          >
            <Icon className="w-4 h-4" />
            <span>{isAr ? ar : en}</span>
          </button>
        ))}
      </div>

      {/* CUSTOMERS / SUPPLIERS FULL PROFILE FORM & CARDS */}
      {(tab === 'customers' || tab === 'suppliers') && (
        <div className="space-y-5">
          <form onSubmit={handleSaveParty} className="enterprise-card rounded-3xl p-5 sm:p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
              <h2 className="text-sm font-black text-slate-900 dark:text-white flex items-center gap-2">
                {isEditingParty ? <Pencil className="w-4 h-4 text-amber-500" /> : <Plus className="w-4 h-4 text-teal-600" />}
                {isEditingParty
                  ? isAr
                    ? `تعديل بطاقة ${tab === 'suppliers' ? 'المورد' : 'العميل'} (${partyForm.code || partyForm.name})`
                    : `Edit ${tab === 'suppliers' ? 'Supplier' : 'Customer'}`
                  : tab === 'suppliers'
                  ? isAr
                    ? 'إضافة بطاقة مورد جديدة'
                    : 'Add New Supplier Card'
                  : isAr
                  ? 'إضافة بطاقة عميل جديدة (بكود تلقائي وعنوان ورمز بريدي)'
                  : 'Add New Customer Card (Auto Code, Address & Postal Code)'}
              </h2>
              {isEditingParty && (
                <button
                  type="button"
                  onClick={() => setPartyForm(EMPTY_PARTY)}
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
                  {tab === 'suppliers' ? (isAr ? 'اسم المورد *' : 'Supplier Name *') : isAr ? 'اسم العميل / المنشأة *' : 'Customer Name *'}
                </label>
                <input
                  required
                  placeholder={isAr ? 'مثال: شركة الرواد للتجارة' : 'Customer / Company Name'}
                  value={partyForm.name}
                  onChange={(e) => setPartyForm({ ...partyForm, name: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs sm:text-sm font-bold"
                />
              </div>

              <div>
                <label className="block text-[11px] font-extrabold text-slate-500 mb-1">
                  {tab === 'suppliers' ? (isAr ? 'كود المورد (تلقائي)' : 'Supplier Code') : isAr ? 'كود العميل (تلقائي)' : 'Customer Code'}
                </label>
                <input
                  dir="ltr"
                  placeholder={getNextPartyCode(activePartyType)}
                  value={partyForm.code}
                  onChange={(e) => setPartyForm({ ...partyForm, code: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs sm:text-sm font-mono font-bold"
                />
              </div>

              <div>
                <label className="block text-[11px] font-extrabold text-slate-500 mb-1">
                  {isAr ? 'رقم الجوال / الهاتف' : 'Phone Number'}
                </label>
                <input
                  dir="ltr"
                  type="tel"
                  placeholder="+966 5X XXX XXXX"
                  value={partyForm.phone}
                  onChange={(e) => setPartyForm({ ...partyForm, phone: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs sm:text-sm font-mono font-bold"
                />
              </div>

              <div>
                <label className="block text-[11px] font-extrabold text-slate-500 mb-1">
                  {isAr ? 'الرقم الضريبي (15 رقم)' : 'VAT Registration No.'}
                </label>
                <input
                  dir="ltr"
                  placeholder="310XXXXXXXXX003"
                  value={partyForm.vatNumber}
                  onChange={(e) => setPartyForm({ ...partyForm, vatNumber: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs sm:text-sm font-mono"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block text-[11px] font-extrabold text-slate-500 mb-1">
                  {isAr ? 'عنوان العميل بالتفصيل (المدينة، الحي، الشارع، المبنى)' : 'Detailed Address (City, District, Street)'}
                </label>
                <input
                  placeholder={isAr ? 'مثال: الرياض، حي العليا، طريق الملك فهد، مبنى 42' : 'City, District, Street, Building'}
                  value={partyForm.address}
                  onChange={(e) => setPartyForm({ ...partyForm, address: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs sm:text-sm font-bold"
                />
              </div>

              <div>
                <label className="block text-[11px] font-extrabold text-slate-500 mb-1">
                  {isAr ? 'الرمز البريدي (Postal Code)' : 'Postal Code'}
                </label>
                <input
                  dir="ltr"
                  placeholder="12214"
                  value={partyForm.postalCode}
                  onChange={(e) => setPartyForm({ ...partyForm, postalCode: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs sm:text-sm font-mono font-bold"
                />
              </div>

              <div>
                <label className="block text-[11px] font-extrabold text-slate-500 mb-1">
                  {isAr ? 'رصيد المديونية (ذمم)' : 'Credit Balance / Due'}
                </label>
                <div className="flex gap-2">
                  <DecimalInput
                    decimals={2}
                    placeholder="0.00"
                    value={partyForm.balance}
                    onChange={(val) => setPartyForm({ ...partyForm, balance: val })}
                    className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs sm:text-sm font-mono font-bold"
                  />
                  <button
                    type="submit"
                    className="inline-flex items-center justify-center gap-1.5 px-5 py-2.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-extrabold text-xs shrink-0 shadow-sm"
                  >
                    <Plus className="w-4 h-4" />
                    <span>{isEditingParty ? (isAr ? 'تحديث' : 'Update') : isAr ? 'حفظ' : 'Save'}</span>
                  </button>
                </div>
              </div>
            </div>
          </form>

          {/* Party Cards Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {(tab === 'suppliers' ? suppliers : customers).map((p) => (
              <div key={p.id} className="enterprise-card rounded-3xl p-5 space-y-3 flex flex-col justify-between">
                <div className="space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        {p.code && (
                          <span dir="ltr" className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-[10px] font-mono font-black text-teal-700 dark:text-teal-400">
                            <Hash className="w-2.5 h-2.5" />
                            {p.code}
                          </span>
                        )}
                        <h3 className="font-black text-sm text-slate-900 dark:text-white truncate">{p.name}</h3>
                      </div>
                      {p.vatNumber && (
                        <p dir="ltr" className="text-[11px] font-mono text-slate-400 mt-1 text-start">
                          VAT: {p.vatNumber}
                        </p>
                      )}
                    </div>
                    <div className="text-end shrink-0">
                      <span
                        className={`inline-block px-2.5 py-1 rounded-xl text-xs font-black font-mono ${
                          Number(p.balance || 0) > 0
                            ? 'bg-rose-100 text-rose-700 dark:bg-rose-950 dark:text-rose-300'
                            : 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300'
                        }`}
                      >
                        {formatMoney(p.balance || 0, company.defaultCurrency, lang)}
                      </span>
                      <span className="block text-[10px] font-bold text-slate-400 mt-0.5">
                        {Number(p.balance || 0) > 0
                          ? isAr
                            ? 'مديونية آجلة'
                            : 'Balance Due'
                          : isAr
                          ? 'رصيد خالص'
                          : 'Settled'}
                      </span>
                    </div>
                  </div>

                  <div className="space-y-1 text-xs text-slate-600 dark:text-slate-300">
                    {p.phone && (
                      <p dir="ltr" className="font-mono flex items-center gap-1.5 text-start">
                        <Phone className="w-3.5 h-3.5 text-teal-600 shrink-0" />
                        <span>{p.phone}</span>
                      </p>
                    )}
                    {(p.address || p.postalCode) && (
                      <p className="flex items-start gap-1.5">
                        <MapPin className="w-3.5 h-3.5 text-teal-600 shrink-0 mt-0.5" />
                        <span>
                          {p.address}
                          {p.postalCode ? `${p.address ? ' — ' : ''}${isAr ? 'ر.ب:' : 'Postal:'} ${p.postalCode}` : ''}
                        </span>
                      </p>
                    )}
                    {p.email && (
                      <p dir="ltr" className="flex items-center gap-1.5 text-slate-400 text-[11px]">
                        <Mail className="w-3 h-3 shrink-0" />
                        <span>{p.email}</span>
                      </p>
                    )}
                  </div>
                </div>

                {p.id !== 'c-walkin' && (
                  <div className="flex items-center justify-end gap-2 pt-2.5 border-t border-slate-100 dark:border-slate-800">
                    {Number(p.balance || 0) > 0 && (
                      <button
                        type="button"
                        onClick={() => handleQuickCollect(p)}
                        className="px-3 py-1.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 text-[11px] font-extrabold hover:bg-emerald-100"
                      >
                        {tab === 'suppliers' ? (isAr ? 'سند صرف' : 'Pay') : isAr ? 'تحصيل سند قبض' : 'Collect Payment'}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => handleStartEditParty(p)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-teal-50 dark:hover:bg-teal-950/50 text-slate-700 dark:text-slate-200 text-[11px] font-extrabold"
                    >
                      <Pencil className="w-3 h-3" />
                      <span>{isAr ? 'تعديل' : 'Edit'}</span>
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* EXPENSES / PURCHASES */}
      {tab === 'expenses' && (
        <div className="space-y-5">
          <form onSubmit={handleAddExpense} className="enterprise-card rounded-3xl p-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
            <input
              required
              placeholder={isAr ? 'اسم المورد / الجهة *' : 'Vendor / Supplier *'}
              value={expForm.supplierName}
              onChange={(e) => setExpForm({ ...expForm, supplierName: e.target.value })}
              className="px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-bold"
            />
            <input
              placeholder={isAr ? 'التصنيف (مشتريات، إيجار...)' : 'Category'}
              value={expForm.category}
              onChange={(e) => setExpForm({ ...expForm, category: e.target.value })}
              className="px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs"
            />
            <DecimalInput
              required
              min={0}
              decimals={2}
              placeholder={isAr ? 'المبلغ قبل الضريبة *' : 'Subtotal (Excl. VAT) *'}
              value={expForm.subtotal}
              onChange={(val) => setExpForm({ ...expForm, subtotal: val })}
              className="px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-bold font-mono"
            />
            <DecimalInput
              min={0}
              max={50}
              decimals={2}
              placeholder={isAr ? 'الضريبة %' : 'VAT %'}
              value={expForm.vatRate}
              onChange={(val) => setExpForm({ ...expForm, vatRate: val })}
              className="px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-bold font-mono"
            />
            <button type="submit" className="px-4 py-2.5 rounded-xl bg-teal-600 text-white font-extrabold text-xs">
              + {isAr ? 'تسجيل مصروف' : 'Add Expense'}
            </button>
          </form>

          <div className="enterprise-card rounded-3xl p-5 overflow-x-auto">
            <table className="w-full text-start text-xs sm:text-sm">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                  <th className="py-2 px-2 text-start">{isAr ? 'التاريخ' : 'Date'}</th>
                  <th className="py-2 px-2 text-start">{isAr ? 'المورد' : 'Supplier'}</th>
                  <th className="py-2 px-2 text-start">{isAr ? 'التصنيف' : 'Category'}</th>
                  <th className="py-2 px-2 text-end">{isAr ? 'ضريبة المدخلات' : 'Input VAT'}</th>
                  <th className="py-2 px-2 text-end">{isAr ? 'الإجمالي' : 'Total'}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {expenses.map((ex) => (
                  <tr key={ex.id}>
                    <td className="py-3 px-2 text-slate-500">{new Date(ex.date).toLocaleDateString(isAr ? 'ar-SA' : 'en-GB')}</td>
                    <td className="py-3 px-2 font-bold">{ex.supplierName}</td>
                    <td className="py-3 px-2">{ex.category}</td>
                    <td className="py-3 px-2 text-end font-bold text-sky-600 dark:text-sky-400 tabular-nums">
                      {formatMoney(ex.vatAmount, company.defaultCurrency, lang)}
                    </td>
                    <td className="py-3 px-2 text-end font-black tabular-nums">
                      {formatMoney(ex.total, company.defaultCurrency, lang)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* VOUCHERS */}
      {tab === 'vouchers' && (
        <div className="space-y-5">
          <form onSubmit={handleAddVoucher} className="enterprise-card rounded-3xl p-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
            <select
              value={voucherForm.type}
              onChange={(e) => {
                const tVal = e.target.value;
                const pType = tVal === 'payment' ? 'supplier' : 'customer';
                const firstId = (pType === 'supplier' ? suppliers[0]?.id : customers[1]?.id || customers[0]?.id) || '';
                setVoucherForm({ ...voucherForm, type: tVal, partyType: pType, partyId: firstId });
              }}
              className="px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-extrabold"
            >
              <option value="receipt">{isAr ? 'سند قبض (من عميل)' : 'Receipt Voucher (Customer)'}</option>
              <option value="payment">{isAr ? 'سند صرف (لمورد)' : 'Payment Voucher (Supplier)'}</option>
            </select>
            <select
              value={voucherForm.partyId}
              onChange={(e) => setVoucherForm({ ...voucherForm, partyId: e.target.value })}
              className="px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-bold"
            >
              {(voucherForm.partyType === 'supplier' ? suppliers : customers).map((p) => (
                <option key={p.id} value={p.id}>
                  {p.code ? `[${p.code}] ` : ''}{p.name}
                </option>
              ))}
            </select>
            <DecimalInput
              required
              min={0.01}
              decimals={2}
              placeholder={isAr ? 'المبلغ *' : 'Amount *'}
              value={voucherForm.amount}
              onChange={(val) => setVoucherForm({ ...voucherForm, amount: val })}
              className="px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-bold font-mono"
            />
            <input
              placeholder={isAr ? 'البيان / الملاحظة' : 'Notes'}
              value={voucherForm.notes}
              onChange={(e) => setVoucherForm({ ...voucherForm, notes: e.target.value })}
              className="px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs"
            />
            <button type="submit" className="px-4 py-2.5 rounded-xl bg-teal-600 text-white font-extrabold text-xs">
              {isAr ? 'إصدار السند' : 'Issue Voucher'}
            </button>
          </form>

          <div className="space-y-2.5">
            {vouchers.map((v) => (
              <div key={v.id} className="enterprise-card rounded-2xl p-4 flex items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  {v.type === 'receipt' ? (
                    <ArrowDownCircle className="w-6 h-6 text-emerald-500 shrink-0" />
                  ) : (
                    <ArrowUpCircle className="w-6 h-6 text-rose-500 shrink-0" />
                  )}
                  <div>
                    <p className="text-sm font-black">
                      {v.type === 'receipt' ? (isAr ? 'سند قبض' : 'Receipt') : isAr ? 'سند صرف' : 'Payment'} — {v.partyName}
                    </p>
                    <p className="text-xs text-slate-500">
                      {v.notes} • {new Date(v.date).toLocaleDateString(isAr ? 'ar-SA' : 'en-GB')}
                    </p>
                  </div>
                </div>
                <span className={`font-black text-sm tabular-nums ${v.type === 'receipt' ? 'text-emerald-600' : 'text-rose-600'}`}>
                  {v.type === 'receipt' ? '+' : '-'}{formatMoney(v.amount, company.defaultCurrency, lang)}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
