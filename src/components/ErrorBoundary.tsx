import React from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    let message = error?.message || 'An unexpected error occurred.';
    try {
      const parsed = JSON.parse(message);
      if (parsed?.error) {
        message = `Cloud sync permission or connectivity issue (${parsed.operationType || 'read'}): ${parsed.error}`;
      }
    } catch {
      // Plain error message
    }
    return { hasError: true, message };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo) {
    console.error('Application ErrorBoundary caught:', error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="fixed inset-0 z-[200] flex items-center justify-center bg-[#060911] p-6 text-white">
          <div className="max-w-md w-full rounded-2xl border border-rose-500/35 bg-[#0c1222] p-6 shadow-2xl">
            <div className="flex items-center gap-3 mb-3">
              <div className="h-10 w-10 rounded-xl bg-rose-500/15 border border-rose-500/40 flex items-center justify-center">
                <AlertTriangle className="h-5 w-5 text-rose-400" />
              </div>
              <div>
                <h2 className="text-base font-bold tracking-wide">Simulator Recovery</h2>
                <p className="text-xs text-slate-400">A runtime exception was caught safely.</p>
              </div>
            </div>
            <p className="text-xs text-slate-300 leading-relaxed bg-black/35 border border-white/10 rounded-xl p-3 mb-4 break-words">
              {this.state.message}
            </p>
            <button
              onClick={() => window.location.reload()}
              className="w-full py-2.5 px-4 rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 font-bold text-xs tracking-wider uppercase flex items-center justify-center gap-2 transition"
            >
              <RotateCcw className="h-4 w-4" />
              Reload Simulator
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
