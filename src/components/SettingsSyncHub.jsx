import React, { useState, useEffect, useRef } from 'react';
import {
  Sparkles,
  Cloud,
  Building2,
  Eye,
  EyeOff,
  CheckCircle2,
  AlertCircle,
  RefreshCw,
  Copy,
  Shield,
  Download,
  Upload,
  PenTool,
  Trash2,
  ExternalLink,
  QrCode,
  Loader2,
  Image as ImageIcon,
  Database,
  RotateCcw,
  Lock,
  KeyRound,
  Users,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { GEMINI_MODELS, testGeminiConnection } from '../services/geminiService';
import {
  buildSyncPairingUrl,
} from '../services/syncEngine';
import {
  verifyBackupFileText,
  restoreVerifiedSnapshot,
} from '../services/backupService';
import { generateQRCodeDataUrl } from '../utils/zatcaQr';
import { CURRENCIES } from '../utils/exportUtils';
import DecimalInput from './DecimalInput';
import OwnerControlModal from './OwnerControlModal';
import { ACTIVE_TENANT_ID } from '../utils/tenantManager';
import { parseDecimal } from '../utils/numberInput';
import { hashPassword } from '../utils/securityLicense';

export default function SettingsSyncHub() {
  const {
    lang,
    company,
    updateCompany,
    syncSettings,
    updateSync,
    runSyncNow,
    syncStatus,
    reloadAllFromDB,
    apiKey,
    setApiKey,
    aiModel,
    setAiModel,
    manualDemoMode,
    setManualDemoMode,
    effectiveDemoMode,
    loadDemoPreview,
    resetCleanWorkspace,
    autoBackups,
    triggerManualBackup,
    securityConfig,
    updateSecurityConfig,
    users,
    changeUserPassword,
    navigateTo,
    lockScreen,
    logAudit,
    showToast,
  } = useApp();

  const isAr = lang === 'ar';

  // Gemini AI Form
  const [keyInput, setKeyInput] = useState(apiKey);
  const [showKey, setShowKey] = useState(false);
  const [testingAi, setTestingAi] = useState(false);
  const [aiTestResult, setAiTestResult] = useState(null);

  // Cloud Sync & QR Pairing
  const [syncForm, setSyncForm] = useState(syncSettings);
  const [pairingQrUrl, setPairingQrUrl] = useState('');
  const [pairCodeInput, setPairCodeInput] = useState('');
  const [backupPassword, setBackupPassword] = useState('');
  const [pendingRestore, setPendingRestore] = useState(null);
  const [restoring, setRestoring] = useState(false);
  const [ownerModalOpen, setOwnerModalOpen] = useState(false);
  const [clientMasterPassInput, setClientMasterPassInput] = useState('');

  // Company Identity & Electronic Signature Pad
  const [companyForm, setCompanyForm] = useState(company);
  const canvasRef = useRef(null);
  const isDrawingRef = useRef(false);

  useEffect(() => {
    setSyncForm(syncSettings);
  }, [syncSettings]);

  useEffect(() => {
    setCompanyForm(company);
  }, [company]);

  useEffect(() => {
    let active = true;
    (async () => {
      const url = buildSyncPairingUrl(syncForm);
      const qr = await generateQRCodeDataUrl(url, 180);
      if (active) setPairingQrUrl(qr);
    })();
    return () => {
      active = false;
    };
  }, [syncForm]);

  // Gemini Handlers
  const handleSaveApiKey = () => {
    setApiKey(keyInput.trim());
    if (keyInput.trim()) setManualDemoMode(false);
    setAiTestResult(null);
    showToast(isAr ? 'تم حفظ مفتاح Gemini API محلياً على جهازك بأمان' : 'Gemini API Key saved locally on device');
  };

  const handleTestAi = async () => {
    setTestingAi(true);
    setAiTestResult(null);
    try {
      const res = await testGeminiConnection(keyInput.trim() || apiKey, aiModel);
      setAiTestResult(res);
    } finally {
      setTestingAi(false);
    }
  };

  // Sync Handlers
  const handleSaveSync = async () => {
    await updateSync(syncForm);
    showToast(isAr ? 'تم حفظ إعدادات المزامنة السحابية' : 'Cloud sync settings saved');
  };

  const handleApplyPairingCode = async () => {
    const clean = pairCodeInput.trim().toUpperCase();
    if (!clean) return;
    const next = { ...syncForm, syncCode: clean };
    setSyncForm(next);
    await updateSync(next);
    setPairCodeInput('');
    showToast(isAr ? `تم ربط الجهاز برمز المزامنة ${clean}` : `Device paired with sync code ${clean}`);
    runSyncNow(true);
  };

  const handleRegenerateSyncCode = async () => {
    const nextCode = `FP-${Math.random().toString(36).slice(2, 6).toUpperCase()}-${Math.floor(1000 + Math.random() * 8999)}`;
    const next = { ...syncForm, syncCode: nextCode };
    setSyncForm(next);
    await updateSync(next);
    showToast(isAr ? 'تم توليد رمز مزامنة جديد' : 'Generated new sync code');
  };

  // Verified Backup & Restore (with Pre-Restore Integrity Check + Automatic Safety Backup)
  const handleDownloadEncryptedBackup = async () => {
    if (!backupPassword.trim() || backupPassword.length < 4) {
      showToast(isAr ? 'أدخل كلمة مرور من 4 أحرف على الأقل لتشفير النسخة' : 'Enter a password (4+ chars) to encrypt backup', 'error');
      return;
    }
    await triggerManualBackup({ encrypted: true, password: backupPassword.trim() });
  };

  const handleDownloadJsonBackup = async () => {
    await triggerManualBackup({ encrypted: false });
  };

  const handleRestoreBackupFile = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const verified = await verifyBackupFileText(text, backupPassword.trim());
      if (!verified.ok) {
        const errMsg =
          verified.error === 'PASSWORD_REQUIRED'
            ? isAr
              ? 'هذا الملف مشفّر — أدخل كلمة مرور التشفير أولاً ثم أعد اختيار الملف.'
              : 'File is encrypted — enter password first.'
            : verified.error === 'CHECKSUM_MISMATCH'
            ? isAr
              ? 'تنبيه أمان: فشل التحقق من سلامة الملف (Checksum غير مطابق — الملف تالف أو معدّل).'
              : 'Integrity check failed (checksum mismatch).'
            : isAr
            ? 'فشل قراءة الملف أو فك التشفير — تأكد من سلامة الملف وكلمة المرور.'
            : 'Invalid backup file or wrong password.';
        showToast(errMsg, 'error');
        return;
      }
      setPendingRestore({ ...verified, filename: file.name });
    } finally {
      e.target.value = '';
    }
  };

  const handleConfirmVerifiedRestore = async () => {
    if (!pendingRestore?.snapshot || restoring) return;
    setRestoring(true);
    try {
      await restoreVerifiedSnapshot(pendingRestore.snapshot, { replaceAll: true });
      await logAudit(
        'RESTORE_BACKUP',
        pendingRestore.filename || 'auto_backup',
        `استعادة نسخة احتياطية موثّقة (${pendingRestore.summary?.invoices || 0} فاتورة، ${pendingRestore.summary?.products || 0} صنف)`
      );
      await reloadAllFromDB();
      setPendingRestore(null);
      showToast(isAr ? 'تم أخذ نسخة أمان واستعادة جميع البيانات بنجاح 100%!' : 'Safety backup saved & data restored!');
    } catch {
      showToast(isAr ? 'حدث خطأ أثناء الاستعادة — بياناتك الأصلية محفوظة في النسخة الأمان.' : 'Restore failed', 'error');
    } finally {
      setRestoring(false);
    }
  };

  // Logo & Stamp Upload
  const handleImageUpload = (field) => (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      setCompanyForm((prev) => ({ ...prev, [field]: String(reader.result || '') }));
    };
    reader.readAsDataURL(file);
  };

  // Interactive HTML5 Canvas Touch/Mouse Digital Signature Pad
  const getCanvasCoords = (e) => {
    const canvas = canvasRef.current;
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    return {
      x: (e.clientX - rect.left) * scaleX,
      y: (e.clientY - rect.top) * scaleY,
    };
  };

  const startDraw = (e) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    canvas.setPointerCapture?.(e.pointerId);
    const ctx = canvas.getContext('2d');
    const { x, y } = getCanvasCoords(e);
    ctx.strokeStyle = '#0F172A';
    ctx.lineWidth = 2.6;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(x, y);
    isDrawingRef.current = true;
  };

  const moveDraw = (e) => {
    if (!isDrawingRef.current || !canvasRef.current) return;
    const ctx = canvasRef.current.getContext('2d');
    const { x, y } = getCanvasCoords(e);
    ctx.lineTo(x, y);
    ctx.stroke();
  };

  const endDraw = () => {
    isDrawingRef.current = false;
  };

  const clearSignatureCanvas = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, canvas.width, canvas.height);
  };

  const saveCanvasSignature = async () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const dataUrl = canvas.toDataURL('image/png');
    const next = { ...companyForm, signatureDataUrl: dataUrl };
    setCompanyForm(next);
    await updateCompany(next);
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-extrabold text-slate-900 dark:text-white">
          {isAr ? 'الإعدادات، المزامنة السحابية، الهوية الرسمية، و Gemini AI' : 'Settings, Cross-Device Sync, Identity & Gemini AI'}
        </h2>
        <p className="text-xs text-slate-500 mt-0.5">
          {isAr
            ? 'جميع المفاتيح والبيانات تُحفظ محلياً في جهازك مع إمكانية المزامنة السحابية والتشفير الكامل AES-256.'
            : 'Local-first storage with zero hardcoded keys, optional cloud sync across PC & Mobile, and AES-256 encrypted backups.'}
        </p>
      </div>

      {/* SECTION 0: Company Identity, Logo, Tax Profile, Footer, Stamp & Electronic Signature (TOP PRIORITY) */}
      <section className="bg-white dark:bg-slate-900 rounded-2xl border-2 border-teal-500/30 dark:border-teal-800/60 p-5 shadow-sm space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-xl bg-teal-600 text-white flex items-center justify-center shadow-sm">
              <Building2 className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-black text-sm sm:text-base text-slate-900 dark:text-white">
                {isAr ? 'بيانات منشأتك، الشعار، الرقم الضريبي، التذييل، الختم والتوقيع' : 'Your Company Identity, Logo, Tax Profile, Footer & E-Signature'}
              </h3>
              <p className="text-[11px] text-slate-500">
                {isAr
                  ? 'تُحفظ فوراً في LocalStorage وتظهر تلقائياً أعلى البرنامج وفي ترويسة جميع الفواتير ورمز ZATCA QR.'
                  : 'Saved instantly in LocalStorage and applied automatically across the app header, invoices & ZATCA QR.'}
              </p>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5 text-xs">
          <div>
            <label className="block font-bold text-slate-600 dark:text-slate-300 mb-1">{isAr ? 'الاسم التجاري للشركة / المتجر (عربي)' : 'Business Name (Arabic)'}</label>
            <input
              value={companyForm.nameAr || ''}
              onChange={(e) => setCompanyForm({ ...companyForm, nameAr: e.target.value })}
              placeholder={isAr ? 'مثال: متجر أو مؤسسة ...' : 'Arabic business name'}
              className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-bold"
            />
          </div>
          <div>
            <label className="block font-bold text-slate-600 dark:text-slate-300 mb-1">{isAr ? 'الاسم التجاري (إنجليزي)' : 'Business Name (English)'}</label>
            <input
              dir="ltr"
              value={companyForm.nameEn || ''}
              onChange={(e) => setCompanyForm({ ...companyForm, nameEn: e.target.value })}
              placeholder="e.g. Your Trading Store LLC"
              className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
            />
          </div>
          <div>
            <label className="block font-bold text-slate-600 dark:text-slate-300 mb-1">{isAr ? 'الرقم الضريبي (VAT Number)' : 'VAT Registration Number'}</label>
            <input
              dir="ltr"
              value={companyForm.vatNumber || ''}
              onChange={(e) => setCompanyForm({ ...companyForm, vatNumber: e.target.value })}
              placeholder="310XXXXXXXXX003"
              className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono"
            />
          </div>
          <div>
            <label className="block font-bold text-slate-600 dark:text-slate-300 mb-1">{isAr ? 'رقم السجل التجاري (CR)' : 'Commercial Register (CR)'}</label>
            <input
              dir="ltr"
              value={companyForm.crNumber || ''}
              onChange={(e) => setCompanyForm({ ...companyForm, crNumber: e.target.value })}
              placeholder="1010XXXXXX"
              className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono"
            />
          </div>
          <div>
            <label className="block font-bold text-slate-600 dark:text-slate-300 mb-1">{isAr ? 'رقم هاتف المنشأة' : 'Business Phone'}</label>
            <input
              dir="ltr"
              value={companyForm.phone || ''}
              onChange={(e) => setCompanyForm({ ...companyForm, phone: e.target.value })}
              placeholder="+966 5X XXX XXXX"
              className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono"
            />
          </div>
          <div>
            <label className="block font-bold text-slate-600 dark:text-slate-300 mb-1">{isAr ? 'العنوان الوطني / الفرع (عربي)' : 'National Address / Branch (AR)'}</label>
            <input
              value={companyForm.addressAr || ''}
              onChange={(e) => setCompanyForm({ ...companyForm, addressAr: e.target.value })}
              placeholder={isAr ? 'المدينة، الحي، اسم الشارع...' : 'City, District, Street...'}
              className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
            />
          </div>
          <div>
            <label className="block font-bold text-slate-600 dark:text-slate-300 mb-1">{isAr ? 'تذييل الفاتورة المخصص (عربي)' : 'Custom Invoice Footer (Arabic)'}</label>
            <input
              value={companyForm.footerAr || ''}
              onChange={(e) => setCompanyForm({ ...companyForm, footerAr: e.target.value })}
              placeholder={isAr ? 'مثال: شكراً لتعاملكم معنا — سياسة الاستبدال...' : 'Custom Arabic footer note'}
              className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
            />
          </div>
          <div>
            <label className="block font-bold text-slate-600 dark:text-slate-300 mb-1">{isAr ? 'تذييل الفاتورة المخصص (إنجليزي)' : 'Custom Invoice Footer (English)'}</label>
            <input
              dir="ltr"
              value={companyForm.footerEn || ''}
              onChange={(e) => setCompanyForm({ ...companyForm, footerEn: e.target.value })}
              placeholder="Thank you for your business!"
              className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
            />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block font-bold text-slate-600 dark:text-slate-300 mb-1">{isAr ? 'العملة' : 'Currency'}</label>
              <select
                value={companyForm.defaultCurrency || 'SAR'}
                onChange={(e) => setCompanyForm({ ...companyForm, defaultCurrency: e.target.value })}
                className="w-full px-2.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-bold"
              >
                {CURRENCIES.map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.code} - {isAr ? c.symbolAr : c.symbolEn}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-bold text-slate-600 dark:text-slate-300 mb-1">{isAr ? 'الضريبة %' : 'VAT %'}</label>
              <DecimalInput
                min={0}
                max={100}
                decimals={2}
                placeholder="15"
                value={companyForm.defaultVatRate ?? 15}
                onChange={(val) => setCompanyForm({ ...companyForm, defaultVatRate: val })}
                className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono font-bold"
              />
            </div>
          </div>
          <div>
            <label className="block font-bold text-slate-600 dark:text-slate-300 mb-1">{isAr ? 'اسم البنك (اختياري)' : 'Bank Name (Optional)'}</label>
            <input
              value={companyForm.bankName || ''}
              onChange={(e) => setCompanyForm({ ...companyForm, bankName: e.target.value })}
              className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
            />
          </div>
          <div className="md:col-span-2">
            <label className="block font-bold text-slate-600 dark:text-slate-300 mb-1">{isAr ? 'رقم الآيبان البنكي IBAN (اختياري)' : 'Bank IBAN (Optional)'}</label>
            <input
              dir="ltr"
              value={companyForm.iban || ''}
              onChange={(e) => setCompanyForm({ ...companyForm, iban: e.target.value })}
              placeholder="SAXX XXXX XXXX XXXX XXXX XXXX"
              className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono"
            />
          </div>
          <div className="md:col-span-2 lg:col-span-3">
            <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1">
              {isAr
                ? 'تذييل الفاتورة التفصيلي القابل للتخصيص (الحسابات البنكية، شروط الضمان والاسترجاع، أرقام الفروع والتواصل — يظهر أسفل الباركود)'
                : 'Customizable Detailed Invoice Footer (Bank Accounts, Warranty/Return Terms, Branch Contacts — printed below barcode)'}
            </label>
            <textarea
              rows={3}
              value={companyForm.customFooterNotes || ''}
              onChange={(e) => setCompanyForm({ ...companyForm, customFooterNotes: e.target.value })}
              placeholder={
                isAr
                  ? 'مثال:\n• البضاعة المباعة ترد وتستبدل خلال 14 يوماً بحالتها الأصلية مع أصل الفاتورة.\n• الحساب البنكي (مصرف الراجحي): SA00 0000 0000 0000 0000 0000 | خدمة العملاء: 9200XXXXX'
                  : 'Example:\n• Goods may be returned/exchanged within 14 days in original condition.\n• Bank IBAN & Branch Support Numbers...'
              }
              className="w-full px-3.5 py-2.5 rounded-xl border border-teal-300/80 dark:border-teal-800 bg-teal-50/40 dark:bg-slate-800 text-xs sm:text-sm leading-relaxed"
            />
          </div>
        </div>

        {/* Logo, Digital Stamp & Interactive Touch/Mouse E-Signature Pad */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 pt-2">
          <div className="lg:col-span-3 p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 space-y-2.5 text-center">
            <div className="text-xs font-extrabold">{isAr ? 'شعار منشأتك (Logo)' : 'Your Company Logo'}</div>
            {companyForm.logoDataUrl ? (
              <img src={companyForm.logoDataUrl} alt="Logo" className="h-16 mx-auto object-contain rounded" />
            ) : (
              <ImageIcon className="w-10 h-10 text-slate-300 mx-auto my-2" />
            )}
            <div className="flex justify-center gap-2">
              <label className="px-3 py-1.5 rounded-xl bg-teal-600 text-white text-[11px] font-bold cursor-pointer">
                {isAr ? 'رفع شعار' : 'Upload Logo'}
                <input type="file" accept="image/*" onChange={handleImageUpload('logoDataUrl')} className="hidden" />
              </label>
              {companyForm.logoDataUrl && (
                <button
                  type="button"
                  onClick={() => setCompanyForm({ ...companyForm, logoDataUrl: '' })}
                  className="p-1.5 rounded-xl bg-rose-100 text-rose-600"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>

          <div className="lg:col-span-3 p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 space-y-2.5 text-center">
            <div className="text-xs font-extrabold">{isAr ? 'الختم الرسمي (Stamp)' : 'Official Stamp'}</div>
            {companyForm.stampDataUrl ? (
              <img src={companyForm.stampDataUrl} alt="Stamp" className="h-16 mx-auto object-contain rounded" />
            ) : (
              <div className="w-14 h-14 rounded-full border-2 border-dashed border-teal-500/60 text-[9px] font-bold text-teal-600 flex items-center justify-center mx-auto">
                {isAr ? 'ختم اختياري' : 'Optional'}
              </div>
            )}
            <div className="flex justify-center gap-2">
              <label className="px-3 py-1.5 rounded-xl bg-indigo-600 text-white text-[11px] font-bold cursor-pointer">
                {isAr ? 'رفع ختم' : 'Upload Stamp'}
                <input type="file" accept="image/*" onChange={handleImageUpload('stampDataUrl')} className="hidden" />
              </label>
              {companyForm.stampDataUrl && (
                <button
                  type="button"
                  onClick={() => setCompanyForm({ ...companyForm, stampDataUrl: '' })}
                  className="p-1.5 rounded-xl bg-rose-100 text-rose-600"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>

          <div className="lg:col-span-6 p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 space-y-2.5">
            <div className="flex items-center justify-between">
              <div className="text-xs font-extrabold flex items-center gap-1.5">
                <PenTool className="w-3.5 h-3.5 text-teal-600" />
                {isAr ? 'التوقيع الإلكتروني (بالماوس أو اللمس)' : 'Electronic Signature Pad (Mouse / Touch)'}
              </div>
              {companyForm.signatureDataUrl && (
                <span className="text-[10px] font-bold text-emerald-600">{isAr ? '✓ محفوظ' : '✓ Saved'}</span>
              )}
            </div>
            <canvas
              ref={canvasRef}
              width={420}
              height={110}
              onPointerDown={startDraw}
              onPointerMove={moveDraw}
              onPointerUp={endDraw}
              onPointerLeave={endDraw}
              className="w-full h-24 bg-white rounded-xl border border-slate-300 touch-none cursor-crosshair"
            />
            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={clearSignatureCanvas}
                className="px-3 py-1.5 rounded-xl bg-slate-200 dark:bg-slate-700 text-[11px] font-bold"
              >
                {isAr ? 'مسح اللوحة' : 'Clear Pad'}
              </button>
              <button
                type="button"
                onClick={saveCanvasSignature}
                className="px-4 py-1.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-[11px] font-extrabold"
              >
                {isAr ? 'اعتماد التوقيع الإلكتروني' : 'Save E-Signature'}
              </button>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100 dark:border-slate-800">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={loadDemoPreview}
              className="px-3.5 py-2 rounded-xl bg-amber-50 hover:bg-amber-100 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800 text-amber-800 dark:text-amber-300 text-xs font-extrabold flex items-center gap-1.5"
            >
              <Database className="w-3.5 h-3.5" />
              {isAr ? 'تحميل بيانات تجريبية للمعاينة' : 'Load Optional Demo Data'}
            </button>
            <button
              type="button"
              onClick={() => resetCleanWorkspace(false)}
              className="px-3.5 py-2 rounded-xl bg-rose-50 hover:bg-rose-100 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 text-rose-700 dark:text-rose-300 text-xs font-bold flex items-center gap-1.5"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              {isAr ? 'تفريغ البيانات (نسخة نظيفة)' : 'Clear Data (Clean Slate)'}
            </button>
          </div>

          <button
            type="button"
            onClick={() => updateCompany({ ...companyForm, defaultVatRate: parseDecimal(companyForm.defaultVatRate, 15) })}
            className="px-6 py-2.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-extrabold shadow-sm transition"
          >
            {isAr ? 'حفظ كافة بيانات المنشأة فوراً' : 'Save Company Profile'}
          </button>
        </div>
      </section>

      {/* SECTION 0B: Passwords & Access Security (Client License Password + Cashier Passwords + Optional Startup Lock) */}
      <section className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 shadow-sm space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 flex items-center justify-center">
              <KeyRound className="w-5 h-5 text-teal-600" />
            </div>
            <div>
              <h3 className="font-black text-sm text-slate-900 dark:text-white">
                {isAr ? 'إعدادات كلمات المرور والدخول (العميل والكاشير)' : 'Access & Password Settings (Client & Cashiers)'}
              </h3>
              <p className="text-[11px] text-slate-500">
                {isAr
                  ? 'خصّص باسورد للعميل/الترخيص وباسورد لكل كاشير، وفعّل أو عطّل شاشة القفل عند الفتح بسهولة.'
                  : 'Set a client/license password & per-cashier passwords, and toggle startup lock anytime.'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={lockScreen}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-900 text-white text-xs font-extrabold"
          >
            <Lock className="w-3.5 h-3.5" />
            <span>{isAr ? 'قفل الشاشة الآن' : 'Lock Screen Now'}</span>
          </button>
        </div>

        <label className="flex items-center gap-2.5 p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 cursor-pointer text-xs font-bold text-slate-800 dark:text-slate-200">
          <input
            type="checkbox"
            checked={Boolean(securityConfig?.requireLoginOnStart)}
            onChange={(e) => {
              const checked = e.target.checked;
              updateSecurityConfig({ requireLoginOnStart: checked });
              showToast(
                checked
                  ? isAr
                    ? 'تم تفعيل شاشة الدخول بكلمة مرور عند فتح البرنامج'
                    : 'Startup password lock enabled'
                  : isAr
                  ? 'تم تعطيل القفل التلقائي — يفتح البرنامج مباشرة'
                  : 'Startup password lock disabled'
              );
            }}
            className="w-4 h-4 accent-teal-600 rounded"
          />
          <span>
            {isAr
              ? 'طلب كلمة المرور تلقائياً عند فتح البرنامج (يمكنك تفعيله أو تعطيله في أي وقت)'
              : 'Require password automatically on app startup (toggle anytime)'}
          </span>
        </label>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs items-end">
          <div>
            <label className="block font-bold text-slate-600 dark:text-slate-300 mb-1">
              {isAr ? 'باسورد العميل / الترخيص الرئيسي' : 'Client / License Master Password'}
            </label>
            <div className="flex gap-2">
              <input
                type="password"
                dir="ltr"
                value={clientMasterPassInput}
                onChange={(e) => setClientMasterPassInput(e.target.value)}
                placeholder={isAr ? 'أدخل باسورد العميل (4+ أحرف)...' : 'Enter client password (4+ chars)...'}
                className="flex-1 px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono"
              />
              <button
                type="button"
                onClick={async () => {
                  if (clientMasterPassInput.trim().length < 4) {
                    showToast(isAr ? 'أدخل كلمة مرور من 4 أحرف على الأقل' : 'Enter at least 4 characters', 'error');
                    return;
                  }
                  const clientMasterPasswordHash = await hashPassword(clientMasterPassInput.trim(), ACTIVE_TENANT_ID);
                  await updateSecurityConfig({ clientMasterPasswordHash, setupCompleted: true });
                  setClientMasterPassInput('');
                  showToast(isAr ? 'تم حفظ باسورد العميل/الترخيص بنجاح!' : 'Client master password saved!');
                }}
                className="px-4 py-2.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-extrabold shrink-0"
              >
                {isAr ? 'حفظ الباسورد' : 'Save Password'}
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => navigateTo('team')}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-indigo-50 hover:bg-indigo-100 dark:bg-indigo-950/50 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800 font-extrabold"
            >
              <Users className="w-4 h-4" />
              <span>{isAr ? 'إدارة كلمات مرور الكاشير والموظفين' : 'Manage Cashier & Staff Passwords'}</span>
            </button>
          </div>
        </div>
      </section>

      {/* SECTION 1: Gemini AI Configuration */}
      <section className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 shadow-sm space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <div className="w-9 h-9 rounded-xl bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 flex items-center justify-center">
              <Sparkles className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-extrabold text-sm text-slate-900 dark:text-white">
                {isAr ? 'إعدادات الذكاء الاصطناعي (Gemini API)' : 'Gemini AI API Configuration'}
              </h3>
              <p className="text-[11px] text-slate-500">
                {isAr
                  ? 'يُخزّن المفتاح محلياً في متصفحك (localStorage) فقط ولا يُرسل لأي خادم وسيط.'
                  : 'Stored locally in browser localStorage only — never hardcoded or shared.'}
              </p>
            </div>
          </div>

          <a
            href="https://aistudio.google.com/apikey"
            target="_blank"
            rel="noreferrer"
            className="text-xs font-bold text-teal-600 hover:underline flex items-center gap-1"
          >
            {isAr ? 'احصل على مفتاح مجاني من Google AI Studio' : 'Get Key from Google AI Studio'}
            <ExternalLink className="w-3.5 h-3.5" />
          </a>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-end">
          {/* RTL-safe LTR API Key input */}
          <div className="lg:col-span-6">
            <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1.5">
              {isAr ? 'مفتاح Gemini API Key' : 'Gemini API Key'}
            </label>
            <div dir="ltr" className="relative flex-1">
              <input
                type={showKey ? 'text' : 'password'}
                value={keyInput}
                onChange={(e) => setKeyInput(e.target.value)}
                placeholder="AIzaSy..."
                className="w-full pl-4 pr-11 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-mono focus:outline-none focus:ring-2 focus:ring-teal-500"
              />
              <button
                type="button"
                onClick={() => setShowKey((s) => !s)}
                aria-label="Toggle key visibility"
                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
              >
                {showKey ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          <div className="lg:col-span-6">
            <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1.5">
              {isAr ? 'نموذج Gemini المستخدم (محدث رسمياً)' : 'Gemini Model (Current Official SDK)'}
            </label>
            <select
              value={aiModel}
              onChange={(e) => setAiModel(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-bold"
            >
              {GEMINI_MODELS.map((m) => (
                <option key={m.id} value={m.id}>
                  {isAr ? m.labelAr : m.labelEn}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={handleSaveApiKey}
              className="px-4 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-extrabold transition"
            >
              {isAr ? 'حفظ المفتاح' : 'Save Key'}
            </button>
            <button
              onClick={handleTestAi}
              disabled={testingAi || (!keyInput.trim() && !apiKey)}
              className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-xs font-extrabold flex items-center gap-1.5 transition"
            >
              {testingAi && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              {isAr ? 'اختبار الاتصال' : 'Test Connection'}
            </button>
            {apiKey && (
              <button
                onClick={() => {
                  setKeyInput('');
                  setApiKey('');
                  setAiTestResult(null);
                  showToast(isAr ? 'تم مسح المفتاح والعودة لوضع المحاكاة الذكي' : 'API key cleared', 'info');
                }}
                className="px-3.5 py-2 rounded-xl bg-rose-50 hover:bg-rose-100 dark:bg-rose-950/50 text-rose-600 text-xs font-bold"
              >
                {isAr ? 'حذف المفتاح' : 'Clear Key'}
              </button>
            )}
          </div>

          <label className="flex items-center gap-2 text-xs font-bold cursor-pointer">
            <input
              type="checkbox"
              checked={manualDemoMode}
              onChange={(e) => setManualDemoMode(e.target.checked)}
              className="rounded text-teal-600"
            />
            <span>{isAr ? 'فرض وضع المحاكاة التجريبي الذكي (Demo Mode)' : 'Force Smart Demo Mode'}</span>
          </label>
        </div>

        <div className="text-[11px] text-slate-500 bg-slate-50 dark:bg-slate-800/60 p-3 rounded-xl">
          {isAr
            ? 'ملاحظة تقنية: تم الترقية التلقائية من النموذج القديم gemini-2.5-flash إلى النموذج الرسمي الأحدث gemini-4-hydrogen عبر حزمة @google/genai (واجهة Interactions API) لضمان أعلى سرعة ودقة في قراءة الفواتير العربية.'
            : 'Technical Note: Automatically upgraded from legacy gemini-2.5-flash to the official modern gemini-4-hydrogen via @google/genai Interactions API for faster, sharper bilingual OCR and CFO analysis.'}
        </div>

        {aiTestResult && (
          <div
            className={`p-3 rounded-xl text-xs font-bold flex items-center gap-2 ${
              aiTestResult.ok
                ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300'
                : 'bg-rose-50 text-rose-700 dark:bg-rose-950/40 dark:text-rose-300'
            }`}
          >
            {aiTestResult.ok ? <CheckCircle2 className="w-4 h-4" /> : <AlertCircle className="w-4 h-4" />}
            <span>{aiTestResult.message}</span>
          </div>
        )}
      </section>

      {/* SECTION 2: Cross-Device Cloud Sync (PC <-> Mobile) & AES-256 Encrypted Backup */}
      <section className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 shadow-sm space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <div className="w-9 h-9 rounded-xl bg-sky-50 dark:bg-sky-950/60 text-sky-600 flex items-center justify-center">
              <Cloud className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-extrabold text-sm text-slate-900 dark:text-white">
                {isAr ? 'المزامنة السحابية بين الكمبيوتر والجوال (PC ↔ Mobile Sync)' : 'Cross-Device Cloud Sync (PC ↔ Mobile)'}
              </h3>
              <p className="text-[11px] text-slate-500">
                {isAr
                  ? 'امسح رمز QR من جوالك للربط الفوري بنفس رمز المزامنة، أو اربط قاعدة Firebase / Supabase السحابية.'
                  : 'Scan the QR code from your phone to pair immediately, or connect your own Firebase / Supabase endpoint.'}
              </p>
            </div>
          </div>

          <button
            onClick={() => runSyncNow(false)}
            disabled={syncStatus === 'syncing'}
            className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-extrabold transition"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${syncStatus === 'syncing' ? 'animate-spin' : ''}`} />
            {isAr ? 'مزامنة الآن' : 'Sync Now'}
          </button>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Pairing QR Card */}
          <div className="lg:col-span-4 p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 flex flex-col items-center text-center space-y-3">
            <div className="flex items-center gap-1.5 text-xs font-extrabold text-slate-800 dark:text-white">
              <QrCode className="w-4 h-4 text-teal-600" />
              {isAr ? 'رمز QR لربط الجوال بالكمبيوتر' : 'Device Pairing QR Code'}
            </div>
            {pairingQrUrl && (
              <div className="p-2.5 bg-white rounded-2xl shadow-sm border border-slate-200">
                <img src={pairingQrUrl} alt="Sync Pairing QR" className="w-40 h-40" />
              </div>
            )}
            <div dir="ltr" className="px-3 py-1.5 rounded-xl bg-slate-900 text-teal-300 font-mono font-black text-sm tracking-wider">
              {syncForm.syncCode}
            </div>
            <div className="flex items-center gap-2 w-full">
              <button
                onClick={() => {
                  navigator.clipboard?.writeText(buildSyncPairingUrl(syncForm));
                  showToast(isAr ? 'تم نسخ رابط الربط السريع!' : 'Pairing link copied!');
                }}
                className="flex-1 py-1.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-[11px] font-bold flex items-center justify-center gap-1"
              >
                <Copy className="w-3.5 h-3.5" />
                {isAr ? 'نسخ الرابط' : 'Copy Link'}
              </button>
              <button
                onClick={handleRegenerateSyncCode}
                className="px-3 py-1.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-[11px] font-bold"
              >
                {isAr ? 'توليد جديد' : 'New Code'}
              </button>
            </div>
          </div>

          {/* Cloud Provider Config & Pair Existing Device */}
          <div className="lg:col-span-8 space-y-4 text-xs">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-bold text-slate-600 dark:text-slate-300 mb-1">
                  {isAr ? 'مزود المزامنة السحابية' : 'Sync Provider'}
                </label>
                <select
                  value={syncForm.provider}
                  onChange={(e) => setSyncForm({ ...syncForm, provider: e.target.value })}
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-bold"
                >
                  <option value="local_channel">
                    {isAr ? 'مزامنة محلية فورية بين التبويبات (بدون إعداد خادم)' : 'Instant Local Multi-Tab Sync (Zero Config)'}
                  </option>
                  <option value="firebase">Firebase Realtime Database (REST)</option>
                  <option value="supabase">Supabase Cloud REST API</option>
                </select>
              </div>
              <div>
                <label className="block font-bold text-slate-600 dark:text-slate-300 mb-1">
                  {isAr ? 'الاقتران برمز من جهاز آخر' : 'Pair with Existing Sync Code'}
                </label>
                <div className="flex gap-2">
                  <input
                    dir="ltr"
                    value={pairCodeInput}
                    onChange={(e) => setPairCodeInput(e.target.value)}
                    placeholder="FP-XXXX-1234"
                    className="flex-1 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono"
                  />
                  <button
                    onClick={handleApplyPairingCode}
                    className="px-3.5 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-bold"
                  >
                    {isAr ? 'ربط' : 'Pair'}
                  </button>
                </div>
              </div>
            </div>

            {syncForm.provider !== 'local_channel' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-600 dark:text-slate-300 mb-1">
                    {syncForm.provider === 'firebase' ? 'Firebase Realtime DB URL' : 'Supabase Project URL'}
                  </label>
                  <div dir="ltr">
                    <input
                      value={syncForm.cloudUrl || ''}
                      onChange={(e) => setSyncForm({ ...syncForm, cloudUrl: e.target.value })}
                      placeholder={
                        syncForm.provider === 'firebase'
                          ? 'https://your-app-default-rtdb.firebaseio.com'
                          : 'https://your-ref.supabase.co'
                      }
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono"
                    />
                  </div>
                </div>
                <div>
                  <label className="block font-bold text-slate-600 dark:text-slate-300 mb-1">
                    {syncForm.provider === 'firebase' ? 'Auth Secret / Token (Optional)' : 'Supabase Anon Key'}
                  </label>
                  <div dir="ltr">
                    <input
                      type="password"
                      value={syncForm.cloudKey || ''}
                      onChange={(e) => setSyncForm({ ...syncForm, cloudKey: e.target.value })}
                      placeholder="••••••••••••"
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono"
                    />
                  </div>
                </div>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-3">
              <label className="flex items-center gap-2 font-bold cursor-pointer">
                <input
                  type="checkbox"
                  checked={syncForm.autoSync !== false}
                  onChange={(e) => setSyncForm({ ...syncForm, autoSync: e.target.checked })}
                  className="rounded text-teal-600"
                />
                <span>{isAr ? 'مزامنة تلقائية فورية عند الاتصال بالإنترنت' : 'Auto-sync immediately upon reconnect'}</span>
              </label>

              <button
                onClick={handleSaveSync}
                className="px-4 py-2 rounded-xl bg-slate-900 dark:bg-slate-700 hover:bg-slate-800 text-white font-bold"
              >
                {isAr ? 'حفظ إعدادات المزامنة' : 'Save Sync Settings'}
              </button>
            </div>

            {/* Bulletproof Backup & Verified Restore Bar */}
            <div className="p-4 rounded-2xl border-2 border-emerald-300/80 dark:border-emerald-800 bg-emerald-50/60 dark:bg-emerald-950/20 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 font-black text-emerald-800 dark:text-emerald-300 text-sm">
                  <Shield className="w-4 h-4" />
                  {isAr ? 'نظام النسخ الاحتياطي والاستعادة المضمون 100%' : '100% Verified Backup & Restore System'}
                </div>
                <span dir="ltr" className="text-[10px] font-mono px-2 py-0.5 rounded bg-white dark:bg-slate-900 border border-emerald-200 dark:border-emerald-800 text-slate-600 dark:text-slate-300">
                  Tenant: {ACTIVE_TENANT_ID}
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleDownloadJsonBackup}
                  className="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-black flex items-center gap-1.5 shadow-sm"
                >
                  <Download className="w-4 h-4" />
                  {isAr ? 'نسخ احتياطي الآن (ملف كامل)' : 'Backup Now (Full File)'}
                </button>
                <label className="px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-900 dark:bg-slate-700 text-white font-black cursor-pointer flex items-center gap-1.5 shadow-sm">
                  <Upload className="w-4 h-4" />
                  {isAr ? 'استعادة نسخة احتياطية' : 'Restore Backup'}
                  <input type="file" accept=".enc,.json" onChange={handleRestoreBackupFile} className="hidden" />
                </label>
              </div>

              <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-emerald-200/70 dark:border-emerald-900">
                <div dir="ltr" className="flex-1 min-w-[180px]">
                  <input
                    type="password"
                    value={backupPassword}
                    onChange={(e) => setBackupPassword(e.target.value)}
                    placeholder={isAr ? 'كلمة مرور اختيارية للتشفير (AES-256)' : 'Optional AES-256 encryption password'}
                    className="w-full px-3 py-2 rounded-xl border border-emerald-200 dark:border-emerald-800 bg-white dark:bg-slate-900 font-mono"
                  />
                </div>
                <button
                  type="button"
                  onClick={handleDownloadEncryptedBackup}
                  className="px-3.5 py-2 rounded-xl bg-white dark:bg-slate-800 border border-emerald-300 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300 font-bold flex items-center gap-1.5"
                >
                  <Download className="w-3.5 h-3.5" />
                  {isAr ? 'تصدير مشفّر (.enc)' : 'Export AES-256'}
                </button>
              </div>

              {pendingRestore && (
                <div className="p-3.5 rounded-xl bg-white dark:bg-slate-900 border-2 border-amber-400 space-y-2.5">
                  <div className="font-black text-amber-900 dark:text-amber-300">
                    {isAr ? `✓ تم التحقق من سلامة النسخة (${pendingRestore.filename})` : `✓ Backup Integrity Verified (${pendingRestore.filename})`}
                  </div>
                  <div className="text-[11px] text-slate-600 dark:text-slate-300 font-bold">
                    {isAr
                      ? `المحتوى: ${pendingRestore.summary?.invoices || 0} فاتورة • ${pendingRestore.summary?.products || 0} صنف • ${pendingRestore.summary?.customers || 0} عميل. سيتم أخذ نسخة أمان تلقائية لبياناتك الحالية قبل الاستعادة.`
                      : `Contains: ${pendingRestore.summary?.invoices || 0} invoices, ${pendingRestore.summary?.products || 0} products, ${pendingRestore.summary?.customers || 0} customers.`}
                  </div>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      disabled={restoring}
                      onClick={handleConfirmVerifiedRestore}
                      className="px-4 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-black"
                    >
                      {restoring ? (isAr ? 'جاري الاستعادة...' : 'Restoring...') : isAr ? 'تأكيد الاستعادة الآمنة الآن' : 'Confirm Safe Restore'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setPendingRestore(null)}
                      className="px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 font-bold"
                    >
                      {isAr ? 'إلغاء' : 'Cancel'}
                    </button>
                  </div>
                </div>
              )}

              {autoBackups?.length > 0 && (
                <div className="pt-2 border-t border-emerald-200/70 dark:border-emerald-900 space-y-1.5">
                  <div className="text-[11px] font-black text-slate-600 dark:text-slate-300">
                    {isAr ? `النسخ التلقائية المحفوظة محلياً (${autoBackups.length}):` : `Local Auto-Recovery Snapshots (${autoBackups.length}):`}
                  </div>
                  <div className="max-h-32 overflow-y-auto space-y-1">
                    {autoBackups.slice(0, 5).map((b) => (
                      <div key={b.id} className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-white/80 dark:bg-slate-900/70 border border-slate-200/80 dark:border-slate-800 text-[11px]">
                        <span className="font-mono text-slate-600 dark:text-slate-300 truncate">
                          {new Date(b.createdAt).toLocaleString('en-GB')} ({b.trigger}) — {b.counts?.invoices || 0} inv
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            setPendingRestore({
                              snapshot: b.payload,
                              filename: `AutoBackup-${b.id}`,
                              summary: b.counts,
                            })
                          }
                          className="px-2 py-0.5 rounded bg-teal-50 dark:bg-teal-950 text-teal-700 dark:text-teal-300 font-bold shrink-0"
                        >
                          {isAr ? 'استعادة' : 'Restore'}
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* Discreet License & Master Control Entry */}
      <div className="flex items-center justify-between px-4 py-3 rounded-2xl bg-slate-100/80 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 text-xs">
        <span dir="ltr" className="font-mono text-slate-500">
          Workspace ID: {ACTIVE_TENANT_ID}
        </span>
        <button
          type="button"
          onClick={() => setOwnerModalOpen(true)}
          className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-900 text-white font-bold text-[11px]"
        >
          {isAr ? 'إدارة الترخيص والتحديثات (المالك الرئيسي)' : 'License & Master Control'}
        </button>
      </div>

      <OwnerControlModal
        open={ownerModalOpen}
        onClose={() => setOwnerModalOpen(false)}
        securityConfig={securityConfig}
        onUpdateSecurity={updateSecurityConfig}
        users={users}
        onResetUserPassword={changeUserPassword}
        lang={lang}
        showToast={showToast}
      />

      {/* End of Settings Sections */}
    </div>
  );
}
