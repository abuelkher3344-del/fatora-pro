import React, { useState } from 'react';
import { Lock, Eye, EyeOff, ShieldCheck, KeyRound, Building2, AlertCircle, UserCheck } from 'lucide-react';
import { ROLES } from '../i18n/translations';
import { isLicenseBlocked, verifySignedLicenseCode } from '../utils/securityLicense';
import { ACTIVE_TENANT_ID } from '../utils/tenantManager';
import OwnerControlModal from './OwnerControlModal';

export default function LoginScreen({
  users,
  company,
  securityConfig,
  lang = 'ar',
  onLogin,
  onUpdateSecurity,
  onResetUserPassword,
  showToast,
}) {
  const isAr = lang === 'ar';
  const activeUsers = users.filter((u) => u.active !== false);
  const [selectedUserId, setSelectedUserId] = useState(activeUsers[0]?.id || 'u-admin');
  const [password, setPassword] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [ownerModalOpen, setOwnerModalOpen] = useState(false);
  const [activationCode, setActivationCode] = useState('');

  const licenseCheck = isLicenseBlocked(securityConfig);
  const displayName =
    (isAr ? company?.nameAr?.trim() : company?.nameEn?.trim() || company?.nameAr?.trim()) ||
    (isAr ? 'فاتورة برو' : 'Fatora Pro');

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (submitting) return;
    setError('');
    setSubmitting(true);
    try {
      const ok = await onLogin(selectedUserId, password);
      if (!ok) {
        setError(isAr ? 'كلمة المرور غير صحيحة — يرجى المحاولة مرة أخرى' : 'Invalid password — please try again');
      } else {
        setPassword('');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleActivateOfflineCode = async (e) => {
    e.preventDefault();
    const res = await verifySignedLicenseCode(activationCode, ACTIVE_TENANT_ID);
    if (!res.ok) {
      setError(isAr ? 'كود التفعيل غير صالح لهذا الجهاز' : 'Invalid activation code');
      return;
    }
    await onUpdateSecurity({ licenseStatus: res.status, licenseExpiresAt: res.expiresAt });
    setActivationCode('');
    setError('');
    showToast?.(isAr ? 'تم تحديث حالة الترخيص بنجاح!' : 'License updated!');
  };

  return (
    <div
      dir={isAr ? 'rtl' : 'ltr'}
      className="min-h-screen bg-gradient-to-br from-slate-100 via-slate-50 to-teal-50/40 dark:from-slate-950 dark:via-slate-900 dark:to-slate-950 flex flex-col items-center justify-center p-4"
    >
      <div className="w-full max-w-md bg-white dark:bg-slate-900 rounded-3xl border border-slate-200/90 dark:border-slate-800 shadow-2xl overflow-hidden">
        {/* Clean White-Label Header */}
        <div className="p-6 bg-gradient-to-br from-slate-700 to-teal-700 text-white text-center space-y-2.5">
          {company?.logoDataUrl ? (
            <img
              src={company.logoDataUrl}
              alt={displayName}
              className="w-16 h-16 rounded-2xl object-contain bg-white p-1.5 mx-auto shadow-md"
            />
          ) : (
            <div className="w-16 h-16 rounded-2xl bg-white/15 backdrop-blur flex items-center justify-center mx-auto shadow-inner">
              <Building2 className="w-8 h-8 text-white" />
            </div>
          )}
          <div>
            <h1 className="text-xl font-black tracking-tight">{displayName}</h1>
            <p className="text-xs text-teal-100 font-semibold mt-0.5">
              {isAr ? 'نظام الفوترة والمحاسبة والمخزون المستقل' : 'Independent Invoicing, POS & Accounting System'}
            </p>
          </div>
        </div>

        <div className="p-6 space-y-5">
          {licenseCheck.blocked ? (
            <div className="space-y-4">
              <div className="p-4 rounded-2xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-center space-y-2">
                <Lock className="w-10 h-10 text-rose-600 mx-auto" />
                <h2 className="font-black text-base text-rose-900 dark:text-rose-200">
                  {isAr ? 'النسخة موقوفة مؤقتاً' : 'Installation Suspended'}
                </h2>
                <p className="text-xs text-rose-700 dark:text-rose-300 leading-relaxed">{licenseCheck.reason}</p>
                <div dir="ltr" className="text-[11px] font-mono text-slate-500 pt-1">
                  ID: {ACTIVE_TENANT_ID}
                </div>
              </div>

              <form onSubmit={handleActivateOfflineCode} className="space-y-2.5">
                <label className="block text-xs font-extrabold text-slate-600 dark:text-slate-300">
                  {isAr ? 'إدخال كود التفعيل / التجديد' : 'Enter Activation Code'}
                </label>
                <div className="flex gap-2">
                  <input
                    dir="ltr"
                    value={activationCode}
                    onChange={(e) => setActivationCode(e.target.value)}
                    placeholder="FP-ACTV-PERM-XXXXXXXX"
                    className="flex-1 px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-mono text-xs"
                  />
                  <button
                    type="submit"
                    className="px-4 py-2.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-black text-xs"
                  >
                    {isAr ? 'تفعيل' : 'Activate'}
                  </button>
                </div>
              </form>

              {error && (
                <div className="p-3 rounded-xl bg-rose-50 text-rose-700 text-xs font-bold flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{error}</span>
                </div>
              )}
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label className="text-xs font-extrabold text-slate-600 dark:text-slate-300 flex items-center gap-1.5 mb-1.5">
                  <UserCheck className="w-3.5 h-3.5 text-teal-600" />
                  {isAr ? 'اختر المستخدم / الكاشير' : 'Select Staff / Cashier Account'}
                </label>
                <select
                  value={selectedUserId}
                  onChange={(e) => setSelectedUserId(e.target.value)}
                  className="w-full px-3.5 py-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm font-extrabold text-slate-800 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-500"
                >
                  {activeUsers.map((u) => {
                    const roleMeta = ROLES[u.role] || ROLES.cashier;
                    return (
                      <option key={u.id} value={u.id}>
                        {u.name} — {isAr ? roleMeta.shortAr : roleMeta.shortEn}
                      </option>
                    );
                  })}
                </select>
              </div>

              <div>
                <label className="text-xs font-extrabold text-slate-600 dark:text-slate-300 flex items-center gap-1.5 mb-1.5">
                  <KeyRound className="w-3.5 h-3.5 text-teal-600" />
                  {isAr ? 'كلمة المرور' : 'Password'}
                </label>
                <div dir="ltr" className="relative">
                  <input
                    type={showPass ? 'text' : 'password'}
                    autoFocus
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••"
                    className="w-full pl-4 pr-11 py-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-mono text-base font-bold focus:outline-none focus:ring-2 focus:ring-teal-500"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPass((s) => !s)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                  >
                    {showPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
                {!securityConfig?.setupCompleted && (
                  <p className="text-[11px] text-slate-400 mt-1.5">
                    {isAr
                      ? 'كلمة المرور الافتراضية للمدير عند أول تشغيل: 1234 (يُنصح بتغييرها من الإعدادات أو الموظفين).'
                      : 'Default first-run Admin password: 1234 (change it in Team / Settings).'}
                  </p>
                )}
              </div>

              {error && (
                <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 text-xs font-bold flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{error}</span>
                </div>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="w-full py-3.5 rounded-2xl bg-gradient-to-r from-teal-600 to-emerald-600 hover:brightness-105 disabled:opacity-60 text-white font-black text-sm shadow-lg flex items-center justify-center gap-2 transition"
              >
                <ShieldCheck className="w-4.5 h-4.5" />
                <span>{isAr ? 'تسجيل الدخول الآمن' : 'Secure Sign In'}</span>
              </button>
            </form>
          )}

          {/* Footer: Tenant Isolation Badge + Discreet Owner Control Link */}
          <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-[11px] text-slate-400">
            <span dir="ltr" className="font-mono">
              Workspace: {ACTIVE_TENANT_ID}
            </span>
            <button
              type="button"
              onClick={() => setOwnerModalOpen(true)}
              className="text-slate-400 hover:text-teal-600 font-bold transition"
            >
              {isAr ? 'إدارة الترخيص' : 'License'}
            </button>
          </div>
        </div>
      </div>

      <OwnerControlModal
        open={ownerModalOpen}
        onClose={() => setOwnerModalOpen(false)}
        securityConfig={securityConfig}
        onUpdateSecurity={onUpdateSecurity}
        users={users}
        onResetUserPassword={onResetUserPassword}
        lang={lang}
        showToast={showToast}
      />
    </div>
  );
}
