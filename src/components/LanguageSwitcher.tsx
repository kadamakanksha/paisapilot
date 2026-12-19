import type { Language } from '@shared/types';
import { LANGUAGE_OPTIONS } from '@src/lib/i18n';

interface LanguageSwitcherProps {
  language: Language;
  onChange: (lang: Language) => void;
  ariaLabel?: string;
}

export function LanguageSwitcher({
  language,
  onChange,
  ariaLabel = 'Choose language',
}: LanguageSwitcherProps) {
  return (
    <div
      role="group"
      aria-label={ariaLabel}
      className="inline-flex items-center rounded-lg bg-slate-100 p-1"
    >
      {LANGUAGE_OPTIONS.map((opt) => {
        const active = opt.id === language;
        return (
          <button
            key={opt.id}
            type="button"
            onClick={() => onChange(opt.id)}
            aria-pressed={active}
            className={`min-h-[36px] rounded-md px-3 py-1 text-sm font-medium leading-relaxed whitespace-nowrap shrink-0 transition-colors ${
              active
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {opt.label}
          </button>
        );
      })}
    </div>
  );
}
