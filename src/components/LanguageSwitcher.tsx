import type { Language } from '@shared/types';
import { LanguageSwitch } from './ui/LanguageSwitch';

interface LanguageSwitcherProps {
  language: Language;
  onChange: (lang: Language) => void;
  ariaLabel?: string;
  compact?: boolean;
}

export function LanguageSwitcher({
  language,
  onChange,
  ariaLabel = 'Choose language',
  compact = false,
}: LanguageSwitcherProps) {
  return (
    <LanguageSwitch
      language={language}
      onChange={onChange}
      ariaLabel={ariaLabel}
      compact={compact}
    />
  );
}
