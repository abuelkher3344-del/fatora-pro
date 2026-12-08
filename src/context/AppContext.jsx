import React, { createContext, useContext, useState, useEffect, useCallback, useMemo, useRef } from 'react';
import {
  db,
  initCleanDatabase,
  clearAllBusinessData,
  loadOptionalDemoData,
  readCompanyFromLocalStorage,
  saveCompanyToLocalStorage,
  readPrinterFromLocalStorage,
  savePrinterToLocalStorage,
  DEFAULT_COMPANY,
  DEFAULT_PRINTER,
  DEFAULT_SYNC,
} from '../db/database';
import { UI_TEXT, ROLES, DOC_TYPES } from '../i18n/translations';
import { DEFAULT_GEMINI_MODEL } from '../services/geminiService';
import {
  pushAndPullCloudSync,
  mergeSnapshotIntoDB,
  enqueueSyncOperation,
  getPendingSyncCount,
} from '../services/syncEngine';
import {
  createLocalAutoBackup,
  listLocalAutoBackups,
  downloadBackupNow,
} from '../services/backupService';
import { calculateInvoiceTotals } from '../utils/invoiceMath';
import {
  DEFAULT_SECURITY_CONFIG,
  verifyPassword,
  hashPassword,
} from '../utils/securityLicense';
import { ACTIVE_TENANT_ID, tenantKey } from '../utils/tenantManager';

const AppContext = createContext(null);

export function AppProvider({ children }) {
  const [ready, setReady] = useState(false);
  const [lang, setLang] = useState(() => localStorage.getItem('fp_lang') || 'ar');
  const [theme, setTheme] = useState(() => localStorage.getItem('fp_theme') || 'light');
  const [activeTab, setActiveTab] = useState(() => {
    const h = window.location.hash.replace('#', '').trim();
    const valid = ['dashboard', 'pos', 'invoices', 'returns', 'inventory', 'parties', 'printer', 'reports', 'team', 'ai', 'settings'];
    return valid.includes(h) ? h : 'dashboard';
  });

  // IndexedDB state mirrors
  const [invoices, setInvoices] = useState([]);
  const [products, setProducts] = useState([]);
  const [customers, setCustomers] = useState([]);
  const [suppliers, setSuppliers] = useState([]);
  const [expenses, setExpenses] = useState([]);
  const [vouchers, setVouchers] = useState([]);
  const [branches, setBranches] = useState([]);
  const [stockTransfers, setStockTransfers] = useState([]);
  const [users, setUsers] = useState([]);
  const [auditLogs, setAuditLogs] = useState([]);

  const [company, setCompany] = useState(() => readCompanyFromLocalStorage() || DEFAULT_COMPANY);
  const [printerSettings, setPrinterSettings] = useState(() => readPrinterFromLocalStorage() || DEFAULT_PRINTER);
  const [syncSettings, setSyncSettings] = useState(DEFAULT_SYNC);
  const [securityConfig, setSecurityConfig] = useState(DEFAULT_SECURITY_CONFIG);
  const [pendingSyncCount, setPendingSyncCount] = useState(0);
  const [autoBackups, setAutoBackups] = useState([]);

  // Session Auth State (smooth launch by default; optional password gate when requireLoginOnStart is enabled)
  const SESSION_AUTH_KEY = tenantKey('fp_session_auth_user_v1');
  const [isAuthenticated, setIsAuthenticated] = useState(false);

  // Active RBAC User & Active Branch
  const [activeUserId, setActiveUserId] = useState(() => {
    try {
      return sessionStorage.getItem(SESSION_AUTH_KEY) || localStorage.getItem(tenantKey('fp_active_user')) || 'u-admin';
    } catch {
      return 'u-admin';
    }
  });
  const [activeBranchId, setActiveBranchId] = useState(() => localStorage.getItem(tenantKey('fp_active_branch')) || 'br-main');
  const invoiceSubmitLockRef = useRef(false);

  // Gemini AI config
  const [apiKey, setApiKey] = useState(() => localStorage.getItem('fp_gemini_api_key') || '');
  const [aiModel, setAiModel] = useState(() => localStorage.getItem('fp_gemini_model') || DEFAULT_GEMINI_MODEL);
  const [manualDemoMode, setManualDemoMode] = useState(() => localStorage.getItem('fp_demo_mode') === 'true');

  // Print Studio selected invoice + hardware printer connection
  const [selectedPrintInvoiceId, setSelectedPrintInvoiceId] = useState(null);
  const [hardwarePrinter, setHardwarePrinter] = useState(null);
  // Active return invoice target when opening Return Modal from any page
  const [returnModalInvoiceId, setReturnModalInvoiceId] = useState(null);

  // Network, Sync & PWA Install state
  const [isOnline, setIsOnline] = useState(() => (typeof navigator !== 'undefined' ? navigator.onLine : true));
  const [syncStatus, setSyncStatus] = useState('idle'); // idle | syncing | synced | error
  const [toast, setToast] = useState(null);
  const [installPrompt, setInstallPrompt] = useState(null);
  const [isInstalled, setIsInstalled] = useState(() =>
    typeof window !== 'undefined' ? window.matchMedia('(display-mode: standalone)').matches : false
  );

  const effectiveDemoMode = !apiKey.trim() || manualDemoMode;

  const showToast = useCallback((message, type = 'success') => {
    setToast({ id: Date.now(), message, type });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 3400);
    return () => clearTimeout(t);
  }, [toast]);

  const reloadAllFromDB = useCallback(async () => {
    const [invs, prods, custs, supps, exps, vouchs, brs, trs, usrs, logs, compRow, printRow, syncRow, secRow, pendingCount, backups] = await Promise.all([
      db.invoices.orderBy('date').reverse().toArray(),
      db.products.toArray(),
      db.customers.toArray(),
      db.suppliers.toArray(),
      db.expenses.orderBy('date').reverse().toArray(),
      db.vouchers.orderBy('date').reverse().toArray(),
      db.branches.toArray(),
      db.stockTransfers.orderBy('date').reverse().toArray(),
      db.users.toArray(),
      db.auditLogs.orderBy('id').reverse().limit(250).toArray(),
      db.kvStore.get('company'),
      db.kvStore.get('printer'),
      db.kvStore.get('sync'),
      db.kvStore.get('security'),
      getPendingSyncCount(),
      listLocalAutoBackups(),
    ]);

    setInvoices(invs);
    setProducts(prods);
    setCustomers(custs);
    setSuppliers(supps);
    setExpenses(exps);
    setVouchers(vouchs);
    setBranches(brs);
    setStockTransfers(trs);
    setUsers(usrs);
    setAuditLogs(logs);
    setPendingSyncCount(pendingCount);
    setAutoBackups(backups);
    const lsComp = readCompanyFromLocalStorage();
    if (compRow?.value) {
      const mergedComp = { ...DEFAULT_COMPANY, ...compRow.value, ...(lsComp || {}) };
      setCompany(mergedComp);
    } else if (lsComp) {
      setCompany(lsComp);
    }
    const lsPrint = readPrinterFromLocalStorage();
    if (printRow?.value) {
      setPrinterSettings({ ...DEFAULT_PRINTER, ...printRow.value, ...(lsPrint || {}) });
    } else if (lsPrint) {
      setPrinterSettings(lsPrint);
    }
    if (syncRow?.value) setSyncSettings({ ...DEFAULT_SYNC, ...syncRow.value });
    if (secRow?.value) setSecurityConfig({ ...DEFAULT_SECURITY_CONFIG, ...secRow.value });
  }, []);

  // Boot DB & detect QR Sync pairing parameters in URL
  useEffect(() => {
    let mounted = true;
    (async () => {
      await initCleanDatabase();
      const params = new URLSearchParams(window.location.search);
      const urlSyncCode = params.get('syncCode');
      if (urlSyncCode) {
        const curSync = (await db.kvStore.get('sync'))?.value || DEFAULT_SYNC;
        const updatedSync = {
          ...curSync,
          syncCode: urlSyncCode,
          provider: params.get('provider') || curSync.provider,
          cloudUrl: params.get('cloudUrl') || curSync.cloudUrl,
        };
        await db.kvStore.put({ key: 'sync', value: updatedSync, updatedAt: new Date().toISOString() });
      }
      await reloadAllFromDB();
      const secRow = (await db.kvStore.get('security'))?.value;
      const requireOnStart = Boolean(secRow?.requireLoginOnStart);
      let hasSession = false;
      try {
        hasSession = Boolean(sessionStorage.getItem(SESSION_AUTH_KEY));
      } catch {}
      if (mounted) {
        setIsAuthenticated(!requireOnStart || hasSession);
        setReady(true);
      }
    })();
    return () => {
      mounted = false;
    };
  }, [reloadAllFromDB]);

  // Apply RTL/LTR and Theme
  useEffect(() => {
    document.documentElement.lang = lang;
    document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr';
    localStorage.setItem('fp_lang', lang);
  }, [lang]);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
    localStorage.setItem('fp_theme', theme);
  }, [theme]);

  useEffect(() => {
    localStorage.setItem(tenantKey('fp_active_user'), activeUserId);
  }, [activeUserId]);

  useEffect(() => {
    localStorage.setItem(tenantKey('fp_active_branch'), activeBranchId);
  }, [activeBranchId]);

  // Automatic Periodic Backup (every 30 minutes) + Safety Backup on Window Unload
  useEffect(() => {
    if (!ready) return;
    const interval = setInterval(() => {
      createLocalAutoBackup('periodic').then(() => reloadAllFromDB());
    }, 30 * 60 * 1000);
    const onBeforeUnload = () => {
      createLocalAutoBackup('on_close');
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => {
      clearInterval(interval);
      window.removeEventListener('beforeunload', onBeforeUnload);
    };
  }, [ready, reloadAllFromDB]);

  useEffect(() => {
    if (apiKey) localStorage.setItem('fp_gemini_api_key', apiKey);
    else localStorage.removeItem('fp_gemini_api_key');
  }, [apiKey]);

  useEffect(() => {
    localStorage.setItem('fp_gemini_model', aiModel);
  }, [aiModel]);

  useEffect(() => {
    localStorage.setItem('fp_demo_mode', String(manualDemoMode));
  }, [manualDemoMode]);

  // Sync Hash Navigation
  useEffect(() => {
    const onHash = () => {
      const h = window.location.hash.replace('#', '').trim();
      const valid = ['dashboard', 'pos', 'invoices', 'returns', 'inventory', 'parties', 'printer', 'reports', 'team', 'ai', 'settings'];
      if (valid.includes(h)) setActiveTab(h);
    };
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  const navigateTo = useCallback((tab) => {
    setActiveTab(tab);
    window.location.hash = tab;
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  // Multi-tab BroadcastChannel live sync listener
  useEffect(() => {
    if (typeof BroadcastChannel === 'undefined' || !syncSettings.syncCode) return;
    const code = syncSettings.syncCode.replace(/[^A-Za-z0-9_-]/g, '');
    const ch = new BroadcastChannel(`fatora-sync-${code}`);
    ch.onmessage = async (ev) => {
      if (ev.data?.type === 'SYNC_SNAPSHOT' && ev.data.snapshot) {
        await mergeSnapshotIntoDB(ev.data.snapshot);
        await reloadAllFromDB();
        setSyncStatus('synced');
      }
    };
    return () => ch.close();
  }, [syncSettings.syncCode, reloadAllFromDB]);

  const runSyncNow = useCallback(
    async (silent = false) => {
      if (!navigator.onLine && syncSettings.provider !== 'local_channel') {
        if (!silent) showToast(lang === 'ar' ? 'أنت غير متصل — ستتم المزامنة تلقائياً عند عودة الإنترنت' : 'Offline — will auto-sync when online', 'info');
        return;
      }
      setSyncStatus('syncing');
      try {
        const res = await pushAndPullCloudSync(syncSettings);
        const nextSync = { ...syncSettings, lastSyncedAt: res.syncedAt };
        await db.kvStore.put({ key: 'sync', value: nextSync, updatedAt: res.syncedAt });
        setSyncSettings(nextSync);
        await reloadAllFromDB();
        setSyncStatus('synced');
        if (!silent) {
          showToast(lang === 'ar' ? 'تمت مزامنة البيانات بنجاح!' : 'Cloud sync completed!');
        }
      } catch (err) {
        setSyncStatus('error');
        if (!silent) showToast(err?.message || 'Sync error', 'error');
      }
    },
    [syncSettings, reloadAllFromDB, showToast, lang]
  );

  // Online/Offline + Auto Sync on Reconnect + PWA Install Prompt
  useEffect(() => {
    const onOnline = () => {
      setIsOnline(true);
      if (syncSettings.autoSync) runSyncNow(true);
    };
    const onOffline = () => setIsOnline(false);
    const onInstallPrompt = (e) => {
      e.preventDefault();
      setInstallPrompt(e);
    };
    const onInstalled = () => {
      setInstallPrompt(null);
      setIsInstalled(true);
    };
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    window.addEventListener('beforeinstallprompt', onInstallPrompt);
    window.addEventListener('appinstalled', onInstalled);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
      window.removeEventListener('beforeinstallprompt', onInstallPrompt);
      window.removeEventListener('appinstalled', onInstalled);
    };
  }, [syncSettings.autoSync, runSyncNow]);

  const activeUser = useMemo(
    () => users.find((u) => u.id === activeUserId) || users[0] || { id: 'u-admin', name: 'Admin', role: 'admin', branchId: 'br-main' },
    [users, activeUserId]
  );

  const canAccess = useCallback(
    (tabId) => {
      const roleDef = ROLES[activeUser?.role] || ROLES.admin;
      return roleDef.permissions.includes(tabId);
    },
    [activeUser]
  );

  const logAudit = useCallback(
    async (action, entity, details) => {
      await db.auditLogs.add({
        timestamp: new Date().toISOString(),
        userId: activeUser.id,
        userName: activeUser.name,
        role: activeUser.role,
        action,
        entity,
        details,
      });
    },
    [activeUser]
  );

  // ---------- Enterprise Sequential Code Generators ----------
  const getNextDocumentNumber = useCallback(
    (docType = 'tax_invoice') => {
      const docMeta = DOC_TYPES[docType] || DOC_TYPES.tax_invoice;
      const year = new Date().getFullYear();
      const prefixStr = `${docMeta.prefix}-${year}-`;
      let maxSeq = 1000;
      invoices.forEach((inv) => {
        if (typeof inv.number === 'string' && inv.number.startsWith(prefixStr)) {
          const n = parseInt(inv.number.slice(prefixStr.length), 10);
          if (!Number.isNaN(n) && n > maxSeq) maxSeq = n;
        }
      });
      return `${prefixStr}${maxSeq + 1}`;
    },
    [invoices]
  );

  const getNextPartyCode = useCallback(
    (partyType = 'customer') => {
      const list = partyType === 'supplier' ? suppliers : customers;
      const prefix = partyType === 'supplier' ? 'SUP-' : 'CUST-';
      let maxNum = 0;
      list.forEach((p) => {
        if (typeof p.code === 'string' && p.code.startsWith(prefix)) {
          const n = parseInt(p.code.slice(prefix.length), 10);
          if (!Number.isNaN(n) && n > maxNum) maxNum = n;
        }
      });
      return `${prefix}${String(maxNum + 1).padStart(4, '0')}`;
    },
    [customers, suppliers]
  );

  // ---------- Enterprise CRUD Operations ----------
  const createInvoice = useCallback(
    async (payload) => {
      if (invoiceSubmitLockRef.current) {
        return null;
      }
      invoiceSubmitLockRef.current = true;
      try {
        const docMeta = DOC_TYPES[payload.type] || DOC_TYPES.tax_invoice;
        const nowIso = new Date().toISOString();
        const vatRate = Number(payload.vatRate ?? company.defaultVatRate ?? 15);
        const calc = calculateInvoiceTotals({
          items: payload.items || [],
          discountTotal: payload.discountTotal || 0,
          vatRate,
          paymentMethod: payload.paymentMethod || 'cash',
          paidAmount: payload.paidAmount || 0,
          type: payload.type || 'tax_invoice',
        });

        const isCredit = payload.paymentMethod === 'credit';
        const isDraftType = payload.type === 'quotation' || payload.type === 'purchase_order';
        const isCreditNote = payload.type === 'credit_note';

        const invoiceNumber =
          payload.number && String(payload.number).trim()
            ? String(payload.number).trim()
            : getNextDocumentNumber(payload.type || 'tax_invoice');

        const newInv = {
          id: `inv-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          number: invoiceNumber,
          type: payload.type || 'tax_invoice',
          status: calc.status,
          branchId: payload.branchId || activeBranchId,
          customerId: payload.customerId || 'c-walkin',
          customerCode: payload.customerCode || '',
          customerName: payload.customerName || (lang === 'ar' ? 'عميل نقدي' : 'Walk-in Customer'),
          customerPhone: payload.customerPhone || '',
          customerVat: payload.customerVat || '',
          customerAddress: payload.customerAddress || '',
          customerPostalCode: payload.customerPostalCode || '',
          date: payload.date || nowIso,
          dueDate: payload.dueDate || nowIso,
          currency: payload.currency || company.defaultCurrency || 'SAR',
          vatRate: calc.vatRate,
          paymentMethod: payload.paymentMethod || 'cash',
          discountTotal: calc.discountTotal,
          subtotal: calc.subtotal,
          vatAmount: calc.vatAmount,
          total: calc.total,
          paidAmount: calc.paidAmount,
          createdBy: activeUser.name,
          notes: payload.notes || '',
          originalInvoiceId: payload.originalInvoiceId || '',
          originalInvoiceNumber: payload.originalInvoiceNumber || '',
          returnReason: payload.returnReason || '',
          returnMode: payload.returnMode || '',
          items: calc.items,
          updatedAt: nowIso,
        };

        await db.invoices.put(newInv);

        // Deduct branch stock for sales invoices (or return stock for credit_note)
        if (newInv.type === 'tax_invoice' || newInv.type === 'simplified_invoice' || newInv.type === 'credit_note') {
          const multiplier = newInv.type === 'credit_note' ? 1 : -1;
          for (const item of newInv.items) {
            let prod = item.productId ? await db.products.get(item.productId) : null;
            if (!prod && item.nameAr) {
              const allProds = await db.products.toArray();
              prod = allProds.find((p) => p.nameAr === item.nameAr || (item.nameEn && p.nameEn === item.nameEn)) || null;
            }
            if (prod && prod.stockByBranch) {
              const curQty = Number(prod.stockByBranch[newInv.branchId] || 0);
              if (curQty < 900) {
                prod.stockByBranch[newInv.branchId] = Math.max(0, Number((curQty + multiplier * Number(item.qty || 0)).toFixed(4)));
                prod.updatedAt = nowIso;
                await db.products.put(prod);
              }
            }
          }
        }

        // Update customer receivable balance for unpaid/credit/partial sales invoices
        const unpaidDelta = calc.remaining;
        if (isCredit && !isDraftType && !isCreditNote && unpaidDelta > 0 && newInv.customerId && newInv.customerId !== 'c-walkin') {
          const cust = await db.customers.get(newInv.customerId);
          if (cust) {
            cust.balance = Number(((cust.balance || 0) + unpaidDelta).toFixed(2));
            cust.updatedAt = nowIso;
            await db.customers.put(cust);
          }
        }

        await enqueueSyncOperation('CREATE_INVOICE', newInv.id, newInv.number);
        await logAudit('CREATE_DOCUMENT', newInv.number, `${docMeta.ar} بمبلغ ${calc.total.toFixed(2)} ${newInv.currency}`);
        await reloadAllFromDB();
        if (syncSettings.autoSync && navigator.onLine) runSyncNow(true);
        setSelectedPrintInvoiceId(newInv.id);
        return newInv;
      } finally {
        setTimeout(() => {
          invoiceSubmitLockRef.current = false;
        }, 350);
      }
    },
    [getNextDocumentNumber, company, activeBranchId, activeUser.name, lang, logAudit, reloadAllFromDB, syncSettings.autoSync, runSyncNow]
  );

  // Safe Invoice Delete: Pre-delete safety backup + Stock reversal + Customer balance reversal + Audit Log
  const deleteInvoice = useCallback(
    async (invoiceId, reason = '') => {
      const inv = await db.invoices.get(invoiceId);
      if (!inv) return false;
      const nowIso = new Date().toISOString();

      // 1. Automatic safety backup before destructive delete
      await createLocalAutoBackup('pre_delete_invoice');

      // 2. Reverse branch stock accurately
      if (inv.type === 'tax_invoice' || inv.type === 'simplified_invoice' || inv.type === 'credit_note') {
        // Sales invoice deducted stock (-1), so deleting restores (+1). Credit note added stock (+1), so deleting deducts (-1).
        const reverseMultiplier = inv.type === 'credit_note' ? -1 : 1;
        for (const item of inv.items || []) {
          let prod = item.productId ? await db.products.get(item.productId) : null;
          if (!prod && item.nameAr) {
            const allProds = await db.products.toArray();
            prod = allProds.find((p) => p.nameAr === item.nameAr || (item.nameEn && p.nameEn === item.nameEn)) || null;
          }
          if (prod && prod.stockByBranch) {
            const curQty = Number(prod.stockByBranch[inv.branchId] || 0);
            if (curQty < 900) {
              prod.stockByBranch[inv.branchId] = Math.max(0, Number((curQty + reverseMultiplier * Number(item.qty || 0)).toFixed(4)));
              prod.updatedAt = nowIso;
              await db.products.put(prod);
            }
          }
        }
      }

      // 3. Reverse customer receivable balance if sales invoice had unpaid balance
      const isDraftType = inv.type === 'quotation' || inv.type === 'purchase_order';
      const isCreditNote = inv.type === 'credit_note';
      if (!isDraftType && !isCreditNote && inv.customerId && inv.customerId !== 'c-walkin') {
        const unpaidDelta = Math.max(0, Number((Number(inv.total || 0) - Number(inv.returnedAmount || 0) - Number(inv.paidAmount || 0)).toFixed(2)));
        if (unpaidDelta > 0) {
          const cust = await db.customers.get(inv.customerId);
          if (cust) {
            cust.balance = Math.max(0, Number(((cust.balance || 0) - unpaidDelta).toFixed(2)));
            cust.updatedAt = nowIso;
            await db.customers.put(cust);
          }
        }
      }

      // 4. If deleting a credit_note, update original invoice's returnedAmount
      if (isCreditNote && inv.originalInvoiceId) {
        const orig = await db.invoices.get(inv.originalInvoiceId);
        if (orig) {
          const nextReturned = Math.max(0, Number(((orig.returnedAmount || 0) - Number(inv.total || 0)).toFixed(2)));
          await db.invoices.update(orig.id, {
            returnedAmount: nextReturned,
            status: nextReturned <= 0.01 ? (Number(orig.paidAmount || 0) >= Number(orig.total || 0) ? 'paid' : 'credit') : 'partially_returned',
            updatedAt: nowIso,
          });
        }
      }

      await db.invoices.delete(inv.id);
      if (selectedPrintInvoiceId === inv.id) {
        setSelectedPrintInvoiceId(null);
      }

      await enqueueSyncOperation('DELETE_INVOICE', inv.id, inv.number);
      await logAudit(
        'DELETE_INVOICE',
        inv.number,
        `حذف الفاتورة (${inv.customerName || 'عميل نقدي'}) بمبلغ ${Number(inv.total || 0).toFixed(2)} ${inv.currency}${reason ? ` — السبب: ${reason}` : ''}`
      );
      await reloadAllFromDB();
      if (syncSettings.autoSync && navigator.onLine) runSyncNow(true);
      showToast(
        lang === 'ar'
          ? `تم حذف الفاتورة ${inv.number} وتحديث المخزون وحساب العميل بأمان`
          : `Invoice ${inv.number} deleted & inventory/balance updated`,
        'info'
      );
      return true;
    },
    [selectedPrintInvoiceId, logAudit, reloadAllFromDB, syncSettings.autoSync, runSyncNow, showToast, lang]
  );

  // Helper: inspect prior returns linked to a specific original sales invoice
  const getInvoiceReturnSummary = useCallback(
    (origInv) => {
      if (!origInv) return { returnedByIdx: {}, returnedTotal: 0, totalSoldQty: 0, totalReturnedQty: 0, isFullyReturned: false, isPartiallyReturned: false, creditNotes: [] };
      const linkedNotes = invoices.filter(
        (i) => i.type === 'credit_note' && (i.originalInvoiceId === origInv.id || (i.originalInvoiceNumber && i.originalInvoiceNumber === origInv.number))
      );
      const returnedByIdx = {};
      (origInv.items || []).forEach((_, idx) => {
        returnedByIdx[idx] = 0;
      });

      linkedNotes.forEach((cn) => {
        (cn.items || []).forEach((rItem) => {
          if (rItem.originalItemIdx !== undefined && returnedByIdx[rItem.originalItemIdx] !== undefined) {
            returnedByIdx[rItem.originalItemIdx] += Number(rItem.qty || 0);
          } else {
            const matchIdx = (origInv.items || []).findIndex(
              (oi) => (oi.productId && oi.productId === rItem.productId) || oi.nameAr === rItem.nameAr
            );
            if (matchIdx !== -1) returnedByIdx[matchIdx] = (returnedByIdx[matchIdx] || 0) + Number(rItem.qty || 0);
          }
        });
      });

      const totalSoldQty = (origInv.items || []).reduce((s, it) => s + Number(it.qty || 0), 0);
      const totalReturnedQty = Object.values(returnedByIdx).reduce((s, q) => s + Number(q || 0), 0);
      const returnedTotal = linkedNotes.reduce((s, cn) => s + Number(cn.total || 0), 0);
      const isFullyReturned = totalSoldQty > 0 && totalReturnedQty >= totalSoldQty;
      const isPartiallyReturned = totalReturnedQty > 0 && !isFullyReturned;
      return {
        returnedByIdx,
        returnedTotal,
        totalSoldQty,
        totalReturnedQty,
        isFullyReturned,
        isPartiallyReturned,
        creditNotes: linkedNotes,
      };
    },
    [invoices]
  );

  // Full or Partial Sales Return -> Credit Note + Automatic Stock Restore + Net Sales & VAT Deduction + Receivable Adjustment
  const createSalesReturn = useCallback(
    async ({ originalInvoice, returnItems, reason, refundMethod, notes }) => {
      if (!originalInvoice) throw new Error('Missing original invoice');
      const validLines = (returnItems || []).filter((it) => Number(it.qty || 0) > 0);
      if (!validLines.length) {
        showToast(lang === 'ar' ? 'حدد صنفاً واحداً وكمية مرتجعة على الأقل' : 'Select at least one item and quantity to return', 'error');
        return null;
      }

      const summary = getInvoiceReturnSummary(originalInvoice);
      const totalReturnedAfter = summary.totalReturnedQty + validLines.reduce((s, l) => s + Number(l.qty || 0), 0);
      const isNowFull = summary.totalSoldQty > 0 && totalReturnedAfter >= summary.totalSoldQty;
      const returnMode = isNowFull && summary.totalReturnedQty === 0 ? 'full' : 'partial';

      const creditNote = await createInvoice({
        type: 'credit_note',
        branchId: originalInvoice.branchId || activeBranchId,
        customerId: originalInvoice.customerId || 'c-walkin',
        customerCode: originalInvoice.customerCode || '',
        customerName: originalInvoice.customerName,
        customerPhone: originalInvoice.customerPhone || '',
        customerVat: originalInvoice.customerVat || '',
        customerAddress: originalInvoice.customerAddress || '',
        customerPostalCode: originalInvoice.customerPostalCode || '',
        currency: originalInvoice.currency || company.defaultCurrency || 'SAR',
        vatRate: originalInvoice.vatRate ?? company.defaultVatRate ?? 15,
        paymentMethod: refundMethod || originalInvoice.paymentMethod || 'cash',
        discountTotal: 0,
        originalInvoiceId: originalInvoice.id,
        originalInvoiceNumber: originalInvoice.number,
        returnReason: reason || (lang === 'ar' ? 'مرتجع مبيعات' : 'Sales Return'),
        returnMode,
        notes:
          notes?.trim() ||
          (lang === 'ar'
            ? `إشعار دائن (${isNowFull ? 'مرتجع كلي' : 'مرتجع جزئي'}) للفاتورة الأصلية ${originalInvoice.number}`
            : `Credit Note (${isNowFull ? 'Full Return' : 'Partial Return'}) for original invoice ${originalInvoice.number}`),
        items: validLines,
      });

      const nowIso = new Date().toISOString();
      // Update original invoice status & reduce unpaid balance if it was credit/overdue
      const nextStatus = isNowFull ? 'returned' : 'partially_returned';
      const origRemaining = Math.max(0, Number(originalInvoice.total || 0) - Number(originalInvoice.paidAmount || 0));
      const balanceReduction = Math.min(origRemaining, Number(creditNote.total || 0));

      await db.invoices.update(originalInvoice.id, {
        status: nextStatus,
        returnedAmount: Number(((originalInvoice.returnedAmount || 0) + Number(creditNote.total || 0)).toFixed(2)),
        updatedAt: nowIso,
      });

      if (balanceReduction > 0 && originalInvoice.customerId && originalInvoice.customerId !== 'c-walkin') {
        const cust = await db.customers.get(originalInvoice.customerId);
        if (cust) {
          cust.balance = Math.max(0, Number(((cust.balance || 0) - balanceReduction).toFixed(2)));
          cust.updatedAt = nowIso;
          await db.customers.put(cust);
        }
      }

      const restoredUnits = validLines.reduce((s, it) => s + Number(it.qty || 0), 0);
      await logAudit(
        'SALES_RETURN',
        `${creditNote.number} <- ${originalInvoice.number}`,
        `مرتجع ${isNowFull ? 'كلي' : 'جزئي'} (${restoredUnits} وحدة) بمبلغ ${creditNote.total.toFixed(2)} ${creditNote.currency}`
      );
      await reloadAllFromDB();
      showToast(
        lang === 'ar'
          ? `تم إصدار إشعار دائن ${creditNote.number} وإعادة ${restoredUnits} وحدة للمخزون!`
          : `Credit Note ${creditNote.number} issued & ${restoredUnits} unit(s) restored to stock!`
      );
      setReturnModalInvoiceId(null);
      return creditNote;
    },
    [activeBranchId, company.defaultCurrency, company.defaultVatRate, createInvoice, getInvoiceReturnSummary, lang, logAudit, reloadAllFromDB, showToast]
  );

  const openReturnForInvoice = useCallback((invoiceId) => {
    setReturnModalInvoiceId(invoiceId);
  }, []);

  const convertQuotationToInvoice = useCallback(
    async (quotation) => {
      const converted = await createInvoice({
        ...quotation,
        number: undefined,
        type: 'tax_invoice',
        paymentMethod: quotation.paymentMethod || 'transfer',
        notes: `${quotation.notes || ''} (محوّلة من عرض السعر ${quotation.number})`.trim(),
      });
      await db.invoices.update(quotation.id, { status: 'paid', updatedAt: new Date().toISOString() });
      await logAudit('CONVERT_QUOTATION', `${quotation.number} -> ${converted.number}`, 'تحويل عرض سعر إلى فاتورة ضريبية');
      await reloadAllFromDB();
      showToast(lang === 'ar' ? `تم تحويل عرض السعر إلى فاتورة ضريبية ${converted.number}!` : `Converted to Tax Invoice ${converted.number}!`);
      return converted;
    },
    [createInvoice, logAudit, reloadAllFromDB, showToast, lang]
  );

  const markInvoicePaid = useCallback(
    async (inv) => {
      const remaining = Math.max(0, Number(inv.total) - Number(inv.paidAmount || 0));
      const nowIso = new Date().toISOString();
      await db.invoices.update(inv.id, { status: 'paid', paidAmount: inv.total, updatedAt: nowIso });
      if (remaining > 0 && inv.customerId && inv.customerId !== 'c-walkin') {
        const cust = await db.customers.get(inv.customerId);
        if (cust) {
          cust.balance = Math.max(0, Number(((cust.balance || 0) - remaining).toFixed(2)));
          cust.updatedAt = nowIso;
          await db.customers.put(cust);
        }
        await db.vouchers.put({
          id: `v-${Date.now()}`,
          type: 'receipt',
          partyType: 'customer',
          partyId: inv.customerId,
          partyName: inv.customerName,
          amount: remaining,
          method: 'transfer',
          date: nowIso,
          reference: inv.number,
          notes: `سداد كامل للفاتورة ${inv.number}`,
          updatedAt: nowIso,
        });
      }
      await logAudit('MARK_PAID', inv.number, `تحصيل مبلغ ${remaining.toFixed(2)} ${inv.currency}`);
      await reloadAllFromDB();
      showToast(lang === 'ar' ? `تم تسجيل سداد الفاتورة ${inv.number}` : `Invoice ${inv.number} marked as paid`);
    },
    [logAudit, reloadAllFromDB, showToast, lang]
  );

  const saveProduct = useCallback(
    async (prod) => {
      const nowIso = new Date().toISOString();
      const existing = prod.id ? await db.products.get(prod.id) : null;
      const item = {
        ...prod,
        id: prod.id || `p-${Date.now()}`,
        price: Number(prod.price || 0),
        priceIncludesTax: Boolean(prod.priceIncludesTax),
        priceInclusive: prod.priceInclusive !== undefined && prod.priceInclusive !== '' ? Number(prod.priceInclusive) : Number(prod.price || 0),
        cost: Number(prod.cost || 0),
        wholesalePrice: prod.wholesalePrice !== undefined && prod.wholesalePrice !== '' ? Number(prod.wholesalePrice) : 0,
        unit: prod.unit || 'حبة',
        taxRate: prod.taxRate !== undefined && prod.taxRate !== '' ? Number(prod.taxRate) : Number(company.defaultVatRate ?? 15),
        minStock: prod.minStock !== undefined && prod.minStock !== '' ? Number(prod.minStock) : 5,
        location: prod.location || '',
        notes: prod.notes || '',
        stockByBranch: prod.stockByBranch || { [activeBranchId]: 10 },
        updatedAt: nowIso,
      };
      await db.products.put(item);
      await enqueueSyncOperation('SAVE_PRODUCT', item.id, item.nameAr);
      if (existing && (existing.price !== item.price || existing.priceInclusive !== item.priceInclusive)) {
        await logAudit(
          'UPDATE_PRICE',
          item.sku || item.id,
          `تعديل سعر ${item.nameAr}: من ${Number(existing.priceInclusive || existing.price).toFixed(2)} إلى ${Number(item.priceIncludesTax ? item.priceInclusive : item.price).toFixed(2)}`
        );
      } else {
        await logAudit('SAVE_PRODUCT', item.sku || item.id, `حفظ المنتج: ${item.nameAr}`);
      }
      await reloadAllFromDB();
      showToast(lang === 'ar' ? 'تم حفظ بطاقة الصنف بنجاح' : 'Product card saved');
      return item;
    },
    [activeBranchId, company.defaultVatRate, logAudit, reloadAllFromDB, showToast, lang]
  );

  const deleteProduct = useCallback(
    async (productId) => {
      await db.products.delete(productId);
      await logAudit('DELETE_PRODUCT', productId, 'حذف صنف من المخزون');
      await reloadAllFromDB();
      showToast(lang === 'ar' ? 'تم حذف الصنف من المخزون' : 'Product deleted', 'info');
    },
    [logAudit, reloadAllFromDB, showToast, lang]
  );

  const transferStock = useCallback(
    async ({ productId, fromBranchId, toBranchId, qty, notes }) => {
      const amount = Number(qty || 0);
      if (amount <= 0 || fromBranchId === toBranchId) return false;
      const prod = await db.products.get(productId);
      if (!prod) return false;
      const fromStock = Number(prod.stockByBranch?.[fromBranchId] || 0);
      if (fromStock < amount) {
        showToast(lang === 'ar' ? 'الرصيد غير كافٍ في الفرع المصدر!' : 'Insufficient stock in source branch!', 'error');
        return false;
      }
      const nowIso = new Date().toISOString();
      prod.stockByBranch = {
        ...(prod.stockByBranch || {}),
        [fromBranchId]: fromStock - amount,
        [toBranchId]: Number(prod.stockByBranch?.[toBranchId] || 0) + amount,
      };
      prod.updatedAt = nowIso;
      await db.products.put(prod);
      await db.stockTransfers.put({
        id: `tr-${Date.now()}`,
        date: nowIso,
        fromBranchId,
        toBranchId,
        productId,
        productName: prod.nameAr,
        qty: amount,
        userName: activeUser.name,
        notes: notes || '',
      });
      await logAudit('STOCK_TRANSFER', prod.sku, `نقل ${amount} من ${prod.nameAr}`);
      await reloadAllFromDB();
      showToast(lang === 'ar' ? 'تم تحويل المخزون بين الفروع بنجاح!' : 'Stock transferred between branches!');
      return true;
    },
    [activeUser.name, logAudit, reloadAllFromDB, showToast, lang]
  );

  const saveBranch = useCallback(
    async (branch) => {
      const nowIso = new Date().toISOString();
      const item = { ...branch, id: branch.id || `br-${Date.now()}`, isMain: Boolean(branch.isMain), updatedAt: nowIso };
      await db.branches.put(item);
      await logAudit('SAVE_BRANCH', item.id, `إضافة/تحديث فرع: ${item.nameAr}`);
      await reloadAllFromDB();
      showToast(lang === 'ar' ? 'تم حفظ الفرع/المستودع' : 'Branch saved');
    },
    [logAudit, reloadAllFromDB, showToast, lang]
  );

  const saveParty = useCallback(
    async (partyType, party) => {
      const nowIso = new Date().toISOString();
      const table = partyType === 'supplier' ? db.suppliers : db.customers;
      const item = {
        ...party,
        id: party.id || `${partyType === 'supplier' ? 's' : 'c'}-${Date.now()}`,
        code: (party.code && String(party.code).trim()) || getNextPartyCode(partyType),
        address: party.address || '',
        postalCode: party.postalCode || '',
        email: party.email || '',
        phone: party.phone || '',
        vatNumber: party.vatNumber || '',
        balance: Number(party.balance || 0),
        updatedAt: nowIso,
      };
      await table.put(item);
      await logAudit(partyType === 'supplier' ? 'SAVE_SUPPLIER' : 'SAVE_CUSTOMER', item.code, `${item.name} (${item.code})`);
      await reloadAllFromDB();
      showToast(lang === 'ar' ? `تم حفظ البيانات بنجاح (${item.code})` : `Saved successfully (${item.code})`);
      return item;
    },
    [getNextPartyCode, logAudit, reloadAllFromDB, showToast, lang]
  );

  const saveExpense = useCallback(
    async (exp) => {
      const nowIso = new Date().toISOString();
      const item = {
        ...exp,
        id: exp.id || `exp-${Date.now()}`,
        date: exp.date || nowIso,
        subtotal: Number(exp.subtotal || 0),
        vatAmount: Number(exp.vatAmount || 0),
        total: Number(exp.total || Number(exp.subtotal || 0) + Number(exp.vatAmount || 0)),
        branchId: exp.branchId || activeBranchId,
        updatedAt: nowIso,
      };
      await db.expenses.put(item);
      await logAudit('ADD_EXPENSE', item.id, `${item.supplierName} — ${item.total.toFixed(2)}`);
      await reloadAllFromDB();
      showToast(lang === 'ar' ? 'تم تسجيل المصروف/المشتريات مع ضريبة المدخلات!' : 'Expense recorded with input VAT!');
    },
    [activeBranchId, logAudit, reloadAllFromDB, showToast, lang]
  );

  const recordVoucher = useCallback(
    async (v) => {
      const nowIso = new Date().toISOString();
      const amount = Number(v.amount || 0);
      const item = { ...v, id: `v-${Date.now()}`, amount, date: v.date || nowIso, updatedAt: nowIso };
      await db.vouchers.put(item);
      if (v.partyId) {
        const table = v.partyType === 'supplier' ? db.suppliers : db.customers;
        const party = await table.get(v.partyId);
        if (party) {
          party.balance = Math.max(0, Number(((party.balance || 0) - amount).toFixed(2)));
          party.updatedAt = nowIso;
          await table.put(party);
        }
      }
      await logAudit(v.type === 'receipt' ? 'RECEIPT_VOUCHER' : 'PAYMENT_VOUCHER', item.id, `${v.partyName} — ${amount.toFixed(2)}`);
      await reloadAllFromDB();
      showToast(lang === 'ar' ? 'تم إصدار السند وتحديث الرصيد' : 'Voucher recorded & balance updated');
    },
    [logAudit, reloadAllFromDB, showToast, lang]
  );

  const saveUser = useCallback(
    async (usr) => {
      const nowIso = new Date().toISOString();
      const existing = usr.id ? await db.users.get(usr.id) : null;
      let passwordHash = usr.passwordHash || existing?.passwordHash || '';
      if (usr.newPassword && String(usr.newPassword).trim()) {
        passwordHash = await hashPassword(usr.newPassword, ACTIVE_TENANT_ID);
      } else if (!passwordHash) {
        passwordHash = await hashPassword(usr.pin || '1234', ACTIVE_TENANT_ID);
      }
      const { newPassword: _drop, pin: _dropPin, ...cleanUser } = usr;
      const item = {
        ...cleanUser,
        id: usr.id || `u-${Date.now()}`,
        passwordHash,
        active: usr.active !== false,
        updatedAt: nowIso,
      };
      await db.users.put(item);
      await enqueueSyncOperation('SAVE_USER', item.id, item.name);
      await logAudit('SAVE_USER', item.id, `${item.name} (${item.role})`);
      await reloadAllFromDB();
      showToast(lang === 'ar' ? 'تم حفظ حساب الموظف وصلاحياته بأمان' : 'Staff account saved');
    },
    [logAudit, reloadAllFromDB, showToast, lang]
  );

  const changeUserPassword = useCallback(
    async (userId, newPassword) => {
      const target = await db.users.get(userId);
      if (!target) return false;
      const passwordHash = await hashPassword(newPassword, ACTIVE_TENANT_ID);
      await db.users.update(userId, { passwordHash, updatedAt: new Date().toISOString() });
      if (userId === 'u-admin') {
        const nextSec = { ...securityConfig, setupCompleted: true };
        setSecurityConfig(nextSec);
        await db.kvStore.put({ key: 'security', value: nextSec, updatedAt: new Date().toISOString() });
      }
      await logAudit('CHANGE_PASSWORD', target.id, `تغيير كلمة مرور المستخدم: ${target.name}`);
      await reloadAllFromDB();
      showToast(lang === 'ar' ? `تم تحديث كلمة مرور (${target.name}) بنجاح` : `Password updated for ${target.name}`);
      return true;
    },
    [securityConfig, logAudit, reloadAllFromDB, showToast, lang]
  );

  const loginWithPassword = useCallback(
    async (userId, inputPassword) => {
      const target = users.find((u) => u.id === userId) || (await db.users.get(userId));
      if (!target || target.active === false) return false;
      const userOk = await verifyPassword(inputPassword, target.passwordHash, target.pin, ACTIVE_TENANT_ID);
      let clientMasterOk = false;
      if (!userOk && target.role === 'admin' && securityConfig?.clientMasterPasswordHash) {
        clientMasterOk = await verifyPassword(inputPassword, securityConfig.clientMasterPasswordHash, '', ACTIVE_TENANT_ID);
      }
      if (!userOk && !clientMasterOk) return false;

      setActiveUserId(target.id);
      if (target.branchId) setActiveBranchId(target.branchId);
      setIsAuthenticated(true);
      try {
        sessionStorage.setItem(SESSION_AUTH_KEY, target.id);
      } catch {}
      await db.auditLogs.add({
        timestamp: new Date().toISOString(),
        userId: target.id,
        userName: target.name,
        role: target.role,
        action: 'USER_LOGIN',
        entity: target.id,
        details: `تسجيل دخول آمن (${target.name})`,
      });
      await reloadAllFromDB();
      return true;
    },
    [users, securityConfig, SESSION_AUTH_KEY, reloadAllFromDB]
  );

  const lockScreen = useCallback(async () => {
    setIsAuthenticated(false);
    try {
      sessionStorage.removeItem(SESSION_AUTH_KEY);
    } catch {}
    await logAudit('LOCK_SCREEN', activeUser.id, 'قفل الشاشة السريع');
    await reloadAllFromDB();
  }, [SESSION_AUTH_KEY, logAudit, activeUser.id, reloadAllFromDB]);

  const updateSecurityConfig = useCallback(
    async (patch) => {
      const merged = { ...securityConfig, ...patch, tenantId: ACTIVE_TENANT_ID };
      setSecurityConfig(merged);
      if (patch.requireLoginOnStart === false) {
        setIsAuthenticated(true);
      }
      await db.kvStore.put({ key: 'security', value: merged, updatedAt: new Date().toISOString() });
      await logAudit('UPDATE_SECURITY', 'security', 'تحديث إعدادات الأمان أو الترخيص');
      await reloadAllFromDB();
    },
    [securityConfig, logAudit, reloadAllFromDB]
  );

  const triggerManualBackup = useCallback(
    async ({ encrypted = false, password = '' } = {}) => {
      const res = await downloadBackupNow({ encrypted, password });
      await logAudit('BACKUP_EXPORT', res.filename, `تصدير نسخة احتياطية (${res.counts.invoices} فاتورة، ${res.counts.products} صنف)`);
      await reloadAllFromDB();
      showToast(
        lang === 'ar'
          ? `تم حفظ النسخة الاحتياطية بنجاح: ${res.filename}`
          : `Backup saved: ${res.filename}`
      );
      return res;
    },
    [logAudit, reloadAllFromDB, showToast, lang]
  );

  const updateCompany = useCallback(
    async (next) => {
      const merged = { ...company, ...next };
      setCompany(merged);
      saveCompanyToLocalStorage(merged);
      await db.kvStore.put({ key: 'company', value: merged, updatedAt: new Date().toISOString() });
      // Sync custom footer into printerSettings too so invoice footer stays unified
      if (next.footerAr !== undefined || next.footerEn !== undefined) {
        const mergedPrinter = {
          ...printerSettings,
          footerAr: next.footerAr ?? printerSettings.footerAr,
          footerEn: next.footerEn ?? printerSettings.footerEn,
        };
        setPrinterSettings(mergedPrinter);
        savePrinterToLocalStorage(mergedPrinter);
        await db.kvStore.put({ key: 'printer', value: mergedPrinter, updatedAt: new Date().toISOString() });
      }
      await logAudit('UPDATE_COMPANY', 'company', 'تحديث هوية المنشأة والإعدادات الضريبية');
      showToast(lang === 'ar' ? 'تم حفظ بيانات الشركة والهوية الرسمية فوراً!' : 'Company identity saved!');
    },
    [company, printerSettings, logAudit, showToast, lang]
  );

  const updatePrinter = useCallback(
    async (next) => {
      const merged = { ...printerSettings, ...next };
      setPrinterSettings(merged);
      savePrinterToLocalStorage(merged);
      await db.kvStore.put({ key: 'printer', value: merged, updatedAt: new Date().toISOString() });
    },
    [printerSettings]
  );

  const loadDemoPreview = useCallback(async () => {
    await loadOptionalDemoData();
    await reloadAllFromDB();
    showToast(lang === 'ar' ? 'تم تحميل بيانات تجريبية للمعاينة بنجاح!' : 'Demo preview data loaded!');
  }, [reloadAllFromDB, showToast, lang]);

  const resetCleanWorkspace = useCallback(
    async (resetCompany = false) => {
      await createLocalAutoBackup('pre_clear_workspace');
      await clearAllBusinessData(resetCompany);
      setSelectedPrintInvoiceId(null);
      await reloadAllFromDB();
      showToast(
        lang === 'ar' ? 'تم أخذ نسخة أمان وتفريغ البيانات للبدء بنسخة نظيفة 100%' : 'Safety backup saved & workspace cleared',
        'info'
      );
    },
    [reloadAllFromDB, showToast, lang]
  );

  const updateSync = useCallback(
    async (next) => {
      const merged = { ...syncSettings, ...next };
      setSyncSettings(merged);
      await db.kvStore.put({ key: 'sync', value: merged, updatedAt: new Date().toISOString() });
    },
    [syncSettings]
  );

  // Executive Financial Metrics computed live from IndexedDB
  const metrics = useMemo(() => {
    const salesInvoices = invoices.filter((i) => i.type === 'tax_invoice' || i.type === 'simplified_invoice');
    const creditNotes = invoices.filter((i) => i.type === 'credit_note');
    const grossSales = salesInvoices.reduce((s, i) => s + Number(i.total || 0), 0);
    const returnsTotal = creditNotes.reduce((s, i) => s + Number(i.total || 0), 0);
    const returnsSubtotal = creditNotes.reduce((s, i) => s + Number(i.subtotal || 0), 0);
    const returnsVat = creditNotes.reduce((s, i) => s + Number(i.vatAmount || 0), 0);
    const totalSales = Math.max(0, grossSales - returnsTotal);
    const grossOutputVat = salesInvoices.reduce((s, i) => s + Number(i.vatAmount || 0), 0);
    const outputVat = Math.max(0, grossOutputVat - returnsVat);
    const totalExpenses = expenses.reduce((s, e) => s + Number(e.total || 0), 0);
    const inputVat = expenses.reduce((s, e) => s + Number(e.vatAmount || 0), 0);
    const netVatDue = outputVat - inputVat;
    const netProfit = totalSales - outputVat - (totalExpenses - inputVat);
    const overdueInvoices = salesInvoices.filter((i) => {
      if (i.status === 'returned') return false;
      const effectiveDue = Math.max(0, Number(i.total || 0) - Number(i.returnedAmount || 0) - Number(i.paidAmount || 0));
      return i.status === 'overdue' || i.status === 'credit' || i.status === 'partial' || effectiveDue > 0.01;
    });
    const overdueAmount = overdueInvoices.reduce(
      (s, i) => s + Math.max(0, Number(i.total || 0) - Number(i.returnedAmount || 0) - Number(i.paidAmount || 0)),
      0
    );
    const lowStockProducts = products.filter((p) => {
      const branchQty = Number(p.stockByBranch?.[activeBranchId] ?? 0);
      const threshold = Number(p.minStock ?? 10);
      return branchQty <= threshold && branchQty < 900;
    });
    return {
      grossSales,
      returnsTotal,
      returnsSubtotal,
      returnsVat,
      returnsCount: creditNotes.length,
      grossOutputVat,
      totalSales,
      outputVat,
      totalExpenses,
      inputVat,
      netVatDue,
      netProfit,
      overdueInvoices,
      overdueAmount,
      lowStockProducts,
      salesCount: salesInvoices.length,
    };
  }, [invoices, expenses, products, activeBranchId]);

  const openInPrintStudio = useCallback(
    (invoiceId) => {
      setSelectedPrintInvoiceId(invoiceId);
      navigateTo('printer');
    },
    [navigateTo]
  );

  const triggerInstall = useCallback(async () => {
    if (!installPrompt) return false;
    installPrompt.prompt();
    const res = await installPrompt.userChoice;
    if (res.outcome === 'accepted') setInstallPrompt(null);
    return res.outcome === 'accepted';
  }, [installPrompt]);

  const t = UI_TEXT[lang] || UI_TEXT.ar;

  const value = {
    ready,
    lang,
    setLang,
    toggleLang: () => setLang((l) => (l === 'ar' ? 'en' : 'ar')),
    t,
    theme,
    toggleTheme: () => setTheme((th) => (th === 'dark' ? 'light' : 'dark')),
    activeTab,
    navigateTo,
    invoices,
    products,
    customers,
    suppliers,
    expenses,
    vouchers,
    branches,
    stockTransfers,
    users,
    auditLogs,
    company,
    printerSettings,
    syncSettings,
    activeUser,
    activeUserId,
    setActiveUserId,
    canAccess,
    activeBranchId,
    setActiveBranchId,
    apiKey,
    setApiKey,
    aiModel,
    setAiModel,
    manualDemoMode,
    setManualDemoMode,
    effectiveDemoMode,
    selectedPrintInvoiceId,
    setSelectedPrintInvoiceId,
    openInPrintStudio,
    hardwarePrinter,
    setHardwarePrinter,
    isOnline,
    syncStatus,
    pendingSyncCount,
    autoBackups,
    runSyncNow,
    reloadAllFromDB,
    securityConfig,
    updateSecurityConfig,
    isAuthenticated,
    loginWithPassword,
    lockScreen,
    changeUserPassword,
    triggerManualBackup,
    toast,
    showToast,
    canInstall: Boolean(installPrompt) && !isInstalled,
    isInstalled,
    triggerInstall,
    metrics,
    getNextDocumentNumber,
    getNextPartyCode,
    createInvoice,
    deleteInvoice,
    getInvoiceReturnSummary,
    createSalesReturn,
    returnModalInvoiceId,
    setReturnModalInvoiceId,
    openReturnForInvoice,
    convertQuotationToInvoice,
    markInvoicePaid,
    saveProduct,
    deleteProduct,
    transferStock,
    saveBranch,
    saveParty,
    saveExpense,
    recordVoucher,
    saveUser,
    updateCompany,
    updatePrinter,
    updateSync,
    loadDemoPreview,
    resetCleanWorkspace,
    logAudit,
  };

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}
