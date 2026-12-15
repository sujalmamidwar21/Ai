import React from 'react';

interface State {
  hasError: boolean;
  errorMessage: string;
}

export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, State> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, errorMessage: '' };
  }

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, errorMessage: error?.message || 'An unexpected error occurred.' };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo): void {
    console.error('AI STORY ErrorBoundary caught:', error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#09080D] text-[#F7F4FA] flex items-center justify-center p-6">
          <div className="max-w-lg w-full bg-[#13111C] border border-white/10 rounded-2xl p-8 space-y-5">
            <h1 className="font-display text-2xl font-semibold text-white">Something interrupted the story</h1>
            <p className="text-sm text-[#A99FB8] leading-relaxed">
              {this.state.errorMessage.slice(0, 320)}
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-fuchsia-600 to-rose-500 text-white text-sm font-medium hover:opacity-95 transition-opacity"
            >
              Reload AI STORY
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
