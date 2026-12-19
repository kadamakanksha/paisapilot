import type { ReactNode } from 'react';

export interface ChipOption<T extends string> {
  value: T;
  label: string;
  count?: number;
  icon?: ReactNode;
  disabled?: boolean;
}

export interface ChipGroupProps<T extends string> {
  options: ChipOption<T>[];
  value: T;
  onChange: (value: T) => void;
  ariaLabel?: string;
  ariaLabelledBy?: string;
  disabled?: boolean;
  /** Render compact wrapping row or single horizontal scroll row on tiny viewports. */
  layout?: 'wrap' | 'scroll';
  size?: 'sm' | 'md';
  tone?: 'brand' | 'accent';
  className?: string;
}

export function ChipGroup<T extends string>({
  options,
  value,
  onChange,
  ariaLabel,
  ariaLabelledBy,
  disabled = false,
  layout = 'wrap',
  size = 'md',
  tone = 'brand',
  className = '',
}: ChipGroupProps<T>) {
  const activeClasses =
    tone === 'accent'
      ? 'border-[#1B6970] bg-[#A8EEF6] text-[#002022] font-semibold'
      : 'border-[#1B6970] bg-[#1B6970] text-white font-semibold';

  const idleClasses =
    'border-[#DCE7E7] bg-[#FFFFFF] text-[#1E2A2B] font-medium hover:border-[#B8CECF] hover:bg-[#EEF6F6]';

  const sizeClasses =
    size === 'sm'
      ? 'min-h-[44px] px-3 py-1.5 text-xs md:min-h-[40px]'
      : 'min-h-[44px] px-3.5 py-2 text-sm';

  return (
    <div
      role="radiogroup"
      aria-label={ariaLabel}
      aria-labelledby={ariaLabelledBy}
      className={`${
        layout === 'scroll'
          ? 'flex flex-nowrap gap-2 overflow-x-auto pb-1 -mx-1 px-1'
          : 'flex flex-wrap gap-2'
      } ${className}`}
    >
      {options.map((opt) => {
        const isSelected = opt.value === value;
        return (
          <button
            key={opt.value}
            type="button"
            role="radio"
            aria-checked={isSelected}
            disabled={disabled || opt.disabled}
            onClick={() => onChange(opt.value)}
            className={`inline-flex shrink-0 items-center justify-center gap-1.5 rounded-full border whitespace-nowrap transition-all duration-200 focus-visible:outline-2 focus-visible:outline-[#1B6970] disabled:cursor-not-allowed disabled:opacity-50 ${sizeClasses} ${
              isSelected ? activeClasses : idleClasses
            }`}
          >
            {opt.icon && <span className="shrink-0">{opt.icon}</span>}
            <span>{opt.label}</span>
            {typeof opt.count === 'number' && (
              <span
                className={`ml-0.5 tabular-nums text-[11px] ${
                  isSelected
                    ? tone === 'accent'
                      ? 'text-[#002022]/80'
                      : 'text-white/85'
                    : 'text-[#526061]'
                }`}
              >
                {opt.count}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}
