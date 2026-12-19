import type { ReactNode } from 'react';
import { formatINR } from '@shared/format';

export interface CategoryBarProps {
  icon: ReactNode;
  label: string;
  subtitle?: string;
  amount: number;
  /** Percentage from 0 to 100. */
  sharePct: number;
  tone?: 'brand' | 'muted' | 'warning' | 'positive';
  /** Optional relative fill override (0–100) for ranking against max category. */
  barWidthPct?: number;
  onClick?: () => void;
  className?: string;
}

const BAR_TONES: Record<NonNullable<CategoryBarProps['tone']>, string> = {
  brand: 'bg-[#1B6970]',
  muted: 'bg-[#6F9EA2]',
  warning: 'bg-[#9B4500]',
  positive: 'bg-[#176B45]',
};

const ICON_TONES: Record<NonNullable<CategoryBarProps['tone']>, string> = {
  brand: 'bg-[#E8F3F4] text-[#1B6970]',
  muted: 'bg-[#EEF6F6] text-[#526061]',
  warning: 'bg-[#FFEDE5] text-[#9B4500]',
  positive: 'bg-[#E7F6EE] text-[#176B45]',
};

export function CategoryBar({
  icon,
  label,
  subtitle,
  amount,
  sharePct,
  tone = 'brand',
  barWidthPct,
  onClick,
  className = '',
}: CategoryBarProps) {
  const clampedWidth = Math.max(
    amount > 0 ? 4 : 0,
    Math.min(100, barWidthPct ?? sharePct),
  );
  const roundedShare = Math.round(sharePct);

  const inner = (
    <div className="flex w-full items-start gap-3.5 text-left">
      <div
        className={`mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${ICON_TONES[tone]}`}
        aria-hidden="true"
      >
        {icon}
      </div>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
          <div className="min-w-0 flex-1">
            <span className="block break-words text-[15px] font-semibold leading-snug text-[#1E2A2B]">
              {label}
            </span>
            {subtitle && (
              <span className="block text-xs leading-relaxed text-[#526061]">
                {subtitle}
              </span>
            )}
          </div>
          <div className="flex shrink-0 items-baseline gap-2 tabular-nums">
            <span className="text-[15px] font-semibold text-[#1E2A2B]">
              {formatINR(amount)}
            </span>
            <span className="w-10 text-right text-xs font-medium text-[#526061]">
              {roundedShare}%
            </span>
          </div>
        </div>
        <div
          className="mt-2 h-2 w-full overflow-hidden rounded-full bg-[#EEF6F6]"
          role="presentation"
        >
          <div
            className={`pp-bar-grow h-full rounded-full transition-all duration-300 ${BAR_TONES[tone]}`}
            style={{ width: `${clampedWidth}%` }}
          />
        </div>
      </div>
    </div>
  );

  if (onClick) {
    return (
      <button
        type="button"
        onClick={onClick}
        className={`min-h-[44px] w-full rounded-2xl p-2 -mx-2 transition-colors hover:bg-[#EEF6F6]/70 focus-visible:outline-2 focus-visible:outline-[#1B6970] ${className}`}
      >
        {inner}
      </button>
    );
  }

  return <div className={`w-full py-1 ${className}`}>{inner}</div>;
}
