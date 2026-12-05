import React, { useState } from 'react';
import { Users, Truck, Receipt, ArrowDownCircle, ArrowUpCircle, Plus } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { formatMoney } from '../utils/exportUtils';

export default function PartiesExpenses() {
  const {
    lang,
    customers,
    suppliers,
    expenses,
    vouchers,
    company,
    saveParty,
    saveExpense,
    recordVoucher,
  } = useApp();

  const [tab, setTab] = useState('customers'); // customers | suppliers | expenses | vouchers
  const [partyForm, setPartyForm] = useState({ name: '', phone: '', vatNumber: '', balance: 0 });
  const [expForm, setExpForm] = useState({ supplierName: '', category: 'مشتريات مخزون', subtotal: '', vatRate: company.defaultVatRate ?? 15, notes: '' });
  const [voucherForm, setVoucherForm] = useState({ type: 'receipt', partyType: 'customer', partyId: customers[1]?.id || '', amount: '', method: 'transfer', notes: '' });

  const handleAddParty = async (e, type) => {
    e.preventDefault();
    if (!partyForm.name.trim()) return;
    await saveParty(type, partyForm);
    setPartyForm({ name: '', phone: '', vatNumber: '', balance: 0 });
  };

  const handleAddExpense = async (e) => {
    e.preventDefault();
    if (!expForm.supplierName.trim() || !expForm.subtotal) return;
    const sub = Number(expForm.subtotal);
    const vat = Number(((sub * Number(expForm.vatRate || 0)) / 100).toFixed(2));
    await saveExpense({
      supplierName: expForm.supplierName.trim(),
      category: expForm.category,
      subtotal: sub,
      vatAmount: vat,
      total: Number((sub + vat).toFixed(2)),
      notes: expForm.notes,
    });
    setExpForm({ supplierName: '', category: 'مشتريات مخزون', subtotal: '', vatRate: company.defaultVatRate ?? 15, notes: '' });
  };

  const handleAddVoucher = async (e) => {
    e.preventDefault();
    if (!voucherForm.amount || Number(voucherForm.amount) <= 0) return;
    const list = voucherForm.partyType === 'supplier' ? suppliers : customers;
    const party = list.find((p) => p.id === voucherForm.partyId) || list[0];
    await recordVoucher({
      ...voucherForm,
      partyId: party?.id || '',
      partyName: party?.name || '-',
      reference: `VCH-${Math.floor(1000 + Math.random() * 9000)}`,
    });
    setVoucherForm((prev) => ({ ...prev, amount: '', notes: '' }));
  };

  return (
    <div className="space-y-6 animate-slide-up">
      <div>
        <h1 className="text-2xl font-black text-slate-900 dark:text-white flex items-center gap-2.5">
          <span className="w-10 h-10 rounded-2xl bg-gradient-to-br from-emerald-600 to-teal-600 text-white flex items-center justify-center shadow-md">
            <Users className="w-5 h-5" />
          </span>
          {lang === 'ar' ? 'العملاء والموردون والمشتريات وسندات القبض والصرف' : 'Customers, Suppliers, Purchases & Vouchers'}
        </h1>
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
            onClick={() => setTab(id)}
            className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-2xl text-xs sm:text-sm font-extrabold transition ${
              tab === id ? 'bg-teal-600 text-white shadow-md' : 'enterprise-card text-slate-700 dark:text-slate-200'
            }`}
          >
            <Icon className="w-4 h-4" />
            <span>{lang === 'ar' ? ar : en}</span>
          </button>
        ))}
      </div>

      {/* CUSTOMERS / SUPPLIERS */}
      {(tab === 'customers' || tab === 'suppliers') && (
        <div className="space-y-5">
          <form
            onSubmit={(e) => handleAddParty(e, tab === 'suppliers' ? 'supplier' : 'customer')}
            className="enterprise-card rounded-3xl p-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3"
          >
            <input
              required
              placeholder={tab === 'suppliers' ? (lang === 'ar' ? 'اسم المورد *' : 'Supplier Name *') : lang === 'ar' ? 'اسم العميل / المنشأة *' : 'Customer Name *'}
              value={partyForm.name}
              onChange={(e) => setPartyForm({ ...partyForm, name: e.target.value })}
              className="px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-bold"
            />
            <input
              placeholder={lang === 'ar' ? 'رقم الجوال / الهاتف' : 'Phone'}
              value={partyForm.phone}
              onChange={(e) => setPartyForm({ ...partyForm, phone: e.target.value })}
              className="px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs"
            />
            <input
              placeholder={lang === 'ar' ? 'الرقم الضريبي (15 رقم)' : 'VAT Number'}
              value={partyForm.vatNumber}
              onChange={(e) => setPartyForm({ ...partyForm, vatNumber: e.target.value })}
              className="px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-mono"
            />
            <input
              type="number"
              placeholder={lang === 'ar' ? 'رصيد افتتاحي' : 'Opening Balance'}
              value={partyForm.balance}
              onChange={(e) => setPartyForm({ ...partyForm, balance: e.target.value })}
              className="px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs"
            />
            <button type="submit" className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-teal-600 text-white font-extrabold text-xs">
              <Plus className="w-4 h-4" />
              <span>{lang === 'ar' ? 'حفظ' : 'Save'}</span>
            </button>
          </form>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {(tab === 'suppliers' ? suppliers : customers).map((p) => (
              <div key={p.id} className="enterprise-card rounded-3xl p-5 space-y-2.5">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="font-black text-sm text-slate-900 dark:text-white">{p.name}</h3>
                    {p.vatNumber && <p dir="ltr" className="text-[11px] font-mono text-slate-400">VAT: {p.vatNumber}</p>}
                  </div>
                  <span
                    className={`px-2.5 py-1 rounded-xl text-xs font-black shrink-0 ${
                      Number(p.balance || 0) > 0
                        ? 'bg-rose-100 text-rose-700 dark:bg-rose-950 dark:text-rose-300'
                        : 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300'
                    }`}
                  >
                    {formatMoney(p.balance || 0, company.defaultCurrency, lang)}
                  </span>
                </div>
                {p.phone && <p dir="ltr" className="text-xs text-slate-500 text-start">📞 {p.phone}</p>}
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
              placeholder={lang === 'ar' ? 'اسم المورد / الجهة *' : 'Vendor / Supplier *'}
              value={expForm.supplierName}
              onChange={(e) => setExpForm({ ...expForm, supplierName: e.target.value })}
              className="px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-bold"
            />
            <input
              placeholder={lang === 'ar' ? 'التصنيف (مشتريات، إيجار...)' : 'Category'}
              value={expForm.category}
              onChange={(e) => setExpForm({ ...expForm, category: e.target.value })}
              className="px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs"
            />
            <input
              required
              type="number"
              step="0.01"
              placeholder={lang === 'ar' ? 'المبلغ قبل الضريبة *' : 'Subtotal (Excl. VAT) *'}
              value={expForm.subtotal}
              onChange={(e) => setExpForm({ ...expForm, subtotal: e.target.value })}
              className="px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-bold"
            />
            <input
              type="number"
              placeholder={lang === 'ar' ? 'الضريبة %' : 'VAT %'}
              value={expForm.vatRate}
              onChange={(e) => setExpForm({ ...expForm, vatRate: e.target.value })}
              className="px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-bold"
            />
            <button type="submit" className="px-4 py-2.5 rounded-xl bg-teal-600 text-white font-extrabold text-xs">
              + {lang === 'ar' ? 'تسجيل مصروف' : 'Add Expense'}
            </button>
          </form>

          <div className="enterprise-card rounded-3xl p-5 overflow-x-auto">
            <table className="w-full text-start text-xs sm:text-sm">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                  <th className="py-2 px-2 text-start">{lang === 'ar' ? 'التاريخ' : 'Date'}</th>
                  <th className="py-2 px-2 text-start">{lang === 'ar' ? 'المورد' : 'Supplier'}</th>
                  <th className="py-2 px-2 text-start">{lang === 'ar' ? 'التصنيف' : 'Category'}</th>
                  <th className="py-2 px-2 text-end">{lang === 'ar' ? 'ضريبة المدخلات' : 'Input VAT'}</th>
                  <th className="py-2 px-2 text-end">{lang === 'ar' ? 'الإجمالي' : 'Total'}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {expenses.map((ex) => (
                  <tr key={ex.id}>
                    <td className="py-3 px-2 text-slate-500">{new Date(ex.date).toLocaleDateString(lang === 'ar' ? 'ar-SA' : 'en-GB')}</td>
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
                const firstId = (pType === 'supplier' ? suppliers[0]?.id : customers[1]?.id) || '';
                setVoucherForm({ ...voucherForm, type: tVal, partyType: pType, partyId: firstId });
              }}
              className="px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-extrabold"
            >
              <option value="receipt">{lang === 'ar' ? 'سند قبض (من عميل)' : 'Receipt Voucher (Customer)'}</option>
              <option value="payment">{lang === 'ar' ? 'سند صرف (لمورد)' : 'Payment Voucher (Supplier)'}</option>
            </select>
            <select
              value={voucherForm.partyId}
              onChange={(e) => setVoucherForm({ ...voucherForm, partyId: e.target.value })}
              className="px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-bold"
            >
              {(voucherForm.partyType === 'supplier' ? suppliers : customers).map((p) => (
                <option key={p.id} value={p.id}>{p.name}</option>
              ))}
            </select>
            <input
              required
              type="number"
              step="0.01"
              placeholder={lang === 'ar' ? 'المبلغ *' : 'Amount *'}
              value={voucherForm.amount}
              onChange={(e) => setVoucherForm({ ...voucherForm, amount: e.target.value })}
              className="px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-bold"
            />
            <input
              placeholder={lang === 'ar' ? 'البيان / الملاحظة' : 'Notes'}
              value={voucherForm.notes}
              onChange={(e) => setVoucherForm({ ...voucherForm, notes: e.target.value })}
              className="px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs"
            />
            <button type="submit" className="px-4 py-2.5 rounded-xl bg-teal-600 text-white font-extrabold text-xs">
              {lang === 'ar' ? 'إصدار السند' : 'Issue Voucher'}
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
                      {v.type === 'receipt' ? (lang === 'ar' ? 'سند قبض' : 'Receipt') : lang === 'ar' ? 'سند صرف' : 'Payment'} — {v.partyName}
                    </p>
                    <p className="text-xs text-slate-500">{v.notes} • {new Date(v.date).toLocaleDateString(lang === 'ar' ? 'ar-SA' : 'en-GB')}</p>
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
