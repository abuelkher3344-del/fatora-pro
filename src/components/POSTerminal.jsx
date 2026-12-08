import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import {
  ShoppingCart,
  Search,
  ScanBarcode,
  Plus,
  Minus,
  Trash2,
  CreditCard,
  Banknote,
  Building,
  Clock,
  Printer,
  X,
  Camera,
  Keyboard,
  Phone,
  User,
  PackagePlus,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { formatMoney } from '../utils/exportUtils';
import DecimalInput from './DecimalInput';
import { calculateInvoiceTotals, getProductInvoiceUnitPrice } from '../utils/invoiceMath';
import { parseDecimal } from '../utils/numberInput';

export default function POSTerminal() {
  const {
    lang,
    products,
    customers,
    company,
    activeBranchId,
    getNextPartyCode,
    createInvoice,
    saveParty,
    navigateTo,
    openInPrintStudio,
    showToast,
  } = useApp();

  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('ALL');
  const [cart, setCart] = useState([]);
  const [selectedCustomerId, setSelectedCustomerId] = useState('c-walkin');
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [quickItemName, setQuickItemName] = useState('');
  const [quickItemPrice, setQuickItemPrice] = useState('');
  const [paymentMethod, setPaymentMethod] = useState('cash');
  const [invoiceDiscount, setInvoiceDiscount] = useState('');
  const [isCheckingOut, setIsCheckingOut] = useState(false);
  const [scannerOpen, setScannerOpen] = useState(false);
  const [scannerStatus, setScannerStatus] = useState('');

  const searchRef = useRef(null);
  const videoRef = useRef(null);
  const streamRef = useRef(null);

  const categories = useMemo(
    () => ['ALL', ...Array.from(new Set(products.map((p) => p.category).filter(Boolean)))],
    [products]
  );

  const filteredProducts = useMemo(() => {
    const q = query.trim().toLowerCase();
    return products.filter((p) => {
      if (category !== 'ALL' && p.category !== category) return false;
      if (!q) return true;
      return (
        p.nameAr.toLowerCase().includes(q) ||
        (p.nameEn || '').toLowerCase().includes(q) ||
        (p.sku || '').toLowerCase().includes(q) ||
        (p.barcode || '').includes(q)
      );
    });
  }, [products, query, category]);

  const vatRate = Number(company.defaultVatRate ?? 15);

  const addToCart = useCallback(
    (product) => {
      const unitPriceExclTax = getProductInvoiceUnitPrice(product, vatRate);
      setCart((prev) => {
        const exists = prev.find((i) => i.productId === product.id);
        if (exists) {
          return prev.map((i) => (i.productId === product.id ? { ...i, qty: i.qty + 1 } : i));
        }
        return [
          ...prev,
          {
            productId: product.id,
            nameAr: product.nameAr,
            nameEn: product.nameEn,
            price: unitPriceExclTax,
            priceIncludesTax: Boolean(product.priceIncludesTax),
            priceInclusive: product.priceInclusive || 0,
            qty: 1,
            discount: 0,
          },
        ];
      });
    },
    [vatRate]
  );

  const updateQty = (productId, delta) => {
    setCart((prev) =>
      prev
        .map((i) => (i.productId === productId ? { ...i, qty: i.qty + delta } : i))
        .filter((i) => i.qty > 0)
    );
  };

  const handleBarcodeSubmit = (e) => {
    e.preventDefault();
    const code = query.trim();
    if (!code) return;
    const exact = products.find((p) => p.barcode === code || p.sku?.toLowerCase() === code.toLowerCase());
    if (exact) {
      addToCart(exact);
      setQuery('');
      showToast(`${lang === 'ar' ? 'تمت الإضافة بالباركود:' : 'Added via barcode:'} ${lang === 'ar' ? exact.nameAr : exact.nameEn}`);
    }
  };

  // Centralized Totals
  const totals = useMemo(
    () =>
      calculateInvoiceTotals({
        items: cart,
        discountTotal: parseDecimal(invoiceDiscount, 0),
        vatRate,
        paymentMethod,
        paidAmount: 0,
        type: 'simplified_invoice',
      }),
    [cart, invoiceDiscount, vatRate, paymentMethod]
  );
  const rawSubtotal = totals.rawSubtotal;
  const netBeforeVat = totals.subtotal;
  const vatAmount = totals.vatAmount;
  const grandTotal = totals.total;

  const handleSelectCustomer = (custId) => {
    setSelectedCustomerId(custId);
    const match = customers.find((c) => c.id === custId);
    if (match && match.id !== 'c-walkin') {
      setCustomerName(match.name || '');
      setCustomerPhone(match.phone || '');
    } else {
      setCustomerName('');
      setCustomerPhone('');
    }
  };

  const handleAddQuickItem = (e) => {
    e.preventDefault();
    const name = quickItemName.trim();
    const price = parseDecimal(quickItemPrice, 0);
    if (!name || price <= 0) return;
    addToCart({
      id: `quick-${Date.now()}`,
      nameAr: name,
      nameEn: name,
      price,
      priceIncludesTax: false,
    });
    setQuickItemName('');
    setQuickItemPrice('');
  };

  const handleCheckout = useCallback(
    async (goPrint = true) => {
      if (isCheckingOut) return;
      if (cart.length === 0) {
        showToast(lang === 'ar' ? 'السلة فارغة — أضف منتجات أولاً' : 'Cart is empty', 'error');
        return;
      }
      setIsCheckingOut(true);
      try {
      const selectedCust = customers.find((c) => c.id === selectedCustomerId);
      const finalName = customerName.trim() || selectedCust?.name || (lang === 'ar' ? 'عميل نقدي' : 'Walk-in');
      const finalPhone = customerPhone.trim() || selectedCust?.phone || '';

      // Auto-register customer in CRM if cashier entered a new name on the fly (especially for Credit / آجل sales!)
      let finalCustId = selectedCust?.id || 'c-walkin';
      let finalCustCode = selectedCust?.code || 'CUST-0000';
      if (customerName.trim() && finalCustId === 'c-walkin') {
        const existingMatch =
          (finalPhone && customers.find((c) => c.id !== 'c-walkin' && c.phone === finalPhone)) ||
          customers.find((c) => c.id !== 'c-walkin' && c.name.trim().toLowerCase() === finalName.toLowerCase());
        if (existingMatch) {
          finalCustId = existingMatch.id;
          finalCustCode = existingMatch.code || finalCustCode;
        } else {
          const savedCust = await saveParty('customer', {
            code: getNextPartyCode('customer'),
            name: finalName,
            phone: finalPhone,
            email: '',
            vatNumber: '',
            address: '',
            postalCode: '',
            balance: 0,
          });
          if (savedCust) {
            finalCustId = savedCust.id;
            finalCustCode = savedCust.code;
          }
        }
      }

      const inv = await createInvoice({
        type: selectedCust?.vatNumber ? 'tax_invoice' : 'simplified_invoice',
        branchId: activeBranchId,
        customerId: finalCustId,
        customerCode: finalCustCode,
        customerName: finalName,
        customerPhone: finalPhone,
        customerVat: selectedCust?.vatNumber || '',
        customerAddress: selectedCust?.address || '',
        customerPostalCode: selectedCust?.postalCode || '',
        paymentMethod,
        paidAmount: paymentMethod === 'credit' ? 0 : grandTotal,
        currency: company.defaultCurrency || 'SAR',
        vatRate,
        discountTotal: parseDecimal(invoiceDiscount, 0),
        items: cart,
        notes: lang === 'ar' ? 'مبيعات نقطة البيع السريعة (POS)' : 'Quick POS Sale',
      });
      if (!inv) return;
      setCart([]);
      setInvoiceDiscount('');
      setCustomerName('');
      setCustomerPhone('');
      setSelectedCustomerId('c-walkin');
      showToast(`${lang === 'ar' ? 'تم إصدار الإيصال الضريبي:' : 'Issued POS Receipt:'} ${inv.number}`);
      if (goPrint) openInPrintStudio(inv.id);
      } finally {
        setIsCheckingOut(false);
      }
    },
    [isCheckingOut, cart, customers, selectedCustomerId, customerName, customerPhone, getNextPartyCode, saveParty, createInvoice, activeBranchId, paymentMethod, grandTotal, company.defaultCurrency, vatRate, invoiceDiscount, lang, showToast, openInPrintStudio]
  );

  // Desktop Keyboard Shortcuts (F2 Search/Barcode, F4 Checkout, F8 Clear)
  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.key === 'F2') {
        e.preventDefault();
        searchRef.current?.focus();
      } else if (e.key === 'F4') {
        e.preventDefault();
        handleCheckout(true);
      } else if (e.key === 'F8') {
        e.preventDefault();
        setCart([]);
        setInvoiceDiscount(0);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleCheckout]);

  // Camera Barcode Scanner Lifecycle
  useEffect(() => {
    if (!scannerOpen) {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
      }
      return;
    }
    let cancelled = false;
    let rafId = null;
    (async () => {
      try {
        if (!navigator.mediaDevices?.getUserMedia) {
          setScannerStatus(lang === 'ar' ? 'الكاميرا غير متاحة — استخدم الاختبار السريع أو جهاز الباركود' : 'Camera unavailable — use quick scan or external scanner');
          return;
        }
        const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play();
        }
        if ('BarcodeDetector' in window) {
          const detector = new window.BarcodeDetector({ formats: ['ean_13', 'code_128', 'qr_code', 'upc_a'] });
          setScannerStatus(lang === 'ar' ? 'وجّه الكاميرا نحو باركود المنتج...' : 'Point camera at product barcode...');
          const scanLoop = async () => {
            if (cancelled || !videoRef.current) return;
            try {
              const codes = await detector.detect(videoRef.current);
              if (codes.length > 0) {
                const raw = codes[0].rawValue;
                const match = products.find((p) => p.barcode === raw || p.sku === raw);
                if (match) {
                  addToCart(match);
                  showToast(`${lang === 'ar' ? 'تم مسح المنتج:' : 'Scanned:'} ${match.nameAr}`);
                  setScannerOpen(false);
                  return;
                }
              }
            } catch {}
            rafId = requestAnimationFrame(scanLoop);
          };
          rafId = requestAnimationFrame(scanLoop);
        } else {
          setScannerStatus(lang === 'ar' ? 'الكاميرا تعمل — يدعم المتصفح المسح المباشر على أندرويد/Chrome، ويمكنك تجربة الباركود السريع بالأسفل' : 'Camera active — live BarcodeDetector supported on Chrome/Android, or tap quick test below');
        }
      } catch {
        setScannerStatus(lang === 'ar' ? 'لم يتم منح إذن الكاميرا — يمكنك تجربة أزرار المسح الفوري بالأسفل' : 'Camera permission unavailable — use instant barcode test buttons below');
      }
    })();
    return () => {
      cancelled = true;
      if (rafId) cancelAnimationFrame(rafId);
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
      }
    };
  }, [scannerOpen, products, addToCart, showToast, lang]);

  return (
    <div className="space-y-4 animate-slide-up">
      {/* Header + Shortcuts Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-black text-slate-900 dark:text-white flex items-center gap-2.5">
            <span className="w-10 h-10 rounded-2xl bg-gradient-to-br from-teal-600 to-emerald-600 text-white flex items-center justify-center shadow-md">
              <ShoppingCart className="w-5 h-5" />
            </span>
            {lang === 'ar' ? 'نقطة البيع السريعة (POS Cashier)' : 'Fast POS Cashier Terminal'}
          </h1>
        </div>
        <div className="hidden md:flex items-center gap-2 text-[11px] font-bold text-slate-500 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 px-3.5 py-2 rounded-2xl">
          <Keyboard className="w-4 h-4 text-teal-600" />
          <span><kbd className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800">F2</kbd> {lang === 'ar' ? 'باركود/بحث' : 'Search'}</span>
          <span>•</span>
          <span><kbd className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800">F4</kbd> {lang === 'ar' ? 'إتمام وطباعة' : 'Checkout'}</span>
          <span>•</span>
          <span><kbd className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800">F8</kbd> {lang === 'ar' ? 'تفريغ' : 'Clear'}</span>
        </div>
      </div>

      {/* Responsive Split Cashier Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left/Start: Search, Barcode Scanner & Product Tiles */}
        <div className="lg:col-span-7 xl:col-span-8 space-y-4">
          <form onSubmit={handleBarcodeSubmit} className="flex gap-2">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute start-3.5 top-1/2 -translate-y-1/2" />
              <input
                ref={searchRef}
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={
                  lang === 'ar'
                    ? 'امسح الباركود (أو اكتب اسم المنتج / SKU) ثم اضغط Enter...'
                    : 'Scan barcode or search product name / SKU...'
                }
                className="w-full ps-10 pe-4 py-3 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-sm font-bold focus:outline-none focus:ring-2 focus:ring-teal-500"
              />
            </div>
            <button
              type="button"
              onClick={() => setScannerOpen(true)}
              className="inline-flex items-center gap-2 px-4 py-3 rounded-2xl bg-slate-900 dark:bg-teal-600 hover:opacity-90 text-white font-extrabold text-xs sm:text-sm shrink-0 transition"
            >
              <ScanBarcode className="w-5 h-5" />
              <span className="hidden sm:inline">{lang === 'ar' ? 'مسح بالكاميرا' : 'Scan Barcode'}</span>
            </button>
          </form>

          {/* Category Filter Chips */}
          <div className="flex flex-wrap gap-2">
            {categories.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setCategory(cat)}
                className={`px-3.5 py-1.5 rounded-xl text-xs font-extrabold transition ${
                  category === cat
                    ? 'bg-teal-600 text-white shadow-sm'
                    : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300'
                }`}
              >
                {cat === 'ALL' ? (lang === 'ar' ? 'كل التصنيفات' : 'All Categories') : cat}
              </button>
            ))}
          </div>

          {/* Quick Custom Item Entry (works instantly even with an empty catalog) */}
          <form onSubmit={handleAddQuickItem} className="enterprise-card rounded-2xl p-3 flex flex-wrap sm:flex-nowrap items-center gap-2">
            <input
              type="text"
              value={quickItemName}
              onChange={(e) => setQuickItemName(e.target.value)}
              placeholder={lang === 'ar' ? 'إضافة بند/خدمة سريعة مباشرة للسلة...' : 'Quick add custom item/service to cart...'}
              className="flex-1 min-w-[160px] px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-bold"
            />
            <DecimalInput
              min={0}
              decimals={4}
              value={quickItemPrice}
              onChange={(val) => setQuickItemPrice(val)}
              placeholder={lang === 'ar' ? 'السعر' : 'Price'}
              className="w-24 px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-bold text-center font-mono"
            />
            <button
              type="submit"
              className="px-3.5 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-extrabold flex items-center gap-1 shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{lang === 'ar' ? 'أضف' : 'Add'}</span>
            </button>
          </form>

          {/* Product Grid */}
          {filteredProducts.length === 0 ? (
            <div className="enterprise-card rounded-3xl p-8 text-center space-y-3">
              <PackagePlus className="w-10 h-10 text-teal-600 mx-auto opacity-75" />
              <h3 className="font-black text-sm text-slate-800 dark:text-white">
                {lang === 'ar' ? 'كتالوج المنتجات فارغ حالياً' : 'Your Product Catalog is Empty'}
              </h3>
              <p className="text-xs text-slate-500 max-w-md mx-auto">
                {lang === 'ar'
                  ? 'يمكنك إضافة منتجاتك في شاشة المخزون لتظهر هنا بأسعارها وباركودها، أو استخدم شريط "إضافة بند سريع" بالأعلى للبيع فوراً.'
                  : 'Add products in Inventory to sell by click/barcode, or use the Quick Add bar above right away.'}
              </p>
              <button
                type="button"
                onClick={() => navigateTo('inventory')}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-extrabold"
              >
                <Plus className="w-4 h-4" />
                {lang === 'ar' ? 'إضافة أول منتج في المخزون' : 'Add First Product'}
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              {filteredProducts.map((prod) => {
                const stock = prod.stockByBranch?.[activeBranchId] ?? 0;
                return (
                  <button
                    key={prod.id}
                    type="button"
                    onClick={() => addToCart(prod)}
                    className="enterprise-card rounded-2xl p-3.5 text-start hover:border-teal-500 hover:shadow-md active:scale-[0.98] transition flex flex-col justify-between gap-2.5"
                  >
                    <div>
                      <div className="flex items-center justify-between gap-1 mb-1">
                        <span className="text-[10px] font-mono font-bold text-slate-400">{prod.sku}</span>
                        <span
                          className={`text-[10px] font-extrabold px-2 py-0.5 rounded-md ${
                            stock < 10
                              ? 'bg-rose-100 text-rose-700 dark:bg-rose-950 dark:text-rose-300'
                              : 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                          }`}
                        >
                          {stock > 500 ? '∞' : stock}
                        </span>
                      </div>
                      <h3 className="font-extrabold text-xs sm:text-sm text-slate-900 dark:text-white line-clamp-2 leading-snug">
                        {lang === 'ar' ? prod.nameAr : prod.nameEn}
                      </h3>
                    </div>
                    <div className="flex items-center justify-between pt-2 border-t border-slate-100 dark:border-slate-800">
                      <div>
                        <span className="font-black text-sm text-teal-700 dark:text-teal-400 tabular-nums block">
                          {formatMoney(prod.priceIncludesTax ? (prod.priceInclusive ?? prod.price) : prod.price, company.defaultCurrency, lang)}
                        </span>
                        {prod.priceIncludesTax && (
                          <span className="text-[9px] font-bold text-slate-400">
                            {lang === 'ar' ? 'شامل الضريبة' : 'Incl. VAT'}
                          </span>
                        )}
                      </div>
                      <span className="w-7 h-7 rounded-xl bg-teal-600 text-white flex items-center justify-center">
                        <Plus className="w-4 h-4" />
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Right/End: Live Cashier Cart */}
        <div className="lg:col-span-5 xl:col-span-4 enterprise-card rounded-3xl p-4 sm:p-5 space-y-4 lg:sticky lg:top-20">
          <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
            <h2 className="font-black text-base text-slate-900 dark:text-white">
              {lang === 'ar' ? `سلة المبيعات (${cart.reduce((s, i) => s + i.qty, 0)})` : `Cart (${cart.reduce((s, i) => s + i.qty, 0)})`}
            </h2>
            {cart.length > 0 && (
              <button
                type="button"
                onClick={() => setCart([])}
                className="text-xs font-bold text-rose-500 hover:underline"
              >
                {lang === 'ar' ? 'تفريغ' : 'Clear'}
              </button>
            )}
          </div>

          {/* Customer Selector + Direct Customer Name & Phone Inputs */}
          <div className="space-y-2 p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200/80 dark:border-slate-700/70">
            <select
              value={selectedCustomerId}
              onChange={(e) => handleSelectCustomer(e.target.value)}
              className="w-full px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-extrabold"
            >
              {customers.map((c) => (
                <option key={c.id} value={c.id}>
                  👤 {c.name} {c.phone ? `(${c.phone})` : ''}
                </option>
              ))}
            </select>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <div className="relative">
                <User className="w-3.5 h-3.5 text-slate-400 absolute start-2.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  placeholder={lang === 'ar' ? 'اسم العميل (اختياري)' : 'Customer Name'}
                  className="w-full ps-8 pe-2.5 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-bold"
                />
              </div>
              <div dir="ltr" className="relative">
                <Phone className="w-3.5 h-3.5 text-teal-600 absolute left-2.5 top-1/2 -translate-y-1/2" />
                <input
                  type="tel"
                  value={customerPhone}
                  onChange={(e) => setCustomerPhone(e.target.value)}
                  placeholder={lang === 'ar' ? '05xxxxxxxx / +966...' : 'Customer Phone'}
                  className="w-full pl-8 pr-2.5 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-mono font-bold"
                />
              </div>
            </div>
          </div>

          {/* Cart Items */}
          <div className="space-y-2 max-h-[260px] overflow-y-auto pe-1">
            {cart.length === 0 ? (
              <div className="py-10 text-center text-xs font-bold text-slate-400">
                {lang === 'ar' ? 'اختر منتجات من القائمة أو امسح الباركود للبدء' : 'Tap products or scan a barcode to start billing'}
              </div>
            ) : (
              cart.map((item) => (
                <div
                  key={item.productId}
                  className="p-2.5 rounded-2xl bg-slate-50 dark:bg-slate-800/70 flex items-center justify-between gap-2"
                >
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-extrabold truncate">{lang === 'ar' ? item.nameAr : item.nameEn}</p>
                    <p className="text-[11px] font-bold text-teal-600 dark:text-teal-400 tabular-nums">
                      {(item.qty * item.price).toFixed(2)} {company.defaultCurrency}
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => updateQty(item.productId, -1)}
                      className="w-7 h-7 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 flex items-center justify-center"
                    >
                      <Minus className="w-3.5 h-3.5" />
                    </button>
                    <span className="w-6 text-center text-xs font-black">{item.qty}</span>
                    <button
                      type="button"
                      onClick={() => updateQty(item.productId, 1)}
                      className="w-7 h-7 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 flex items-center justify-center"
                    >
                      <Plus className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => updateQty(item.productId, -item.qty)}
                      className="p-1.5 text-rose-500"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>

          {/* Discount & Payment Method */}
          <div className="space-y-2.5 pt-2 border-t border-slate-100 dark:border-slate-800">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold text-slate-500">{lang === 'ar' ? 'خصم إضافي:' : 'Discount:'}</span>
              <DecimalInput
                min={0}
                decimals={2}
                placeholder="0.00"
                value={invoiceDiscount}
                onChange={(val) => setInvoiceDiscount(val)}
                className="w-24 px-2.5 py-1.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-bold text-end font-mono"
              />
            </div>

            {/* Direct Primary Payment Mode: Cash vs Credit (plus Card & Transfer) */}
            <div className="space-y-1.5">
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setPaymentMethod('cash')}
                  className={`flex items-center justify-center gap-1.5 py-2.5 px-2.5 rounded-xl border-2 text-xs font-black transition ${
                    paymentMethod === 'cash'
                      ? 'border-emerald-600 bg-emerald-50 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 shadow-xs'
                      : 'border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400'
                  }`}
                >
                  <Banknote className="w-4 h-4" />
                  <span>{lang === 'ar' ? 'نقدي (Cash)' : 'Cash'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setPaymentMethod('credit')}
                  className={`flex items-center justify-center gap-1.5 py-2.5 px-2.5 rounded-xl border-2 text-xs font-black transition ${
                    paymentMethod === 'credit'
                      ? 'border-amber-500 bg-amber-50 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 shadow-xs'
                      : 'border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400'
                  }`}
                >
                  <Clock className="w-4 h-4" />
                  <span>{lang === 'ar' ? 'آجل (Credit)' : 'Credit'}</span>
                </button>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setPaymentMethod('card')}
                  className={`flex items-center justify-center gap-1.5 py-1.5 px-2 rounded-xl border text-[11px] font-extrabold transition ${
                    paymentMethod === 'card'
                      ? 'border-teal-600 bg-teal-50 dark:bg-teal-950/60 text-teal-700 dark:text-teal-300'
                      : 'border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400'
                  }`}
                >
                  <CreditCard className="w-3.5 h-3.5" />
                  <span>{lang === 'ar' ? 'شبكة / مدى' : 'Card / Mada'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setPaymentMethod('transfer')}
                  className={`flex items-center justify-center gap-1.5 py-1.5 px-2 rounded-xl border text-[11px] font-extrabold transition ${
                    paymentMethod === 'transfer'
                      ? 'border-teal-600 bg-teal-50 dark:bg-teal-950/60 text-teal-700 dark:text-teal-300'
                      : 'border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400'
                  }`}
                >
                  <Building className="w-3.5 h-3.5" />
                  <span>{lang === 'ar' ? 'تحويل بنكي' : 'Bank Transfer'}</span>
                </button>
              </div>
            </div>
          </div>

          {/* Totals Box */}
          <div className="p-3.5 rounded-2xl bg-slate-900 dark:bg-slate-950 text-white space-y-1.5 text-xs">
            <div className="flex justify-between text-slate-300">
              <span>{lang === 'ar' ? 'قبل الضريبة:' : 'Subtotal:'}</span>
              <span className="tabular-nums">{formatMoney(netBeforeVat, company.defaultCurrency, lang)}</span>
            </div>
            <div className="flex justify-between text-slate-300">
              <span>{lang === 'ar' ? `الضريبة (${vatRate}%):` : `VAT (${vatRate}%):`}</span>
              <span className="tabular-nums">{formatMoney(vatAmount, company.defaultCurrency, lang)}</span>
            </div>
            <div className="flex justify-between pt-2 border-t border-slate-700 text-base font-black text-amber-300">
              <span>{lang === 'ar' ? 'الإجمالي:' : 'Total:'}</span>
              <span className="tabular-nums">{formatMoney(grandTotal, company.defaultCurrency, lang)}</span>
            </div>
          </div>

          <button
            type="button"
            disabled={cart.length === 0}
            onClick={() => handleCheckout(true)}
            className="w-full py-3.5 rounded-2xl bg-gradient-to-r from-teal-600 to-emerald-600 hover:brightness-110 disabled:opacity-50 text-white font-black text-sm shadow-lg shadow-teal-600/25 flex items-center justify-center gap-2 transition"
          >
            <Printer className="w-4 h-4" />
            <span>{lang === 'ar' ? 'إتمام البيع وطباعة الإيصال (F4)' : 'Complete Sale & Print (F4)'}</span>
          </button>
        </div>
      </div>

      {/* Camera Barcode Scanner Modal */}
      {scannerOpen && (
        <div className="fixed inset-0 z-[70] bg-slate-950/75 backdrop-blur-sm flex items-center justify-center p-4 pb-20 sm:pb-4">
          <div className="w-full max-w-md max-h-[82vh] overflow-y-auto bg-white dark:bg-slate-900 rounded-3xl p-5 space-y-4 shadow-2xl animate-pop-in">
            <div className="flex items-center justify-between">
              <h3 className="font-black text-base flex items-center gap-2">
                <Camera className="w-5 h-5 text-teal-600" />
                {lang === 'ar' ? 'قارئ الباركود بالكاميرا' : 'Camera Barcode Scanner'}
              </h3>
              <button onClick={() => setScannerOpen(false)} className="p-2 rounded-xl bg-slate-100 dark:bg-slate-800">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="relative rounded-2xl overflow-hidden bg-slate-950 aspect-video flex items-center justify-center">
              <video ref={videoRef} muted playsInline className="w-full h-full object-cover" />
              <div className="pointer-events-none absolute inset-x-10 h-0.5 bg-teal-400 shadow-[0_0_12px_#2dd4bf]" />
            </div>

            <p className="text-xs font-bold text-center text-slate-600 dark:text-slate-300">{scannerStatus}</p>

            {/* Quick Barcode Simulation Buttons for instant testing */}
            <div className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-2">
              <p className="text-[11px] font-bold text-slate-400">
                {lang === 'ar' ? 'محاكاة مسح باركود سريع للتجربة الفورية:' : 'Quick test scan:'}
              </p>
              <div className="flex flex-wrap gap-2">
                {products.slice(0, 3).map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => {
                      addToCart(p);
                      showToast(`${lang === 'ar' ? 'تم المسح:' : 'Scanned:'} ${p.nameAr}`);
                      setScannerOpen(false);
                    }}
                    className="px-3 py-1.5 rounded-xl bg-teal-50 dark:bg-teal-950 text-teal-700 dark:text-teal-300 text-[11px] font-extrabold"
                  >
                    📊 {p.barcode}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
