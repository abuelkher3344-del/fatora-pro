import React from 'react';
import { ShieldAlert, ArrowRight } from 'lucide-react';
import { AppProvider, useApp } from './context/AppContext';
import Layout from './components/Layout';
import LoginScreen from './components/LoginScreen';
import Dashboard from './components/Dashboard';
import POSTerminal from './components/POSTerminal';
import InvoicesHub from './components/InvoicesHub';
import ReturnsHub from './components/ReturnsHub';
import ReturnInvoiceModal from './components/ReturnInvoiceModal';
import InventoryBranches from './components/InventoryBranches';
import PartiesExpenses from './components/PartiesExpenses';
import PrinterStudio from './components/PrinterStudio';
import ReportsTaxHub from './components/ReportsTaxHub';
import TeamAuditHub from './components/TeamAuditHub';
import AiCfoHub from './components/AiCfoHub';
import SettingsSyncHub from './components/SettingsSyncHub';
import { isLicenseBlocked } from './utils/securityLicense';

function AppShell() {
  const {
    ready,
    lang,
    activeTab,
    canAccess,
    activeUser,
    navigateTo,
    isAuthenticated,
    users,
    company,
    securityConfig,
    loginWithPassword,
    updateSecurityConfig,
    changeUserPassword,
    showToast,
  } = useApp();
  const isAr = lang === 'ar';

  if (!ready) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex flex-col items-center justify-center p-6 text-center">
        <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-teal-600 to-slate-700 text-white font-black text-2xl flex items-center justify-center shadow-lg animate-pulse mb-4">
          FP
        </div>
        <h1 className="text-lg font-black text-slate-900 dark:text-white">
          {isAr ? company?.nameAr?.trim() || 'فاتورة برو — Fatora Pro' : company?.nameEn?.trim() || 'Fatora Pro'}
        </h1>
        <p className="text-xs text-slate-500 mt-1">
          {isAr ? 'جاري تهيئة قاعدة البيانات المحلية المستقلة (IndexedDB)...' : 'Initializing Isolated Offline-First IndexedDB Engine...'}
        </p>
      </div>
    );
  }

  const licenseCheck = isLicenseBlocked(securityConfig);
  if (!isAuthenticated || licenseCheck.blocked) {
    return (
      <LoginScreen
        users={users}
        company={company}
        securityConfig={securityConfig}
        lang={lang}
        onLogin={loginWithPassword}
        onUpdateSecurity={updateSecurityConfig}
        onResetUserPassword={changeUserPassword}
        showToast={showToast}
      />
    );
  }

  const renderPage = () => {
    if (!canAccess(activeTab)) {
      return (
        <div className="max-w-md mx-auto my-16 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-6 text-center space-y-3 shadow-sm">
          <ShieldAlert className="w-12 h-12 text-amber-500 mx-auto" />
          <h3 className="font-extrabold text-base text-slate-900 dark:text-white">
            {isAr ? 'صلاحية مقيدة (RBAC)' : 'Access Restricted (RBAC)'}
          </h3>
          <p className="text-xs text-slate-500">
            {isAr
              ? `الحساب النشط (${activeUser?.name}) لا يملك صلاحية الوصول إلى هذه الشاشة. يرجى تسجيل الدخول بحساب ذي صلاحية مناسبة.`
              : `Active user (${activeUser?.name}) does not have permission for this module.`}
          </p>
          <button
            onClick={() => navigateTo('dashboard')}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-bold"
          >
            <ArrowRight className="w-4 h-4" />
            {isAr ? 'العودة للوحة التحكم' : 'Back to Dashboard'}
          </button>
        </div>
      );
    }

    switch (activeTab) {
      case 'pos':
        return <POSTerminal />;
      case 'invoices':
        return <InvoicesHub />;
      case 'returns':
        return <ReturnsHub />;
      case 'inventory':
        return <InventoryBranches />;
      case 'parties':
        return <PartiesExpenses />;
      case 'printer':
        return <PrinterStudio />;
      case 'reports':
        return <ReportsTaxHub />;
      case 'team':
        return <TeamAuditHub />;
      case 'ai':
        return <AiCfoHub />;
      case 'settings':
        return <SettingsSyncHub />;
      case 'dashboard':
      default:
        return <Dashboard />;
    }
  };

  return (
    <>
      <Layout>{renderPage()}</Layout>
      <ReturnInvoiceModal />
    </>
  );
}

export default function App() {
  return (
    <AppProvider>
      <AppShell />
    </AppProvider>
  );
}
