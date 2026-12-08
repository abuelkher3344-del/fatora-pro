import React, { useState } from 'react';
import {
  Shield,
  X,
  Lock,
  Unlock,
  KeyRound,
  RefreshCw,
  CheckCircle2,
  AlertTriangle,
  Copy,
  Building2,
} from 'lucide-react';
import {
  APP_VERSION,
  verifyOwnerMasterPassword,
  hashOwnerMasterPassword,
  hashPassword,
  generateSignedLicenseCode,
  verifySignedLicenseCode,
} from '../utils/securityLicense';
import { ACTIVE_TENANT_ID, createIsolatedTenantWorkspace } from '../utils/tenantManager';

export default function OwnerControlModal({
  open,
  onClose,
  securityConfig,
  onUpdateSecurity,
  users = [],
  onResetUserPassword,
  lang = 'ar',
  showToast,
}) {
  const isAr = lang === 'ar';
  const [unlocked, setUnlocked] = useState(false);
  const [masterInput, setMasterInput] = useState('');
  const [authError, setAuthError] = useState('');

  // Control fields
  const [licenseStatus, setLicenseStatus] = useState(securityConfig?.licenseStatus || 'active');
  const [licenseExpiresAt, setLicenseExpiresAt] = useState(securityConfig?.licenseExpiresAt || '');
  const [licenseMessage, setLicenseMessage] = useState(securityConfig?.licenseMessage || '');
  const [updateManifestUrl, setUpdateManifestUrl] = useState(securityConfig?.updateManifestUrl || '');
  const [latestAvailableVersion, setLatestAvailableVersion] = useState(securityConfig?.latestAvailableVersion || APP_VERSION);
  const [updateNotes, setUpdateNotes] = useState(securityConfig?.updateNotes || '');
  const [updateDownloadUrl, setUpdateDownloadUrl] = useState(securityConfig?.updateDownloadUrl || '');

  // Password management
  const [newOwnerPass, setNewOwnerPass] = useState('');
  const [newClientPass, setNewClientPass] = useState('');
  const [targetUserId, setTargetUserId] = useState(users[0]?.id || 'u-admin');
  const [targetUserPass, setTargetUserPass] = useState('');

  // Signed offline code generator & verifier
  const [codeTargetTenant, setCodeTargetTenant] = useState(ACTIVE_TENANT_ID);
  const [codeStatus, setCodeStatus] = useState('ACTIVE');
  const [codeExpiry, setCodeExpiry] = useState('PERM');
  const [generatedCode, setGeneratedCode] = useState('');
  const [applyCodeInput, setApplyCodeInput] = useState('');
  const [newClientLabel, setNewClientLabel] = useState('');
  const [checkingRemote, setCheckingRemote] = useState(false);

  if (!open) return null;

  const handleUnlock = async (e) => {
    e.preventDefault();
    const ok = await verifyOwnerMasterPassword(masterInput, securityConfig?.ownerPasswordHash);
    if (!ok) {
      setAuthError(isAr ? 'كلمة مرور المالك الرئيسي غير صحيحة' : 'Invalid Master Owner Password');
      return;
    }
    setAuthError('');
    setUnlocked(true);
    setLicenseStatus(securityConfig?.licenseStatus || 'active');
    setLicenseExpiresAt(securityConfig?.licenseExpiresAt || '');
    setLicenseMessage(securityConfig?.licenseMessage || '');
    setUpdateManifestUrl(securityConfig?.updateManifestUrl || '');
    setLatestAvailableVersion(securityConfig?.latestAvailableVersion || APP_VERSION);
    setUpdateNotes(securityConfig?.updateNotes || '');
    setUpdateDownloadUrl(securityConfig?.updateDownloadUrl || '');
  };

  const handleSaveControl = async () => {
    await onUpdateSecurity({
      licenseStatus,
      licenseExpiresAt: licenseExpiresAt.trim(),
      licenseMessage: licenseMessage.trim(),
      updateManifestUrl: updateManifestUrl.trim(),
      latestAvailableVersion: latestAvailableVersion.trim() || APP_VERSION,
      updateNotes: updateNotes.trim(),
      updateDownloadUrl: updateDownloadUrl.trim(),
    });
    showToast?.(isAr ? 'تم حفظ إعدادات الترخيص والتحكم بنجاح' : 'License & control settings saved');
  };

  const handleChangeOwnerPass = async () => {
    if (newOwnerPass.trim().length < 6) {
      showToast?.(isAr ? 'كلمة مرور المالك يجب أن تكون 6 أحرف على الأقل' : 'Owner password must be 6+ chars', 'error');
      return;
    }
    const ownerPasswordHash = await hashOwnerMasterPassword(newOwnerPass.trim());
    await onUpdateSecurity({ ownerPasswordHash });
    setNewOwnerPass('');
    showToast?.(isAr ? 'تم تحديث كلمة مرور المالك الرئيسي بنجاح' : 'Master owner password updated');
  };

  const handleSetClientMasterPass = async () => {
    if (newClientPass.trim().length < 4) {
      showToast?.(isAr ? 'كلمة مرور العميل يجب أن تكون 4 أحرف على الأقل' : 'Client password must be 4+ chars', 'error');
      return;
    }
    const clientMasterPasswordHash = await hashPassword(newClientPass.trim(), ACTIVE_TENANT_ID);
    await onUpdateSecurity({ clientMasterPasswordHash });
    setNewClientPass('');
    showToast?.(isAr ? 'تم تعيين كلمة المرور الرئيسية للعميل' : 'Client master password updated');
  };

  const handleResetStaff = async () => {
    if (!targetUserId || targetUserPass.trim().length < 3) {
      showToast?.(isAr ? 'أدخل كلمة مرور جديدة من 3 أحرف على الأقل' : 'Enter a password of 3+ chars', 'error');
      return;
    }
    await onResetUserPassword?.(targetUserId, targetUserPass.trim());
    setTargetUserPass('');
  };

  const handleGenerateCode = async () => {
    const code = await generateSignedLicenseCode({
      tenantId: codeTargetTenant.trim() || ACTIVE_TENANT_ID,
      status: codeStatus,
      expiresAt: codeExpiry.trim() || 'PERM',
    });
    setGeneratedCode(code);
  };

  const handleApplyOfflineCode = async () => {
    const res = await verifySignedLicenseCode(applyCodeInput, ACTIVE_TENANT_ID);
    if (!res.ok) {
      showToast?.(isAr ? 'كود الترخيص غير صالح لهذا الجهاز' : 'Invalid license code for this installation', 'error');
      return;
    }
    await onUpdateSecurity({
      licenseStatus: res.status,
      licenseExpiresAt: res.expiresAt,
    });
    setLicenseStatus(res.status);
    setLicenseExpiresAt(res.expiresAt);
    setApplyCodeInput('');
    showToast?.(isAr ? 'تم تطبيق كود الترخيص بنجاح!' : 'License code applied!');
  };

  const handleCheckRemoteControl = async () => {
    if (!updateManifestUrl.trim()) {
      showToast?.(isAr ? 'أدخل رابط ملف التحديث/التراخيص JSON أولاً' : 'Enter remote manifest URL first', 'info');
      return;
    }
    setCheckingRemote(true);
    try {
      const res = await fetch(updateManifestUrl.trim(), { cache: 'no-store' });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      const clientOverride = data?.clients?.[ACTIVE_TENANT_ID] || {};
      const patch = {
        lastControlCheckAt: new Date().toISOString(),
        latestAvailableVersion: data.latestVersion || APP_VERSION,
        updateNotes: data.updateNotes || '',
        updateDownloadUrl: data.downloadUrl || '',
      };
      if (clientOverride.status) {
        patch.licenseStatus = clientOverride.status;
        setLicenseStatus(clientOverride.status);
      }
      if (clientOverride.expiresAt !== undefined) {
        patch.licenseExpiresAt = clientOverride.expiresAt;
        setLicenseExpiresAt(clientOverride.expiresAt);
      }
      if (clientOverride.message) {
        patch.licenseMessage = clientOverride.message;
        setLicenseMessage(clientOverride.message);
      }
      await onUpdateSecurity(patch);
      showToast?.(isAr ? 'تم فحص التحديثات والترخيص السحابي بنجاح' : 'Remote license & updates checked');
    } catch (err) {
      showToast?.(err?.message || 'Remote check failed', 'error');
    } finally {
      setCheckingRemote(false);
    }
  };

  const handleCreateIsolatedClient = () => {
    const id = createIsolatedTenantWorkspace(newClientLabel.trim());
    showToast?.(isAr ? `تم إنشاء بيئة عميل مستقلة (${id}) — جاري إعادة التحميل...` : `Created isolated workspace (${id})`);
    setTimeout(() => window.location.reload(), 600);
  };

  return (
    <div
      dir={isAr ? 'rtl' : 'ltr'}
      className="fixed inset-0 z-[120] bg-slate-950/75 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto no-print"
    >
      <div className="w-full max-w-2xl bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden my-auto">
        <div className="px-6 py-4 bg-slate-800 text-white flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <Shield className="w-5 h-5 text-teal-300" />
            <div>
              <h2 className="font-black text-sm sm:text-base">
                {isAr ? 'لوحة تحكم المالك الرئيسي وإدارة التراخيص' : 'Master Owner Control & Licensing'}
              </h2>
              <p dir="ltr" className="text-[11px] font-mono text-slate-300">
                Tenant ID: {ACTIVE_TENANT_ID} • v{APP_VERSION}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              setUnlocked(false);
              setMasterInput('');
              onClose();
            }}
            className="p-2 rounded-xl bg-white/10 hover:bg-white/20"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {!unlocked ? (
          <form onSubmit={handleUnlock} className="p-6 space-y-4">
            <p className="text-xs text-slate-600 dark:text-slate-300">
              {isAr
                ? 'هذه اللوحة مخصصة للمالك الرئيسي فقط للتحكم في تفعيل/إيقاف النسخة، التراخيص، التحديثات، وإعادة تعيين كلمات المرور.'
                : 'Restricted to the Master Owner for license activation/suspension, update channels, and password recovery.'}
            </p>
            <div>
              <label className="block text-xs font-extrabold text-slate-600 dark:text-slate-300 mb-1.5">
                {isAr ? 'كلمة مرور المالك الرئيسي' : 'Master Owner Password'}
              </label>
              <input
                type="password"
                dir="ltr"
                autoFocus
                required
                value={masterInput}
                onChange={(e) => setMasterInput(e.target.value)}
                placeholder="••••••••••••"
                className="w-full px-4 py-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 font-mono text-sm"
              />
            </div>
            {authError && (
              <div className="p-3 rounded-xl bg-rose-50 text-rose-700 text-xs font-bold flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>{authError}</span>
              </div>
            )}
            <button
              type="submit"
              className="w-full py-3 rounded-2xl bg-slate-800 hover:bg-slate-900 text-white font-black text-sm flex items-center justify-center gap-2"
            >
              <KeyRound className="w-4 h-4" />
              <span>{isAr ? 'فتح لوحة التحكم' : 'Unlock Owner Panel'}</span>
            </button>
          </form>
        ) : (
          <div className="p-6 space-y-5 max-h-[78vh] overflow-y-auto text-xs">
            {/* 1. Activation / Suspension */}
            <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-3">
              <div className="font-black text-sm text-slate-900 dark:text-white flex items-center gap-2">
                {licenseStatus === 'active' ? <Unlock className="w-4 h-4 text-emerald-600" /> : <Lock className="w-4 h-4 text-rose-600" />}
                {isAr ? 'حالة تفعيل النسخة والترخيص' : 'Installation License Status'}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-500 mb-1">{isAr ? 'الحالة' : 'Status'}</label>
                  <select
                    value={licenseStatus}
                    onChange={(e) => setLicenseStatus(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 font-bold"
                  >
                    <option value="active">{isAr ? 'مفعّلة وتعمل بالكامل (Active)' : 'Active'}</option>
                    <option value="suspended">{isAr ? 'موقوفة / معطّلة (Suspended)' : 'Suspended'}</option>
                  </select>
                </div>
                <div>
                  <label className="block font-bold text-slate-500 mb-1">
                    {isAr ? 'تاريخ انتهاء الترخيص (اختياري — اتركه فارغاً للدائم)' : 'Expiry Date (Optional)'}
                  </label>
                  <input
                    type="date"
                    dir="ltr"
                    value={licenseExpiresAt}
                    onChange={(e) => setLicenseExpiresAt(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 font-mono"
                  />
                </div>
              </div>
              <div>
                <label className="block font-bold text-slate-500 mb-1">
                  {isAr ? 'رسالة الإيقاف (تظهر للعميل عند التعطيل)' : 'Suspension Message'}
                </label>
                <input
                  type="text"
                  value={licenseMessage}
                  onChange={(e) => setLicenseMessage(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700"
                />
              </div>
            </div>

            {/* 2. Updates & Remote Manifest */}
            <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-3">
              <div className="font-black text-sm text-slate-900 dark:text-white">
                {isAr ? 'إدارة التحديثات والتحكم عن بُعد (اختياري)' : 'Updates & Remote Control Manifest'}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-500 mb-1">{isAr ? 'رابط ملف التحديثات JSON' : 'Manifest JSON URL'}</label>
                  <input
                    dir="ltr"
                    value={updateManifestUrl}
                    onChange={(e) => setUpdateManifestUrl(e.target.value)}
                    placeholder="https://example.com/fatora-control.json"
                    className="w-full px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 font-mono"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-500 mb-1">{isAr ? 'رقم أحدث إصدار متاح' : 'Latest Version'}</label>
                  <input
                    dir="ltr"
                    value={latestAvailableVersion}
                    onChange={(e) => setLatestAvailableVersion(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 font-mono"
                  />
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <input
                  value={updateNotes}
                  onChange={(e) => setUpdateNotes(e.target.value)}
                  placeholder={isAr ? 'ملاحظات التحديث...' : 'Update notes...'}
                  className="w-full px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700"
                />
                <input
                  dir="ltr"
                  value={updateDownloadUrl}
                  onChange={(e) => setUpdateDownloadUrl(e.target.value)}
                  placeholder={isAr ? 'رابط تحميل التحديث' : 'Update download URL'}
                  className="w-full px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 font-mono"
                />
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={handleSaveControl}
                  className="px-4 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-black flex items-center gap-1.5"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>{isAr ? 'حفظ التغييرات' : 'Save Changes'}</span>
                </button>
                <button
                  type="button"
                  disabled={checkingRemote}
                  onClick={handleCheckRemoteControl}
                  className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-900 text-white font-bold flex items-center gap-1.5"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${checkingRemote ? 'animate-spin' : ''}`} />
                  <span>{isAr ? 'فحص التحديثات والترخيص الآن' : 'Check Remote Now'}</span>
                </button>
              </div>
            </div>

            {/* 3. Offline Signed License Code Generator */}
            <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-3">
              <div className="font-black text-sm text-slate-900 dark:text-white">
                {isAr ? 'توليد وتطبيق أكواد الترخيص الأوفلاين (موقّعة رقمياً)' : 'Offline Signed License Codes'}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <input
                  dir="ltr"
                  value={codeTargetTenant}
                  onChange={(e) => setCodeTargetTenant(e.target.value)}
                  placeholder="Tenant ID"
                  className="px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 font-mono"
                />
                <select
                  value={codeStatus}
                  onChange={(e) => setCodeStatus(e.target.value)}
                  className="px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 font-bold"
                >
                  <option value="ACTIVE">{isAr ? 'تفعيل (ACTIVE)' : 'ACTIVE'}</option>
                  <option value="SUSPENDED">{isAr ? 'إيقاف (SUSPENDED)' : 'SUSPENDED'}</option>
                </select>
                <input
                  dir="ltr"
                  value={codeExpiry}
                  onChange={(e) => setCodeExpiry(e.target.value)}
                  placeholder="PERM أو 20271231"
                  className="px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 font-mono"
                />
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleGenerateCode}
                  className="px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold"
                >
                  {isAr ? 'توليد كود ترخيص' : 'Generate Code'}
                </button>
                {generatedCode && (
                  <div className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-slate-900 text-teal-300 font-mono font-black">
                    <span dir="ltr">{generatedCode}</span>
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard?.writeText(generatedCode);
                        showToast?.(isAr ? 'تم نسخ كود الترخيص' : 'Code copied');
                      }}
                    >
                      <Copy className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}
              </div>
              <div className="flex gap-2 pt-1">
                <input
                  dir="ltr"
                  value={applyCodeInput}
                  onChange={(e) => setApplyCodeInput(e.target.value)}
                  placeholder="FP-ACTV-PERM-XXXXXXXX"
                  className="flex-1 px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 font-mono"
                />
                <button
                  type="button"
                  onClick={handleApplyOfflineCode}
                  className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold"
                >
                  {isAr ? 'تطبيق الكود' : 'Apply'}
                </button>
              </div>
            </div>

            {/* 4. Master Passwords & Isolated Client Creation */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-2">
                <div className="font-black text-slate-900 dark:text-white">{isAr ? 'تغيير كلمة مرور المالك الرئيسي' : 'Change Owner Password'}</div>
                <input
                  type="password"
                  dir="ltr"
                  value={newOwnerPass}
                  onChange={(e) => setNewOwnerPass(e.target.value)}
                  placeholder={isAr ? 'كلمة مرور جديدة (6+ أحرف)' : 'New owner password'}
                  className="w-full px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 font-mono"
                />
                <button type="button" onClick={handleChangeOwnerPass} className="w-full py-2 rounded-xl bg-slate-800 text-white font-bold">
                  {isAr ? 'تحديث باسورد المالك' : 'Update Owner Password'}
                </button>
              </div>

              <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-2">
                <div className="font-black text-slate-900 dark:text-white">{isAr ? 'تعيين باسورد العميل الرئيسي' : 'Set Client Master Password'}</div>
                <input
                  type="password"
                  dir="ltr"
                  value={newClientPass}
                  onChange={(e) => setNewClientPass(e.target.value)}
                  placeholder={isAr ? 'باسورد العميل (4+ أحرف)' : 'Client master password'}
                  className="w-full px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 font-mono"
                />
                <button type="button" onClick={handleSetClientMasterPass} className="w-full py-2 rounded-xl bg-teal-600 text-white font-bold">
                  {isAr ? 'حفظ باسورد العميل' : 'Save Client Password'}
                </button>
              </div>
            </div>

            {users.length > 0 && (
              <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-2">
                <div className="font-black text-slate-900 dark:text-white">{isAr ? 'إعادة تعيين كلمة مرور موظف / كاشير' : 'Reset Staff Password'}</div>
                <div className="flex flex-wrap gap-2">
                  <select
                    value={targetUserId}
                    onChange={(e) => setTargetUserId(e.target.value)}
                    className="flex-1 min-w-[140px] px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 font-bold"
                  >
                    {users.map((u) => (
                      <option key={u.id} value={u.id}>
                        {u.name} ({u.role})
                      </option>
                    ))}
                  </select>
                  <input
                    type="password"
                    dir="ltr"
                    value={targetUserPass}
                    onChange={(e) => setTargetUserPass(e.target.value)}
                    placeholder={isAr ? 'كلمة المرور الجديدة' : 'New password'}
                    className="flex-1 min-w-[140px] px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 font-mono"
                  />
                  <button type="button" onClick={handleResetStaff} className="px-4 py-2 rounded-xl bg-amber-600 text-white font-bold">
                    {isAr ? 'تعيين' : 'Reset'}
                  </button>
                </div>
              </div>
            )}

            <div className="p-4 rounded-2xl bg-teal-50/70 dark:bg-teal-950/30 border border-teal-200 dark:border-teal-800 space-y-2">
              <div className="font-black text-teal-900 dark:text-teal-200 flex items-center gap-1.5">
                <Building2 className="w-4 h-4" />
                {isAr ? 'إنشاء بيئة عميل جديدة معزولة 100% (Tenant جديد)' : 'Create New 100% Isolated Client Workspace'}
              </div>
              <div className="flex gap-2">
                <input
                  value={newClientLabel}
                  onChange={(e) => setNewClientLabel(e.target.value)}
                  placeholder={isAr ? 'اسم العميل / المنشأة الجديدة...' : 'New client label...'}
                  className="flex-1 px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-teal-200 dark:border-teal-800"
                />
                <button type="button" onClick={handleCreateIsolatedClient} className="px-4 py-2 rounded-xl bg-teal-700 text-white font-bold">
                  {isAr ? 'إنشاء بيئة مستقلة' : 'Create Isolated Tenant'}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
