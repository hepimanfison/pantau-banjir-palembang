import React from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

export default class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, errorMessage: '' };
  }

  static getDerivedStateFromError(error) {
    return {
      hasError: true,
      errorMessage: error?.message || 'Terjadi kesalahan saat menampilkan komponen.'
    };
  }

  componentDidCatch(error, info) {
    if (typeof console !== 'undefined' && console.error) {
      console.error('[JingokBanyu ErrorBoundary]', error, info?.componentStack || '');
    }
  }

  handleRetry = () => {
    this.setState({ hasError: false, errorMessage: '' });
    if (typeof this.props.onReset === 'function') {
      this.props.onReset();
    }
  };

  render() {
    if (this.state.hasError) {
      const { label = 'Bagian ini', inline = false } = this.props;
      if (inline) {
        return (
          <div
            role="alert"
            className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-sm flex items-center justify-center p-4"
          >
            <div className="bg-white border border-red-200 rounded-2xl shadow-xl max-w-md w-full p-5 space-y-3">
              <div className="flex items-start gap-2.5 text-red-700">
                <AlertTriangle className="w-5 h-5 shrink-0 mt-0.5" />
                <div>
                  <h2 className="text-sm font-bold text-slate-900">
                    {label} gagal ditampilkan
                  </h2>
                  <p className="text-xs text-slate-600 mt-1">
                    {this.state.errorMessage}
                  </p>
                </div>
              </div>
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={this.handleRetry}
                  className="min-h-[44px] px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold inline-flex items-center gap-1.5 transition"
                >
                  <RotateCcw className="w-4 h-4" />
                  Coba lagi
                </button>
              </div>
            </div>
          </div>
        );
      }

      return (
        <div
          role="alert"
          className="min-h-screen bg-slate-100 flex items-center justify-center p-4"
        >
          <div className="bg-white border border-red-200 rounded-2xl shadow-lg max-w-md w-full p-6 space-y-4 text-center">
            <div className="w-12 h-12 rounded-2xl bg-red-50 border border-red-200 text-red-600 mx-auto flex items-center justify-center">
              <AlertTriangle className="w-6 h-6" />
            </div>
            <div className="space-y-1">
              <h1 className="text-base font-extrabold text-slate-900">
                Maaf, {label.toLowerCase()} mengalami gangguan
              </h1>
              <p className="text-xs text-slate-600 leading-relaxed">
                Komponen tidak dapat dimuat ({this.state.errorMessage}). Data peta dan laporan Anda tetap aman.
              </p>
            </div>
            <button
              type="button"
              onClick={this.handleRetry}
              className="min-h-[44px] w-full px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold inline-flex items-center justify-center gap-2 transition"
            >
              <RotateCcw className="w-4 h-4" />
              Coba lagi
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
