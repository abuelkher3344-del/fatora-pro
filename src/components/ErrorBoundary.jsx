import React from 'react';
import { AlertTriangle, Download, RefreshCw } from 'lucide-react';
import { downloadBackupNow } from '../services/backupService';

export default class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, errorMessage: '', exporting: false, exportedMsg: '' };
  }

  static getDerivedStateFromError(error) {
    return {
      hasError: true,
      errorMessage: error?.message || 'حدث خطأ غير متوقع في الواجهة',
    };
  }

  componentDidCatch(error, info) {
    try {
      console.error('[FatoraPro ErrorBoundary]', error, info);
    } catch {}
  }

  handleEmergencyBackup = async () => {
    this.setState({ exporting: true, exportedMsg: '' });
    try {
      const res = await downloadBackupNow({ encrypted: false });
      this.setState({
        exporting: false,
        exportedMsg: `تم تصدير نسخة الإنقاذ بنجاح: ${res.filename}`,
      });
    } catch {
      this.setState({
        exporting: false,
        exportedMsg: 'تعذر التصدير التلقائي — بياناتك لا تزال محفوظة محلياً في المتصفح.',
      });
    }
  };

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    return (
      <div dir="rtl" className="min-h-screen bg-slate-100 flex items-center justify-center p-6">
        <div className="max-w-lg w-full bg-white rounded-3xl border border-slate-200 shadow-2xl p-6 sm:p-8 space-y-5 text-center">
          <div className="w-16 h-16 rounded-2xl bg-rose-100 text-rose-600 flex items-center justify-center mx-auto">
            <AlertTriangle className="w-9 h-9" />
          </div>
          <div className="space-y-1.5">
            <h1 className="text-xl font-black text-slate-900">حدث خطأ غير متوقع — بياناتك محفوظة بأمان</h1>
            <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
              لا تقلق، جميع الفواتير والمنتجات والعملاء محفوظة محلياً في قاعدة البيانات. يمكنك تحميل نسخة احتياطية فورية الآن أو إعادة تشغيل الشاشة.
            </p>
          </div>

          <div dir="ltr" className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs font-mono text-rose-700 break-words">
            {this.state.errorMessage}
          </div>

          {this.state.exportedMsg && (
            <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs font-bold text-emerald-800">
              {this.state.exportedMsg}
            </div>
          )}

          <div className="flex flex-col sm:flex-row gap-2.5 justify-center pt-1">
            <button
              type="button"
              disabled={this.state.exporting}
              onClick={this.handleEmergencyBackup}
              className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-2xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white font-black text-xs sm:text-sm shadow-sm"
            >
              <Download className="w-4 h-4" />
              <span>{this.state.exporting ? 'جاري التصدير...' : 'نسخ احتياطي فوري (إنقاذ البيانات)'}</span>
            </button>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-2xl bg-slate-800 hover:bg-slate-900 text-white font-black text-xs sm:text-sm shadow-sm"
            >
              <RefreshCw className="w-4 h-4" />
              <span>إعادة تشغيل التطبيق</span>
            </button>
          </div>
        </div>
      </div>
    );
  }
}
