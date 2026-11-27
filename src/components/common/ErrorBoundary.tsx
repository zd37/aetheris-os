import React from 'react';
import { CyberLogo } from './CyberLogo';

interface ErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, errorMessage: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    let display = error.message || 'An unexpected system error occurred.';
    try {
      const parsed = JSON.parse(display);
      if (parsed && parsed.error) {
        display = `Cloud Sync Alert (${parsed.operationType || 'operation'}): ${parsed.error}`;
      }
    } catch {
      // Plain error message
    }
    return { hasError: true, errorMessage: display };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo): void {
    console.error('[Aetheris ErrorBoundary]', error, info.componentStack);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#070b12] text-[#edf5ff] flex items-center justify-center p-5">
          <div className="w-full max-w-md bg-[#0c1320] border border-[#ff5c78]/40 rounded-3xl p-6 space-y-4 shadow-2xl">
            <div className="flex items-center space-x-3">
              <div className="w-11 h-11 rounded-2xl bg-[#ff5c78]/15 border border-[#ff5c78]/40 flex items-center justify-center text-[#ff5c78]">
                <CyberLogo size="sm" />
              </div>
              <div>
                <h2 className="text-base font-bold text-[#edf5ff]">System Recovery Mode</h2>
                <p className="font-mono text-[11px] text-[#91a2b8]">Aetheris OS Guard</p>
              </div>
            </div>

            <div className="bg-[#090f19] border border-[#202c3d]/60 rounded-2xl p-3.5 text-xs text-[#ffb4c1] font-mono break-words leading-relaxed">
              {this.state.errorMessage}
            </div>

            <button
              type="button"
              onClick={() => window.location.reload()}
              className="w-full py-3 rounded-xl bg-[#35d9ff] text-[#003641] font-mono text-xs font-bold hover:bg-[#b5edff] transition-all active:scale-95"
            >
              Reload Aetheris OS
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
