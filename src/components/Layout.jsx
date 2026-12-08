import React, { useState } from 'react';
import {
  LayoutDashboard,
  ShoppingCart,
  FileText,
  RotateCcw,
  Boxes,
  Users,
  Printer,
  BarChart3,
  ShieldCheck,
  Sparkles,
  Settings,
  Sun,
  Moon,
  Globe,
  WifiOff,
  Cloud,
  RefreshCw,
  Download,
  Menu,
  X,
  Building2,
  UserCheck,
  CheckCircle2,
  AlertCircle,
  Lock,
  HardDriveDownload,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { ROLES } from '../i18n/translations';
import { APP_VERSION } from '../utils/securityLicense';

const NAV_ITEMS = [
  { id: 'dashboard', icon: LayoutDashboard },
  { id: 'pos', icon: ShoppingCart },
  { id: 'invoices', icon: FileText },
  { id: 'returns', icon: RotateCcw },
  { id: 'inventory', icon: Boxes },
  { id: 'parties', icon: Users },
  { id: 'printer', icon: Printer },
  { id: 'reports', icon: BarChart3 },
  { id: 'team', icon: ShieldCheck },
  { id: 'ai', icon: Sparkles },
  { id: 'settings', icon: Settings },
];

const MOBILE_TABS = ['dashboard', 'pos', 'invoices', 'printer', 'ai'];

export default function Layout({ children }) {
  const {
    lang,
    toggleLang,
    t,
    theme,
    toggleTheme,
    activeTab,
    navigateTo,
    company,
    branches,
    activeBranchId,
    setActiveBranchId,
    activeUser,
    canAccess,
    effectiveDemoMode,
    isOnline,
    syncStatus,
    pendingSyncCount,
    runSyncNow,
    lockScreen,
    triggerManualBackup,
    securityConfig,
    canInstall,
    triggerInstall,
    toast,
    metrics,
  } = useApp();

  const [drawerOpen, setDrawerOpen] = useState(false);

  const visibleNav = NAV_ITEMS.filter((item) => canAccess(item.id));
  const activeRole = ROLES[activeUser?.role] || ROLES.admin;

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 xl:w-72 shrink-0 border-e border-slate-200/85 dark:border-slate-800/90 bg-white dark:bg-slate-900 sticky top-0 h-screen no-print">
        <div className="p-4 flex items-center gap-3 border-b border-slate-100 dark:border-slate-800">
          <img
            src={company?.logoDataUrl || './icons/icon-96x96.png'}
            alt={company?.nameAr || t.appName}
            className="w-11 h-11 rounded-2xl object-contain bg-white shadow-md ring-2 ring-teal-500/20 p-0.5"
          />
          <div className="min-w-0">
            <h1 className="font-black text-base text-slate-900 dark:text-white truncate">
              {lang === 'ar' ? company?.nameAr?.trim() || t.appName : company?.nameEn?.trim() || company?.nameAr?.trim() || t.appName}
            </h1>
            <p className="text-[11px] font-bold text-teal-600 dark:text-teal-400 truncate flex items-center gap-1.5">
              <span className="truncate">{company?.nameAr?.trim() ? t.appName : t.appSub}</span>
              <span dir="ltr" className="px-1.5 py-0.5 rounded bg-teal-50 dark:bg-teal-950 text-[9px] font-mono font-black text-teal-700 dark:text-teal-300 shrink-0">
                v{APP_VERSION}
              </span>
            </p>
          </div>
        </div>

        {/* Active Branch Selector */}
        <div className="px-3.5 pt-3.5">
          <label className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400 flex items-center gap-1 mb-1">
            <Building2 className="w-3 h-3" />
            {lang === 'ar' ? 'الفرع / المستودع النشط' : 'Active Branch'}
          </label>
          <select
            value={activeBranchId}
            onChange={(e) => setActiveBranchId(e.target.value)}
            className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-extrabold text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-teal-500"
          >
            {branches.map((b) => (
              <option key={b.id} value={b.id}>
                {lang === 'ar' ? b.nameAr : b.nameEn || b.nameAr}
              </option>
            ))}
          </select>
        </div>

        {/* Navigation Links */}
        <nav className="flex-1 overflow-y-auto p-3 space-y-1">
          {visibleNav.map(({ id, icon: Icon }) => {
            const active = activeTab === id;
            return (
              <button
                key={id}
                onClick={() => navigateTo(id)}
                className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-2xl text-xs xl:text-sm font-bold transition ${
                  active
                    ? 'bg-gradient-to-r from-teal-600 to-emerald-600 text-white shadow-md shadow-teal-600/25'
                    : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/80'
                }`}
              >
                <Icon
                  className={`w-4.5 h-4.5 shrink-0 ${
                    active ? 'text-white' : id === 'returns' ? 'text-rose-500 dark:text-rose-400' : 'text-teal-600 dark:text-teal-400'
                  }`}
                />
                <span className="truncate flex-1 text-start">{t.nav[id]}</span>
                {id === 'returns' && metrics?.returnsCount > 0 && (
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-black ${
                      active ? 'bg-white/25 text-white' : 'bg-rose-100 dark:bg-rose-950 text-rose-700 dark:text-rose-300'
                    }`}
                  >
                    {metrics.returnsCount}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {/* Active Staff Session & Quick Lock */}
        <div className="p-3.5 border-t border-slate-100 dark:border-slate-800 space-y-2">
          <div className="flex items-center justify-between text-[10px] font-extrabold text-slate-400">
            <span className="flex items-center gap-1">
              <UserCheck className="w-3 h-3 text-teal-500" />
              {lang === 'ar' ? 'المستخدم النشط' : 'Signed In User'}
            </span>
            <span className="text-teal-600 dark:text-teal-400">
              {lang === 'ar' ? activeRole.shortAr : activeRole.shortEn}
            </span>
          </div>
          <div className="px-3 py-2 rounded-xl bg-teal-50/70 dark:bg-teal-950/50 border border-teal-200/80 dark:border-teal-800 text-xs font-extrabold text-teal-900 dark:text-teal-200 truncate">
            {activeUser?.name}
          </div>
          <button
            type="button"
            onClick={lockScreen}
            className="w-full flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-slate-100 hover:bg-rose-50 dark:bg-slate-800 dark:hover:bg-rose-950/50 text-slate-700 hover:text-rose-700 dark:text-slate-200 text-xs font-extrabold transition"
          >
            <Lock className="w-3.5 h-3.5" />
            <span>{lang === 'ar' ? 'قفل الشاشة / تبديل مستخدم' : 'Lock / Switch User'}</span>
          </button>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {drawerOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex no-print">
          <div className="fixed inset-0 bg-slate-950/60" onClick={() => setDrawerOpen(false)} />
          <div className="relative z-10 w-72 max-w-[84vw] bg-white dark:bg-slate-900 h-full shadow-2xl flex flex-col p-4 animate-pop-in">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
              <div className="flex items-center gap-2.5 min-w-0">
                <img
                  src={company?.logoDataUrl || './icons/icon-96x96.png'}
                  alt={company?.nameAr || t.appName}
                  className="w-9 h-9 rounded-xl object-contain bg-white p-0.5 shrink-0"
                />
                <div className="min-w-0">
                  <p className="font-black text-sm truncate">
                    {lang === 'ar' ? company?.nameAr?.trim() || t.appName : company?.nameEn?.trim() || t.appName}
                  </p>
                  <p className="text-[10px] font-bold text-teal-600 truncate">{t.appSub}</p>
                </div>
              </div>
              <button onClick={() => setDrawerOpen(false)} className="p-2 rounded-xl bg-slate-100 dark:bg-slate-800">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="py-2.5">
              <select
                value={activeBranchId}
                onChange={(e) => setActiveBranchId(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-bold"
              >
                {branches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {lang === 'ar' ? b.nameAr : b.nameEn || b.nameAr}
                  </option>
                ))}
              </select>
            </div>
            <div className="flex-1 overflow-y-auto space-y-1">
              {visibleNav.map(({ id, icon: Icon }) => (
                <button
                  key={id}
                  onClick={() => {
                    navigateTo(id);
                    setDrawerOpen(false);
                  }}
                  className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-2xl text-xs font-bold ${
                    activeTab === id
                      ? 'bg-teal-600 text-white'
                      : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  <Icon className="w-4.5 h-4.5" />
                  <span>{t.nav[id]}</span>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Main Column */}
      <div className="flex-1 min-w-0 flex flex-col min-h-screen">
        {!isOnline && (
          <div className="bg-amber-500 text-slate-950 text-xs font-extrabold py-2 px-4 flex items-center justify-center gap-2 no-print">
            <WifiOff className="w-4 h-4 shrink-0" />
            <span>
              {t.status.offline}
              {pendingSyncCount > 0
                ? lang === 'ar'
                  ? ` — (${pendingSyncCount} عملية محفوظة محلياً بانتظار المزامنة)`
                  : ` — (${pendingSyncCount} queued locally)`
                : ''}
            </span>
          </div>
        )}
        {securityConfig?.latestAvailableVersion && securityConfig.latestAvailableVersion !== APP_VERSION && (
          <div className="bg-indigo-600 text-white text-xs font-extrabold py-1.5 px-4 flex items-center justify-center gap-3 no-print">
            <span>
              {lang === 'ar'
                ? `تحديث جديد متاح (v${securityConfig.latestAvailableVersion})${securityConfig.updateNotes ? `: ${securityConfig.updateNotes}` : ''}`
                : `New update available (v${securityConfig.latestAvailableVersion})`}
            </span>
            {securityConfig.updateDownloadUrl && (
              <a
                href={securityConfig.updateDownloadUrl}
                target="_blank"
                rel="noreferrer"
                className="underline font-black"
              >
                {lang === 'ar' ? 'تحميل التحديث' : 'Download'}
              </a>
            )}
          </div>
        )}

        {/* Top Header */}
        <header className="sticky top-0 z-30 bg-white/90 dark:bg-slate-900/90 backdrop-blur-md border-b border-slate-200/80 dark:border-slate-800 px-3.5 sm:px-6 py-2.5 no-print">
          <div className="max-w-7xl mx-auto flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <button
                onClick={() => setDrawerOpen(true)}
                aria-label="Open menu"
                className="lg:hidden p-2 rounded-xl bg-slate-100 dark:bg-slate-800"
              >
                <Menu className="w-5 h-5" />
              </button>

              <button
                onClick={() => runSyncNow(false)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-extrabold border transition ${
                  syncStatus === 'syncing'
                    ? 'bg-sky-50 dark:bg-sky-950/50 text-sky-700 dark:text-sky-300 border-sky-200 dark:border-sky-800'
                    : isOnline
                    ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800 hover:bg-emerald-100'
                    : 'bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 border-amber-200'
                }`}
                title={lang === 'ar' ? 'مزامنة سحابية فورية' : 'Sync Now'}
              >
                {syncStatus === 'syncing' ? (
                  <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Cloud className="w-3.5 h-3.5" />
                )}
                <span className="hidden sm:inline">
                  {syncStatus === 'syncing'
                    ? t.status.syncing
                    : isOnline
                    ? pendingSyncCount > 0
                      ? lang === 'ar'
                        ? `متصل • ${pendingSyncCount} للمزامنة`
                        : `Online • ${pendingSyncCount} pending`
                      : t.status.synced
                    : lang === 'ar'
                    ? `أوفلاين${pendingSyncCount > 0 ? ` (${pendingSyncCount})` : ''}`
                    : `Offline${pendingSyncCount > 0 ? ` (${pendingSyncCount})` : ''}`}
                </span>
              </button>

              <button
                onClick={() => navigateTo('settings')}
                className={`hidden md:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold border ${
                  effectiveDemoMode
                    ? 'bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-800'
                    : 'bg-teal-50 dark:bg-teal-950/40 text-teal-700 dark:text-teal-300 border-teal-200 dark:border-teal-800'
                }`}
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>{effectiveDemoMode ? t.status.demoAi : t.status.liveAi}</span>
              </button>
            </div>

            <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
              <button
                type="button"
                onClick={() => triggerManualBackup({ encrypted: false })}
                title={lang === 'ar' ? 'نسخ احتياطي فوري للبيانات' : 'Backup Now'}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 hover:bg-emerald-100 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 text-xs font-extrabold transition"
              >
                <HardDriveDownload className="w-3.5 h-3.5" />
                <span className="hidden md:inline">{lang === 'ar' ? 'نسخ احتياطي' : 'Backup'}</span>
              </button>

              <button
                type="button"
                onClick={lockScreen}
                title={lang === 'ar' ? 'قفل الشاشة السريع' : 'Quick Lock'}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-rose-100 dark:hover:bg-rose-950/60 text-slate-700 dark:text-slate-200 hover:text-rose-700 text-xs font-extrabold transition"
              >
                <Lock className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">{lang === 'ar' ? 'قفل' : 'Lock'}</span>
              </button>

              {canInstall && (
                <button
                  onClick={triggerInstall}
                  className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-extrabold"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>{t.status.install}</span>
                </button>
              )}

              <button
                onClick={toggleLang}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-teal-100 dark:hover:bg-teal-950 text-xs font-extrabold transition"
              >
                <Globe className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
                <span>{lang === 'ar' ? 'EN' : 'ع'}</span>
              </button>

              <button
                onClick={toggleTheme}
                aria-label="Toggle theme"
                className="p-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-teal-100 dark:hover:bg-teal-950 transition"
              >
                {theme === 'dark' ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4 text-teal-700" />}
              </button>
            </div>
          </div>
        </header>

        {/* Main View */}
        <main className="flex-1 w-full max-w-7xl mx-auto px-3.5 sm:px-6 py-5 pb-24 lg:pb-10">
          {children}
        </main>

        {/* Mobile Bottom Navigation */}
        <nav className="lg:hidden fixed bottom-0 inset-x-0 z-30 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-t border-slate-200 dark:border-slate-800 px-2 pt-2 pb-safe no-print">
          <div className="flex items-center justify-around max-w-md mx-auto">
            {MOBILE_TABS.filter((id) => canAccess(id)).map((id) => {
              const Icon = NAV_ITEMS.find((n) => n.id === id).icon;
              const active = activeTab === id;
              return (
                <button
                  key={id}
                  onClick={() => navigateTo(id)}
                  className={`flex flex-col items-center gap-0.5 px-2.5 py-1 rounded-xl transition ${
                    active ? 'text-teal-600 dark:text-teal-400 font-extrabold' : 'text-slate-500 dark:text-slate-400 font-semibold'
                  }`}
                >
                  <div className={`p-1.5 rounded-xl ${active ? 'bg-teal-100 dark:bg-teal-950/80' : ''}`}>
                    <Icon className="w-5 h-5" />
                  </div>
                  <span className="text-[11px] whitespace-nowrap">{t.mobileNav[id]}</span>
                </button>
              );
            })}
          </div>
        </nav>
      </div>

      {/* Floating Toast */}
      {toast && (
        <div className="fixed bottom-20 lg:bottom-6 end-4 z-50 animate-pop-in no-print">
          <div
            className={`flex items-center gap-2.5 px-4 py-3 rounded-2xl shadow-xl text-white text-xs font-extrabold ${
              toast.type === 'error'
                ? 'bg-rose-600'
                : toast.type === 'info'
                ? 'bg-slate-800'
                : 'bg-gradient-to-r from-teal-600 to-emerald-600'
            }`}
          >
            {toast.type === 'error' ? <AlertCircle className="w-4 h-4 shrink-0" /> : <CheckCircle2 className="w-4 h-4 shrink-0" />}
            <span>{toast.message}</span>
          </div>
        </div>
      )}
    </div>
  );
}
