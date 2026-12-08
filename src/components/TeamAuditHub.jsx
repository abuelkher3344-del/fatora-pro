import React, { useState } from 'react';
import {
  ShieldCheck,
  UserPlus,
  History,
  CheckCircle2,
  XCircle,
  Search,
  FileSpreadsheet,
  Lock,
  Building2,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { ROLES } from '../i18n/translations';
import { exportToExcelCSV } from '../utils/exportUtils';

const ALL_MODULES = [
  { id: 'dashboard', ar: 'لوحة التحكم', en: 'Dashboard' },
  { id: 'pos', ar: 'الكاشير POS', en: 'POS' },
  { id: 'invoices', ar: 'الفواتير', en: 'Invoices' },
  { id: 'inventory', ar: 'المخزون والفروع', en: 'Inventory' },
  { id: 'parties', ar: 'العملاء والمصروفات', en: 'CRM & Exp' },
  { id: 'printer', ar: 'الطباعة', en: 'Printer' },
  { id: 'reports', ar: 'التقارير والضريبة', en: 'Tax Reports' },
  { id: 'team', ar: 'الموظفون والسجل', en: 'RBAC & Audit' },
  { id: 'ai', ar: 'الذكاء الاصطناعي', en: 'AI CFO' },
  { id: 'settings', ar: 'الإعدادات', en: 'Settings' },
];

export default function TeamAuditHub() {
  const { lang, users, branches, auditLogs, activeUserId, saveUser, changeUserPassword, lockScreen, showToast } = useApp();
  const isAr = lang === 'ar';

  const [name, setName] = useState('');
  const [role, setRole] = useState('cashier');
  const [branchId, setBranchId] = useState(branches[0]?.id || 'br-main');
  const [pin, setPin] = useState('');
  const [logSearch, setLogSearch] = useState('');
  const [passEditUserId, setPassEditUserId] = useState(null);
  const [passEditValue, setPassEditValue] = useState('');

  const handleAddStaff = async (e) => {
    e.preventDefault();
    if (!name.trim()) return;
    if (pin.trim().length < 3) {
      showToast(isAr ? 'أدخل كلمة مرور للموظف (3 أحرف أو أرقام على الأقل)' : 'Enter staff password (3+ chars)', 'error');
      return;
    }
    await saveUser({
      name: name.trim(),
      role,
      branchId: branchId || branches[0]?.id || 'br-main',
      newPassword: pin.trim(),
      active: true,
    });
    setName('');
    setPin('');
  };

  const handleSaveEditedPassword = async (userId) => {
    if (passEditValue.trim().length < 3) {
      showToast(isAr ? 'كلمة المرور يجب أن تكون 3 أحرف على الأقل' : 'Password must be 3+ chars', 'error');
      return;
    }
    await changeUserPassword(userId, passEditValue.trim());
    setPassEditUserId(null);
    setPassEditValue('');
  };

  const filteredLogs = auditLogs.filter((log) => {
    const q = logSearch.trim().toLowerCase();
    if (!q) return true;
    return (
      (log.userName || '').toLowerCase().includes(q) ||
      (log.action || '').toLowerCase().includes(q) ||
      (log.entity || '').toLowerCase().includes(q) ||
      (log.details || '').toLowerCase().includes(q)
    );
  });

  const handleExportLogs = () => {
    exportToExcelCSV(
      `FatoraPro-AuditLog-${new Date().toISOString().slice(0, 10)}.csv`,
      isAr ? ['التاريخ والوقت', 'الموظف', 'الصلاحية', 'الإجراء', 'المرجع', 'التفاصيل'] : ['Timestamp', 'User', 'Role', 'Action', 'Entity', 'Details'],
      filteredLogs.map((l) => [
        new Date(l.timestamp).toLocaleString('en-GB'),
        l.userName,
        l.role,
        l.action,
        l.entity,
        l.details,
      ])
    );
    showToast(isAr ? 'تم تصدير سجل النشاطات الرقابي (Audit Log)' : 'Audit log exported');
  };

  const roleBadgeClass = (r) => {
    if (r === 'admin') return 'bg-indigo-100 text-indigo-700 dark:bg-indigo-950/70 dark:text-indigo-300';
    if (r === 'accountant') return 'bg-teal-100 text-teal-700 dark:bg-teal-950/70 dark:text-teal-300';
    return 'bg-amber-100 text-amber-800 dark:bg-amber-950/70 dark:text-amber-300';
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
          <ShieldCheck className="w-6 h-6 text-teal-600" />
          {isAr ? 'إدارة الموظفين، الصلاحيات (RBAC)، وسجل الرقابة (Audit Log)' : 'Staff Roles (RBAC) & Immutable Audit Log'}
        </h2>
        <p className="text-xs text-slate-500 mt-0.5">
          {isAr
            ? 'تحكم دقيق في صلاحيات المدير، المحاسب، والكاشير مع توثيق تلقائي لكل عملية إصدار فاتورة أو تعديل مخزون.'
            : 'Granular role-based access for Admins, Accountants, and Cashiers with full audit trail of every ERP action.'}
        </p>
      </div>

      {/* Staff Cards & Add Staff Form */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Current Staff List */}
        <div className="lg:col-span-7 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 shadow-sm">
          <div className="flex items-center justify-between mb-4">
            <h3 className="font-extrabold text-sm text-slate-900 dark:text-white">
              {isAr ? 'فريق العمل والصلاحيات النشطة' : 'Team Accounts & Live Role Switcher'}
            </h3>
            <span className="text-[11px] font-bold text-slate-400">
              {users.length} {isAr ? 'موظف' : 'users'}
            </span>
          </div>

          <div className="space-y-3">
            {users.map((u) => {
              const br = branches.find((b) => b.id === u.branchId);
              const isCurrent = u.id === activeUserId;
              const roleMeta = ROLES[u.role] || ROLES.cashier;
              return (
                <div
                  key={u.id}
                  className={`p-3.5 rounded-xl border flex flex-wrap items-center justify-between gap-3 transition ${
                    isCurrent
                      ? 'border-teal-500 bg-teal-50/50 dark:bg-teal-950/30'
                      : 'border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-800/40'
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-teal-600 to-indigo-600 text-white font-black flex items-center justify-center shrink-0">
                      {(u.name || 'U').slice(0, 1)}
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-extrabold text-sm text-slate-900 dark:text-white truncate">{u.name}</span>
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${roleBadgeClass(u.role)}`}>
                          {isAr ? roleMeta.shortAr : roleMeta.shortEn}
                        </span>
                        {isCurrent && (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300">
                            {isAr ? 'نشط الآن' : 'Active Session'}
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] text-slate-500 flex items-center gap-2 mt-0.5">
                        <span className="flex items-center gap-1">
                          <Building2 className="w-3 h-3" />
                          {br ? (isAr ? br.nameAr : br.nameEn) : isAr ? 'الفرع الرئيسي' : 'Main Branch'}
                        </span>
                        <span>•</span>
                        <span>{isAr ? `${roleMeta.permissions.length} شاشات متاحة` : `${roleMeta.permissions.length} modules`}</span>
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {passEditUserId === u.id ? (
                      <div className="flex items-center gap-1.5">
                        <input
                          type="password"
                          dir="ltr"
                          value={passEditValue}
                          onChange={(e) => setPassEditValue(e.target.value)}
                          placeholder={isAr ? 'كلمة مرور جديدة' : 'New password'}
                          className="w-28 px-2.5 py-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono text-xs"
                        />
                        <button
                          type="button"
                          onClick={() => handleSaveEditedPassword(u.id)}
                          className="px-2.5 py-1 rounded-lg bg-teal-600 text-white text-xs font-bold"
                        >
                          {isAr ? 'حفظ' : 'Save'}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setPassEditUserId(null);
                            setPassEditValue('');
                          }}
                          className="px-2 py-1 rounded-lg bg-slate-200 dark:bg-slate-700 text-xs font-bold"
                        >
                          ✕
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          setPassEditUserId(u.id);
                          setPassEditValue('');
                        }}
                        className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-900 dark:bg-slate-700 text-white text-xs font-bold transition"
                      >
                        {isAr ? 'تغيير الباسورد' : 'Set Password'}
                      </button>
                    )}
                    {!isCurrent && (
                      <button
                        type="button"
                        onClick={lockScreen}
                        className="px-2.5 py-1.5 rounded-xl bg-teal-50 dark:bg-teal-950 text-teal-700 dark:text-teal-300 text-xs font-bold border border-teal-200 dark:border-teal-800"
                      >
                        {isAr ? 'تبديل بالدخول' : 'Switch Login'}
                      </button>
                    )}
                    {u.id !== 'u-admin' && (
                      <button
                        type="button"
                        onClick={() => saveUser({ ...u, active: !u.active })}
                        className={`px-2.5 py-1.5 rounded-xl text-xs font-bold border transition ${
                          u.active !== false
                            ? 'border-emerald-200 text-emerald-700 bg-emerald-50 dark:bg-emerald-950/30 dark:border-emerald-800'
                            : 'border-rose-200 text-rose-600 bg-rose-50 dark:bg-rose-950/30 dark:border-rose-800'
                        }`}
                      >
                        {u.active !== false ? (isAr ? 'مفعّل' : 'Active') : isAr ? 'موقوف' : 'Disabled'}
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Add Staff Form */}
        <div className="lg:col-span-5 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 shadow-sm">
          <h3 className="font-extrabold text-sm text-slate-900 dark:text-white flex items-center gap-2 mb-4">
            <UserPlus className="w-4 h-4 text-teal-600" />
            {isAr ? 'إضافة موظف جديد وتحديد دوره' : 'Add New Staff Account'}
          </h3>
          <form onSubmit={handleAddStaff} className="space-y-3.5 text-xs">
            <div>
              <label className="block font-bold text-slate-600 dark:text-slate-300 mb-1">
                {isAr ? 'اسم الموظف الكامل' : 'Full Name'}
              </label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder={isAr ? 'مثال: خالد الدوسري' : 'e.g. Khalid Al-Dosari'}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
              />
            </div>

            <div>
              <label className="block font-bold text-slate-600 dark:text-slate-300 mb-1">
                {isAr ? 'الصلاحية (الدور الوظيفي)' : 'Assigned Role (RBAC)'}
              </label>
              <select
                value={role}
                onChange={(e) => setRole(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-bold"
              >
                {Object.entries(ROLES).map(([key, r]) => (
                  <option key={key} value={key}>
                    {isAr ? r.ar : r.en}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block font-bold text-slate-600 dark:text-slate-300 mb-1">
                  {isAr ? 'الفرع المخصص' : 'Assigned Branch'}
                </label>
                <select
                  value={branchId}
                  onChange={(e) => setBranchId(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                >
                  {branches.map((b) => (
                    <option key={b.id} value={b.id}>
                      {isAr ? b.nameAr : b.nameEn}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-bold text-slate-600 dark:text-slate-300 mb-1">
                  {isAr ? 'كلمة المرور الخاصة بالموظف *' : 'Staff Password *'}
                </label>
                <input
                  type="password"
                  required
                  value={pin}
                  onChange={(e) => setPin(e.target.value)}
                  placeholder="••••••"
                  dir="ltr"
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono"
                />
              </div>
            </div>

            <button
              type="submit"
              className="w-full py-2.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-extrabold transition shadow-sm"
            >
              {isAr ? 'حفظ الموظف وتفعيل الصلاحيات' : 'Create Staff Account'}
            </button>
          </form>
        </div>
      </div>

      {/* RBAC Matrix */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 shadow-sm">
        <h3 className="font-extrabold text-sm text-slate-900 dark:text-white flex items-center gap-2 mb-3">
          <Lock className="w-4 h-4 text-indigo-600" />
          {isAr ? 'مصفوفة الصلاحيات المدمجة (RBAC Permissions Matrix)' : 'Role Permissions Matrix'}
        </h3>
        <div className="overflow-x-auto">
          <table className="w-full text-[11px]">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-700 text-slate-500">
                <th className="py-2 text-start font-bold">{isAr ? 'الدور الوظيفي' : 'Role'}</th>
                {ALL_MODULES.map((m) => (
                  <th key={m.id} className="py-2 text-center font-bold px-1.5 whitespace-nowrap">
                    {isAr ? m.ar : m.en}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {Object.entries(ROLES).map(([key, r]) => (
                <tr key={key}>
                  <td className="py-2.5 font-extrabold text-slate-800 dark:text-slate-200 whitespace-nowrap">
                    {isAr ? r.shortAr : r.shortEn}
                  </td>
                  {ALL_MODULES.map((m) => {
                    const allowed = r.permissions.includes(m.id);
                    return (
                      <td key={m.id} className="py-2.5 text-center">
                        {allowed ? (
                          <CheckCircle2 className="w-4 h-4 text-emerald-500 inline" />
                        ) : (
                          <XCircle className="w-4 h-4 text-slate-300 dark:text-slate-700 inline" />
                        )}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Immutable Audit Log */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <h3 className="font-extrabold text-sm text-slate-900 dark:text-white flex items-center gap-2">
            <History className="w-4 h-4 text-teal-600" />
            {isAr ? 'سجل النشاطات الرقابي غير القابل للتعديل (Audit Log)' : 'Immutable Audit Trail'}
          </h3>
          <div className="flex items-center gap-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute top-1/2 -translate-y-1/2 start-3" />
              <input
                type="text"
                value={logSearch}
                onChange={(e) => setLogSearch(e.target.value)}
                placeholder={isAr ? 'بحث في السجل...' : 'Filter audit logs...'}
                className="ps-8 pe-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
              />
            </div>
            <button
              onClick={handleExportLogs}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 text-xs font-bold"
            >
              <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600" />
              CSV
            </button>
          </div>
        </div>

        <div className="overflow-x-auto max-h-96 overflow-y-auto">
          <table className="w-full text-xs">
            <thead className="sticky top-0 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-700 text-slate-500">
              <tr>
                <th className="py-2 text-start font-bold">{isAr ? 'التوقيت' : 'Timestamp'}</th>
                <th className="py-2 text-start font-bold">{isAr ? 'الموظف' : 'User'}</th>
                <th className="py-2 text-start font-bold">{isAr ? 'الإجراء' : 'Action'}</th>
                <th className="py-2 text-start font-bold">{isAr ? 'المرجع' : 'Entity'}</th>
                <th className="py-2 text-start font-bold">{isAr ? 'التفاصيل' : 'Details'}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {filteredLogs.map((log) => (
                <tr key={log.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                  <td className="py-2.5 text-slate-500 font-mono whitespace-nowrap">
                    {new Date(log.timestamp).toLocaleString(isAr ? 'ar-SA' : 'en-GB', {
                      month: 'short',
                      day: 'numeric',
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </td>
                  <td className="py-2.5 whitespace-nowrap">
                    <span className="font-bold text-slate-800 dark:text-slate-200 me-1.5">{log.userName}</span>
                    <span className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${roleBadgeClass(log.role)}`}>
                      {log.role}
                    </span>
                  </td>
                  <td className="py-2.5 font-mono font-bold text-teal-700 dark:text-teal-400">{log.action}</td>
                  <td className="py-2.5 font-mono text-slate-600 dark:text-slate-300">{log.entity}</td>
                  <td className="py-2.5 text-slate-600 dark:text-slate-300">{log.details}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
