import type { Language } from '@shared/types';
import { LANGUAGE_OPTIONS } from '@src/lib/i18n';

export interface LanguageSwitchProps {
  language: Language;
  onChange: (lang: Language) => void;
  ariaLabel?: string;
  compact?: boolean;
  className?: string;
}

const COMPACT_LABELS: Record<Language, string> = {
  en: 'EN',
  hi: 'हिं',
  mr: 'मरा',
};

export function LanguageSwitch({
  language,
  onChange,
  ariaLabel = 'Choose language',
  compact = false,
  className = '',
}: LanguageSwitchProps) {
  return (
    <div
      role="group"
      aria-label={ariaLabel}
      className={`inline-flex items-center rounded-full border border-[#DCE7E7] bg-[#EEF6F6] p-1 ${className}`}
    >
      {LANGUAGE_OPTIONS.map((opt) => {
        const active = opt.id === language;
        return (
          <button
            key={opt.id}
            type="button"
            onClick={() => onChange(opt.id)}
            aria-pressed={active}
            aria-label={opt.label}
            title={opt.label}
            className={`inline-flex items-center justify-center rounded-full whitespace-nowrap shrink-0 transition-all duration-200 focus-visible:outline-2 focus-visible:outline-[#1B6970] ${
              compact
                ? 'min-h-[44px] min-w-[38px] px-2.5 py-1 text-xs font-semibold md:min-h-[34px] md:min-w-[36px]'
                : 'min-h-[44px] px-3 py-1 text-sm font-medium md:min-h-[36px]'
            } ${
              active
                ? 'bg-[#FFFFFF] text-[#1B6970] font-semibold shadow-xs'
                : 'text-[#526061] hover:text-[#1E2A2B]'
            }`}
          >
            {compact ? COMPACT_LABELS[opt.id] : opt.label}
          </button>
        );
      })}
    </div>
  );
}
