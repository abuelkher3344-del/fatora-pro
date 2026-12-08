/**
 * Centralized Accounting & Tax Calculation Engine for Fatora Pro.
 * Single source of truth for:
 * - Tax-Inclusive Inventory Pricing -> Exact Tax-Exclusive Invoice Unit Price
 * - Line totals, invoice discounts, VAT calculation, Grand Total, Paid, Remaining
 * - Zero cumulative floating-point rounding drift (e.g., 3000 inclusive @ 15% => 2608.70 net + 391.30 VAT = 3000.00 exact)
 */
import { parseDecimal, roundExact } from './numberInput.js';

/**
 * Extracts tax-exclusive (net) unit price from a tax-inclusive price.
 * Keeps 6 decimals internally so multiplying by quantity + adding VAT matches the exact inclusive price.
 */
export function extractNetFromInclusive(inclusivePrice, taxRate = 15) {
  const inc = Math.max(0, parseDecimal(inclusivePrice, 0));
  const rate = Math.max(0, parseDecimal(taxRate, 0));
  if (rate <= 0) return roundExact(inc, 4);
  return roundExact(inc / (1 + rate / 100), 6);
}

/**
 * Computes tax-inclusive price from a tax-exclusive (net) unit price.
 */
export function computeInclusiveFromNet(netPrice, taxRate = 15) {
  const net = Math.max(0, parseDecimal(netPrice, 0));
  const rate = Math.max(0, parseDecimal(taxRate, 0));
  return roundExact(net * (1 + rate / 100), 2);
}

/**
 * Resolves the tax-exclusive unit price for an inventory product when added to an invoice.
 */
export function getProductInvoiceUnitPrice(product, overrideVatRate = null) {
  if (!product) return 0;
  const rate = overrideVatRate !== null && overrideVatRate !== undefined
    ? Math.max(0, parseDecimal(overrideVatRate, 15))
    : Math.max(0, parseDecimal(product.taxRate ?? 15, 15));

  if (product.priceIncludesTax && parseDecimal(product.priceInclusive, 0) > 0) {
    return extractNetFromInclusive(product.priceInclusive, rate);
  }
  return Math.max(0, parseDecimal(product.price, 0));
}

/**
 * Computes a single invoice line's exact net total (before VAT).
 */
export function calculateLineNetTotal(item) {
  const qty = Math.max(0, parseDecimal(item?.qty, 0));
  const price = Math.max(0, parseDecimal(item?.price, 0));
  const discount = Math.max(0, parseDecimal(item?.discount, 0));
  return Math.max(0, roundExact(qty * price - discount, 6));
}

/**
 * Master Invoice Totals Calculator — used everywhere (InvoicesHub, POSTerminal, AppContext, ReturnInvoiceModal).
 * Guarantees: subtotal + vatAmount === total (exact to 2 decimal places) with no rounding drift.
 */
export function calculateInvoiceTotals({
  items = [],
  discountTotal = 0,
  vatRate = 15,
  paymentMethod = 'cash',
  paidAmount = 0,
  type = 'tax_invoice',
}) {
  const rate = Math.max(0, parseDecimal(vatRate, 0));
  const invDiscount = Math.max(0, parseDecimal(discountTotal, 0));

  let rawSubtotalPrecise = 0;
  let allItemsInclusive = items.length > 0 && invDiscount === 0;
  let exactInclusiveTarget = 0;

  const normalizedItems = (items || []).map((item) => {
    const qty = Math.max(0, parseDecimal(item.qty, 0));
    const price = Math.max(0, parseDecimal(item.price, 0));
    const itemDiscount = Math.max(0, parseDecimal(item.discount, 0));
    const lineNetPrecise = Math.max(0, qty * price - itemDiscount);
    rawSubtotalPrecise += lineNetPrecise;

    if (item.priceIncludesTax && parseDecimal(item.priceInclusive, 0) > 0 && itemDiscount === 0) {
      exactInclusiveTarget += qty * parseDecimal(item.priceInclusive, 0);
    } else {
      allItemsInclusive = false;
    }

    return {
      ...item,
      qty,
      price: roundExact(price, 4),
      discount: roundExact(itemDiscount, 2),
      lineTotal: roundExact(lineNetPrecise, 2),
    };
  });

  const netBeforeVatPrecise = Math.max(0, rawSubtotalPrecise - invDiscount);
  let subtotal = roundExact(netBeforeVatPrecise, 2);
  let total;
  let vatAmount;

  if (allItemsInclusive && exactInclusiveTarget > 0) {
    // Reconcile against exact inclusive target so 3000 inclusive ALWAYS equals 3000.00!
    total = roundExact(exactInclusiveTarget, 2);
    subtotal = roundExact(total / (1 + rate / 100), 2);
    vatAmount = roundExact(total - subtotal, 2);
  } else {
    vatAmount = roundExact((netBeforeVatPrecise * rate) / 100, 2);
    total = roundExact(subtotal + vatAmount, 2);
  }

  const isCredit = paymentMethod === 'credit';
  const isDraftType = type === 'quotation' || type === 'purchase_order';
  const isCreditNote = type === 'credit_note';

  let resolvedPaid = total;
  let status = 'paid';

  if (isDraftType) {
    status = 'draft';
    resolvedPaid = 0;
  } else if (isCreditNote) {
    status = 'paid';
    resolvedPaid = total;
  } else if (isCredit) {
    const requestedPaid = Math.max(0, Math.min(total, parseDecimal(paidAmount, 0)));
    resolvedPaid = roundExact(requestedPaid, 2);
    if (resolvedPaid >= total && total > 0) status = 'paid';
    else if (resolvedPaid > 0) status = 'partial';
    else status = 'credit';
  } else {
    resolvedPaid = total;
    status = 'paid';
  }

  const remaining = Math.max(0, roundExact(total - resolvedPaid, 2));

  return {
    items: normalizedItems,
    rawSubtotal: roundExact(rawSubtotalPrecise, 2),
    discountTotal: roundExact(invDiscount, 2),
    subtotal,
    vatRate: rate,
    vatAmount,
    total,
    paidAmount: resolvedPaid,
    remaining,
    status,
  };
}
