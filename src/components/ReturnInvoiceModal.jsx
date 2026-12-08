import React, { useState, useEffect, useMemo } from 'react';
import { createPortal } from 'react-dom';
import {
  RotateCcw,
  X,
  Phone,
  User,
  PackagePlus,
  CheckCircle2,
  Minus,
  Plus,
  Receipt,
  Building2,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { PAYMENT_METHODS } from '../i18n/translations';
import { formatMoney } from '../utils/exportUtils';
import DecimalInput from './DecimalInput';
import { parseDecimal } from '../utils/numberInput';
import { calculateInvoiceTotals } from '../utils/invoiceMath';

const RETURN_REASONS = [
  { ar: 'تغيير رأي العميل', en: 'Customer changed mind' },
  { ar: 'بضاعة تالفة أو معيبة', en: 'Damaged or defective item' },
  { ar: 'خطأ في الكمية أو التسعير', en: 'Quantity or pricing error' },
  { ar: 'مرتجع جزئي بالاتفاق', en: 'Agreed partial return' },
];

export default function ReturnInvoiceModal() {
  const {
    lang,
    invoices,
    branches,
    returnModalInvoiceId,
    setReturnModalInvoiceId,
    getInvoiceReturnSummary,
    createSalesReturn,
    openInPrintStudio,
  } = useApp();

  const isAr = lang === 'ar';

  const originalInvoice = useMemo(
    () => invoices.find((i) => i.id === returnModalInvoiceId) || null,
    [invoices, returnModalInvoiceId]
  );

  const summary = useMemo(
    () => (originalInvoice ? getInvoiceReturnSummary(originalInvoice) : null),
    [originalInvoice, getInvoiceReturnSummary]
  );

  const [rows, setRows] = useState([]);
  const [reason, setReason] = useState('');
  const [refundMethod, setRefundMethod] = useState('cash');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // Initialize returnable line items whenever target invoice opens
  useEffect(() => {
    if (!originalInvoice || !summary) return;
    const initRows = (originalInvoice.items || []).map((item, idx) => {
      const soldQty = Number(item.qty || 0);
      const prevReturned = Number(summary.returnedByIdx[idx] || 0);
      const remainingQty = Math.max(0, soldQty - prevReturned);
      return {
        originalItemIdx: idx,
        productId: item.productId || '',
        nameAr: item.nameAr || '',
        nameEn: item.nameEn || item.nameAr || '',
        soldQty,
        prevReturned,
        remainingQty,
        returnQty: remainingQty, // default to full remaining return; merchant can switch to partial or tweak any qty
        price: Number(item.price || 0),
        unitDiscount: soldQty > 0 ? Number(item.discount || 0) / soldQty : 0,
      };
    });
    setRows(initRows);
    setReason(isAr ? RETURN_REASONS[0].ar : RETURN_REASONS[0].en);
    setRefundMethod(originalInvoice.paymentMethod || 'cash');
    setNotes('');
    setSubmitting(false);
  }, [originalInvoice, summary, isAr]);

  // Lock background scroll while open
  useEffect(() => {
    if (!originalInvoice) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prev;
    };
  }, [originalInvoice]);

  if (!originalInvoice || !summary) return null;

  const currency = originalInvoice.currency || 'SAR';
  const vatRate = Number(originalInvoice.vatRate ?? 15);
  const branch = branches.find((b) => b.id === originalInvoice.branchId);

  const setAllFullReturn = () => {
    setRows((prev) => prev.map((r) => ({ ...r, returnQty: r.remainingQty })));
  };

  const setAllPartialClear = () => {
    setRows((prev) => prev.map((r) => ({ ...r, returnQty: 0 })));
  };

  const updateRowQty = (idx, nextQty) => {
    setRows((prev) =>
      prev.map((r, i) => {
        if (i !== idx) return r;
        const clamped = Math.max(0, Math.min(r.remainingQty, parseDecimal(nextQty, 0)));
        return { ...r, returnQty: clamped };
      })
    );
  };

  const toggleRowCheck = (idx) => {
    setRows((prev) =>
      prev.map((r, i) => {
        if (i !== idx || r.remainingQty <= 0) return r;
        return { ...r, returnQty: r.returnQty > 0 ? 0 : r.remainingQty };
      })
    );
  };

  const selectedLines = rows.filter((r) => r.returnQty > 0);
  const totalReturnUnits = selectedLines.reduce((s, r) => s + r.returnQty, 0);
  const totalMaxRemaining = rows.reduce((s, r) => s + r.remainingQty, 0);
  const isFullSelected = totalMaxRemaining > 0 && totalReturnUnits === totalMaxRemaining;

  const returnCalc = calculateInvoiceTotals({
    items: selectedLines.map((r) => ({
      qty: r.returnQty,
      price: r.price,
      discount: Number((r.returnQty * r.unitDiscount).toFixed(2)),
    })),
    discountTotal: 0,
    vatRate,
    paymentMethod: refundMethod,
    type: 'credit_note',
  });
  const returnSubtotal = returnCalc.subtotal;
  const returnVat = returnCalc.vatAmount;
  const returnGrandTotal = returnCalc.total;

  const handleConfirmReturn = async (e) => {
    e.preventDefault();
    if (submitting || selectedLines.length === 0) return;
    setSubmitting(true);
    try {
      const returnItems = selectedLines.map((r) => ({
        originalItemIdx: r.originalItemIdx,
        productId: r.productId,
        nameAr: r.nameAr,
        nameEn: r.nameEn,
        qty: r.returnQty,
        price: r.price,
        discount: Number((r.returnQty * r.unitDiscount).toFixed(2)),
      }));
      const creditNote = await createSalesReturn({
        originalInvoice,
        returnItems,
        reason,
        refundMethod,
        notes,
      });
      if (creditNote) {
        openInPrintStudio(creditNote.id);
      }
    } finally {
      setSubmitting(false);
    }
  };

  return createPortal(
    <div
      dir={isAr ? 'rtl' : 'ltr'}
      className="fixed inset-0 z-[110] bg-slate-950/75 backdrop-blur-sm flex items-center justify-center sm:p-5 overflow-hidden no-print"
      onClick={(e) => {
        if (e.target === e.currentTarget) setReturnModalInvoiceId(null);
      }}
    >
      <form
        onSubmit={handleConfirmReturn}
        className="w-full h-full sm:h-auto sm:w-[92vw] sm:max-w-[1060px] sm:max-h-[92vh] bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 sm:rounded-3xl shadow-2xl border border-rose-200/80 dark:border-rose-900/60 flex flex-col overflow-hidden"
      >
        {/* Sticky Header */}
        <div className="flex items-center justify-between px-5 sm:px-7 py-4 border-b border-rose-100 dark:border-rose-950 bg-gradient-to-l from-rose-50 via-white to-white dark:from-rose-950/40 dark:via-slate-900 dark:to-slate-900 shrink-0">
          <div className="flex items-center gap-3">
            <span className="w-11 h-11 rounded-2xl bg-gradient-to-br from-rose-600 to-red-600 text-white flex items-center justify-center shadow-md shrink-0">
              <RotateCcw className="w-5 h-5" />
            </span>
            <div>
              <h2 className="text-base sm:text-xl font-black text-slate-900 dark:text-white">
                {isAr ? 'إنشاء مرتجع وإصدار إشعار دائن (Credit Note)' : 'Create Return & Issue Credit Note'}
              </h2>
              <p className="text-[11px] sm:text-xs text-slate-500">
                {isAr
                  ? 'اختر إرجاع الفاتورة بالكامل أو حدد الأصناف والكميات المرتجعة — سيتم تحديث المبيعات والضريبة والمخزون تلقائياً'
                  : 'Return the entire invoice or pick specific items & quantities — sales, VAT, and stock update automatically'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setReturnModalInvoiceId(null)}
            aria-label="Close"
            className="p-2.5 rounded-xl bg-slate-200/70 hover:bg-slate-300/80 dark:bg-slate-800 dark:hover:bg-slate-700 transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto px-5 sm:px-7 py-5 space-y-5">
          {/* Original Invoice Info Card */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 text-xs">
            <div>
              <div className="text-[11px] font-bold text-slate-400 flex items-center gap-1">
                <Receipt className="w-3.5 h-3.5 text-rose-600" />
                {isAr ? 'الفاتورة الأصلية' : 'Original Invoice'}
              </div>
              <div dir="ltr" className="font-mono font-black text-sm text-slate-900 dark:text-white mt-0.5 text-start">
                #{originalInvoice.number}
              </div>
            </div>

            <div>
              <div className="text-[11px] font-bold text-slate-400 flex items-center gap-1">
                <User className="w-3.5 h-3.5 text-teal-600" />
                {isAr ? 'العميل' : 'Customer'}
              </div>
              <div className="font-extrabold text-sm text-slate-900 dark:text-white mt-0.5 truncate">
                {originalInvoice.customerName}
              </div>
              {originalInvoice.customerPhone && (
                <div dir="ltr" className="text-[11px] font-mono text-slate-500 flex items-center gap-1 mt-0.5">
                  <Phone className="w-3 h-3 text-teal-600" />
                  {originalInvoice.customerPhone}
                </div>
              )}
            </div>

            <div>
              <div className="text-[11px] font-bold text-slate-400 flex items-center gap-1">
                <Building2 className="w-3.5 h-3.5 text-indigo-500" />
                {isAr ? 'الفرع المستعيد للمخزون' : 'Restocking Branch'}
              </div>
              <div className="font-extrabold text-sm text-slate-900 dark:text-white mt-0.5">
                {isAr ? branch?.nameAr || 'الفرع الرئيسي' : branch?.nameEn || 'Main Branch'}
              </div>
            </div>

            <div>
              <div className="text-[11px] font-bold text-slate-400">
                {isAr ? 'إجمالي الفاتورة الأصلية' : 'Original Total'}
              </div>
              <div className="font-mono font-black text-sm text-teal-700 dark:text-teal-400 mt-0.5">
                {formatMoney(originalInvoice.total, currency, lang)}
              </div>
              {summary.returnedTotal > 0 && (
                <div className="text-[11px] font-bold text-rose-600 mt-0.5">
                  {isAr ? 'مرتجع سابقاً:' : 'Previously returned:'} {formatMoney(summary.returnedTotal, currency, lang)}
                </div>
              )}
            </div>
          </div>

          {/* Full vs Partial Mode Quick Switcher */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={setAllFullReturn}
                className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-extrabold border transition ${
                  isFullSelected
                    ? 'bg-rose-600 text-white border-rose-600 shadow-sm'
                    : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:border-rose-400'
                }`}
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>{isAr ? 'مرتجع كلي (كامل الفاتورة)' : 'Full Return (All Items)'}</span>
              </button>
              <button
                type="button"
                onClick={setAllPartialClear}
                className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-extrabold border transition ${
                  !isFullSelected
                    ? 'bg-amber-500 text-slate-950 border-amber-500 shadow-sm'
                    : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:border-amber-400'
                }`}
              >
                <span>{isAr ? 'مرتجع جزئي (تصفير وتحديد يدوي)' : 'Partial Return (Pick Manually)'}</span>
              </button>
            </div>

            <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300 text-xs font-extrabold">
              <PackagePlus className="w-4 h-4" />
              <span>
                {isAr
                  ? `سيُعاد تلقائياً للمخزون: ${totalReturnUnits} وحدة`
                  : `Auto-restored to stock: ${totalReturnUnits} unit(s)`}
              </span>
            </div>
          </div>

          {/* Items Selection Table */}
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 overflow-x-auto">
            <table className="w-full min-w-[680px] text-start text-xs sm:text-sm">
              <thead>
                <tr className="bg-slate-100 dark:bg-slate-800 border-b border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 text-xs font-extrabold">
                  <th className="py-3 px-3 text-center w-12">{isAr ? 'تحديد' : 'Pick'}</th>
                  <th className="py-3 px-3 text-start">{isAr ? 'الصنف / الخدمة' : 'Item / Service'}</th>
                  <th className="py-3 px-2 text-center">{isAr ? 'المباع' : 'Sold'}</th>
                  <th className="py-3 px-2 text-center">{isAr ? 'مرتجع سابقاً' : 'Returned'}</th>
                  <th className="py-3 px-2 text-center">{isAr ? 'المتاح' : 'Avail.'}</th>
                  <th className="py-3 px-3 text-center w-36">{isAr ? 'الكمية المرتجعة' : 'Return Qty'}</th>
                  <th className="py-3 px-2 text-end">{isAr ? 'السعر' : 'Price'}</th>
                  <th className="py-3 px-3 text-end">{isAr ? 'قيمة المرتجع' : 'Return Amt'}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {rows.map((r, idx) => {
                  const lineReturnAmt = Math.max(0, r.returnQty * r.price - r.returnQty * r.unitDiscount);
                  const disabled = r.remainingQty <= 0;
                  return (
                    <tr
                      key={idx}
                      className={`${
                        r.returnQty > 0
                          ? 'bg-rose-50/50 dark:bg-rose-950/20'
                          : disabled
                          ? 'opacity-50 bg-slate-50 dark:bg-slate-900'
                          : ''
                      }`}
                    >
                      <td className="py-3 px-3 text-center">
                        <input
                          type="checkbox"
                          disabled={disabled}
                          checked={r.returnQty > 0}
                          onChange={() => toggleRowCheck(idx)}
                          className="w-4 h-4 accent-rose-600 rounded cursor-pointer"
                        />
                      </td>
                      <td className="py-3 px-3 font-bold text-slate-900 dark:text-white">
                        <div>{isAr ? r.nameAr : r.nameEn || r.nameAr}</div>
                        {disabled && (
                          <span className="text-[10px] font-extrabold text-rose-500">
                            {isAr ? 'تم إرجاع كامل الكمية مسبقاً' : 'Already fully returned'}
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-2 text-center font-mono font-bold text-slate-600 dark:text-slate-300">
                        {r.soldQty}
                      </td>
                      <td className="py-3 px-2 text-center font-mono text-slate-400">{r.prevReturned}</td>
                      <td className="py-3 px-2 text-center font-mono font-extrabold text-teal-700 dark:text-teal-400">
                        {r.remainingQty}
                      </td>
                      <td className="py-3 px-3">
                        <div className="flex items-center justify-center gap-1.5">
                          <button
                            type="button"
                            disabled={disabled || r.returnQty <= 0}
                            onClick={() => updateRowQty(idx, r.returnQty - 1)}
                            className="w-7 h-7 rounded-lg bg-slate-200/80 hover:bg-slate-300 dark:bg-slate-800 disabled:opacity-40 flex items-center justify-center"
                          >
                            <Minus className="w-3.5 h-3.5" />
                          </button>
                          <DecimalInput
                            min={0}
                            max={r.remainingQty}
                            decimals={3}
                            disabled={disabled}
                            value={r.returnQty}
                            onChange={(val) => updateRowQty(idx, val)}
                            className="w-16 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-center font-mono font-black text-sm"
                          />
                          <button
                            type="button"
                            disabled={disabled || r.returnQty >= r.remainingQty}
                            onClick={() => updateRowQty(idx, r.returnQty + 1)}
                            className="w-7 h-7 rounded-lg bg-slate-200/80 hover:bg-slate-300 dark:bg-slate-800 disabled:opacity-40 flex items-center justify-center"
                          >
                            <Plus className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                      <td className="py-3 px-2 text-end font-mono text-slate-600 dark:text-slate-300">
                        {r.price.toFixed(2)}
                      </td>
                      <td className="py-3 px-3 text-end font-mono font-black text-rose-700 dark:text-rose-400 whitespace-nowrap">
                        {formatMoney(lineReturnAmt, currency, lang)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Return Reason, Refund Method & Summary Card */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 pt-2">
            <div className="lg:col-span-7 space-y-3.5">
              <div>
                <label className="block text-xs font-extrabold text-slate-600 dark:text-slate-300 mb-1.5">
                  {isAr ? 'سبب الإرجاع (يظهر على الإشعار الدائن)' : 'Return Reason (Printed on Credit Note)'}
                </label>
                <div className="flex flex-wrap gap-1.5 mb-2">
                  {RETURN_REASONS.map((rs, i) => {
                    const txt = isAr ? rs.ar : rs.en;
                    return (
                      <button
                        key={i}
                        type="button"
                        onClick={() => setReason(txt)}
                        className={`px-3 py-1 rounded-lg text-[11px] font-bold border transition ${
                          reason === txt
                            ? 'bg-rose-100 dark:bg-rose-950/60 border-rose-400 text-rose-800 dark:text-rose-200'
                            : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                        }`}
                      >
                        {txt}
                      </button>
                    );
                  })}
                </div>
                <input
                  type="text"
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder={isAr ? 'اكتب سبب المرتجع...' : 'Enter return reason...'}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm font-bold"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-extrabold text-slate-600 dark:text-slate-300 mb-1.5">
                    {isAr ? 'طريقة استرداد المبلغ للعميل' : 'Refund Method'}
                  </label>
                  <select
                    value={refundMethod}
                    onChange={(e) => setRefundMethod(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm font-bold"
                  >
                    {Object.entries(PAYMENT_METHODS).map(([k, v]) => (
                      <option key={k} value={k}>
                        {v[lang]}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-extrabold text-slate-600 dark:text-slate-300 mb-1.5">
                    {isAr ? 'ملاحظات إضافية (اختياري)' : 'Notes (Optional)'}
                  </label>
                  <input
                    type="text"
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder={isAr ? 'ملاحظات على إشعار الدائن...' : 'Optional credit note remarks...'}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm"
                  />
                </div>
              </div>
            </div>

            <div className="lg:col-span-5 p-5 rounded-2xl bg-gradient-to-br from-slate-900 via-rose-950 to-slate-900 text-white space-y-2 text-sm shadow-lg">
              <div className="text-xs font-extrabold text-rose-300 uppercase tracking-wide pb-1 border-b border-white/10">
                {isAr
                  ? isFullSelected
                    ? 'ملخص إشعار الدائن (مرتجع كلي)'
                    : 'ملخص إشعار الدائن (مرتجع جزئي)'
                  : isFullSelected
                  ? 'Credit Note Summary (Full Return)'
                  : 'Credit Note Summary (Partial Return)'}
              </div>
              <div className="flex justify-between text-slate-300">
                <span>{isAr ? 'المرتجع قبل الضريبة:' : 'Return Subtotal:'}</span>
                <span className="font-mono font-bold">{formatMoney(returnSubtotal, currency, lang)}</span>
              </div>
              <div className="flex justify-between text-slate-300">
                <span>{isAr ? `الضريبة المستردة (${vatRate}%):` : `Refunded VAT (${vatRate}%):`}</span>
                <span className="font-mono font-bold">{formatMoney(returnVat, currency, lang)}</span>
              </div>
              <div className="flex justify-between pt-3 border-t border-white/15 text-base font-black text-amber-300">
                <span>{isAr ? 'إجمالي الإشعار الدائن:' : 'Credit Note Total:'}</span>
                <span className="font-mono">{formatMoney(returnGrandTotal, currency, lang)}</span>
              </div>
              <p className="text-[11px] text-emerald-300 pt-1">
                ✓ {isAr ? 'سيُخصم من صافي المبيعات والضريبة وتُعاد الكميات للمخزون فوراً' : 'Deducted from net sales & VAT; stock restored immediately'}
              </p>
            </div>
          </div>
        </div>

        {/* Sticky Footer */}
        <div className="flex items-center justify-end gap-3 px-5 sm:px-7 py-4 border-t border-slate-200 dark:border-slate-800 bg-slate-50/90 dark:bg-slate-900/95 shrink-0">
          <button
            type="button"
            onClick={() => setReturnModalInvoiceId(null)}
            className="px-5 py-2.5 rounded-xl text-xs sm:text-sm font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800 transition"
          >
            {isAr ? 'إلغاء' : 'Cancel'}
          </button>
          <button
            type="submit"
            disabled={submitting || totalReturnUnits <= 0}
            className="inline-flex items-center gap-2 px-7 py-2.5 rounded-2xl bg-gradient-to-r from-rose-600 to-red-600 hover:brightness-110 disabled:opacity-50 text-white font-black text-xs sm:text-sm shadow-md transition"
          >
            <RotateCcw className="w-4 h-4" />
            <span>{isAr ? 'اعتماد المرتجع وإصدار إشعار دائن (ZATCA QR)' : 'Confirm Return & Issue Credit Note'}</span>
          </button>
        </div>
      </form>
    </div>,
    document.body
  );
}
