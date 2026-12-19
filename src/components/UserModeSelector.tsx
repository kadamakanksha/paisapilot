import { USER_MODES, type UserMode } from '@shared/coachModes';

interface UserModeSelectorProps {
  label: string;
  value: UserMode;
  labels: Record<UserMode, string>;
  onChange: (mode: UserMode) => void;
  disabled?: boolean;
}

export function UserModeSelector({
  label,
  value,
  labels,
  onChange,
  disabled = false,
}: UserModeSelectorProps) {
  return (
    <div className="flex flex-col gap-1.5 sm:flex-row sm:items-center sm:gap-2.5">
      <span
        id="coach-user-mode-label"
        className="text-xs font-medium leading-relaxed text-slate-500 whitespace-nowrap shrink-0"
      >
        {label}
      </span>
      <div
        role="radiogroup"
        aria-labelledby="coach-user-mode-label"
        className="flex flex-wrap gap-1.5"
      >
        {USER_MODES.map((mode) => {
          const isSelected = mode === value;
          return (
            <button
              key={mode}
              type="button"
              role="radio"
              aria-checked={isSelected}
              disabled={disabled}
              onClick={() => onChange(mode)}
              className={`min-h-[34px] rounded-lg border px-2.5 py-1 text-xs font-medium leading-relaxed whitespace-nowrap transition-colors disabled:opacity-50 ${
                isSelected
                  ? 'border-teal-700 bg-teal-700 text-white'
                  : 'border-slate-200 bg-white text-slate-700 hover:border-teal-700/60 hover:bg-teal-50/40 hover:text-teal-900'
              }`}
            >
              {labels[mode]}
            </button>
          );
        })}
      </div>
    </div>
  );
}
