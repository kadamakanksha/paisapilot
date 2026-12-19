import { Component, type ErrorInfo, type ReactNode } from 'react';
import { AlertTriangle, RotateCw } from 'lucide-react';

export interface ErrorBoundaryProps {
  title: string;
  description: string;
  retryLabel: string;
  resetKey?: string | number;
  onReset?: () => void;
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  override state: ErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  override componentDidCatch(_error: Error, _info: ErrorInfo): void {
    // Keep error handling privacy-safe: never log statement or user content.
  }

  override componentDidUpdate(prevProps: ErrorBoundaryProps): void {
    if (this.state.hasError && prevProps.resetKey !== this.props.resetKey) {
      this.setState({ hasError: false });
    }
  }

  handleReload = (): void => {
    this.setState({ hasError: false });
    this.props.onReset?.();
  };

  override render(): ReactNode {
    if (this.state.hasError) {
      return (
        <div
          role="alert"
          className="flex min-h-[240px] flex-col items-center justify-center rounded-xl border border-slate-200 bg-white px-6 py-10 text-center"
        >
          <AlertTriangle className="h-8 w-8 text-amber-600" aria-hidden="true" />
          <h2 className="mt-3 text-base font-semibold leading-relaxed text-slate-900">
            {this.props.title}
          </h2>
          <p className="mt-1.5 max-w-md text-sm leading-relaxed text-slate-600">
            {this.props.description}
          </p>
          <button
            type="button"
            onClick={this.handleReload}
            className="mt-5 inline-flex min-h-[44px] items-center justify-center gap-2 rounded-lg bg-teal-700 px-5 text-sm font-medium leading-relaxed text-white transition-colors hover:bg-teal-800"
          >
            <RotateCw className="h-4 w-4" aria-hidden="true" />
            <span>{this.props.retryLabel}</span>
          </button>
        </div>
      );
    }

    return this.props.children;
  }
}
