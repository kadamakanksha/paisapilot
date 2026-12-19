import type { ReactNode } from 'react';
import { AlertCircle, RefreshCw, Sparkles } from 'lucide-react';

export function SkeletonCard({ lines = 3, className = '' }: { lines?: number; className?: string }) {
  return (
    <div
      className={`rounded-[20px] border border-[#DCE7E7] bg-[#FFFFFF] p-5 sm:p-6 ${className}`}
      aria-busy="true"
      aria-live="polite"
    >
      <div className="pp-skeleton h-4 w-32 rounded-full" />
      <div className="mt-4 pp-skeleton h-9 w-48 rounded-xl" />
      <div className="mt-5 space-y-2.5">
        {Array.from({ length: lines }).map((_, idx) => (
          <div
            key={idx}
            className={`pp-skeleton h-3 rounded-full ${
              idx === lines - 1 ? 'w-2/3' : 'w-full'
            }`}
          />
        ))}
      </div>
    </div>
  );
}

export interface EmptyStateProps {
  icon: ReactNode;
  title: string;
  description: string;
  action?: ReactNode;
  className?: string;
}

export function EmptyState({
  icon,
  title,
  description,
  action,
  className = '',
}: EmptyStateProps) {
  return (
    <div
      className={`flex flex-col items-center justify-center rounded-[20px] border border-dashed border-[#B8CECF] bg-[#EEF6F6]/60 px-6 py-10 text-center ${className}`}
    >
      <div
        className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#FFFFFF] text-[#1B6970] shadow-xs"
        aria-hidden="true"
      >
        {icon}
      </div>
      <h3 className="mt-4 text-base font-semibold text-[#1E2A2B]">{title}</h3>
      <p className="mt-1.5 max-w-md text-sm leading-relaxed text-[#526061]">
        {description}
      </p>
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

export interface ErrorBannerProps {
  title?: string;
  message: string;
  retryLabel?: string;
  onRetry?: () => void;
  demoLabel?: string;
  onTryDemo?: () => void;
  dismissLabel?: string;
  onDismiss?: () => void;
  className?: string;
}

export function ErrorBanner({
  title,
  message,
  retryLabel = 'Retry',
  onRetry,
  demoLabel = 'Try demo data',
  onTryDemo,
  dismissLabel = 'Dismiss',
  onDismiss,
  className = '',
}: ErrorBannerProps) {
  return (
    <div
      role="alert"
      className={`rounded-[20px] border border-[#F2C7B3] bg-[#FFEDE5] p-4 sm:p-5 ${className}`}
    >
      <div className="flex items-start gap-3">
        <div
          className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#FFFFFF]/80 text-[#9B4500]"
          aria-hidden="true"
        >
          <AlertCircle className="h-5 w-5" />
        </div>
        <div className="min-w-0 flex-1">
          {title && (
            <h3 className="text-sm font-bold text-[#9B4500]">{title}</h3>
          )}
          <p className={`text-sm leading-relaxed text-[#1E2A2B] ${title ? 'mt-0.5' : ''}`}>
            {message}
          </p>
          {(onRetry || onTryDemo || onDismiss) && (
            <div className="mt-3 flex flex-wrap items-center gap-2">
              {onRetry && (
                <button
                  type="button"
                  onClick={onRetry}
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full bg-[#1B6970] px-4 py-1.5 text-sm font-semibold text-white transition-colors hover:bg-[#15555B]"
                >
                  <RefreshCw className="h-4 w-4" aria-hidden="true" />
                  <span>{retryLabel}</span>
                </button>
              )}
              {onTryDemo && (
                <button
                  type="button"
                  onClick={onTryDemo}
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full border border-[#B8CECF] bg-[#FFFFFF] px-4 py-1.5 text-sm font-semibold text-[#1B6970] transition-colors hover:bg-[#EEF6F6]"
                >
                  <Sparkles className="h-4 w-4" aria-hidden="true" />
                  <span>{demoLabel}</span>
                </button>
              )}
              {onDismiss && (
                <button
                  type="button"
                  onClick={onDismiss}
                  className="inline-flex min-h-[44px] items-center px-3 py-1.5 text-sm font-medium text-[#9B4500] underline-offset-2 hover:underline"
                >
                  {dismissLabel}
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
