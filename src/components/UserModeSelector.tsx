import { USER_MODES, type UserMode } from '@shared/coachModes';
import { ChipGroup } from './ui/ChipGroup';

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
    <div className="flex flex-col gap-2">
      <span
        id="coach-user-mode-label"
        className="text-xs font-semibold tracking-wide text-[#526061]"
      >
        {label}
      </span>
      <ChipGroup
        options={USER_MODES.map((mode) => ({
          value: mode,
          label: labels[mode],
        }))}
        value={value}
        onChange={onChange}
        ariaLabelledBy="coach-user-mode-label"
        disabled={disabled}
        size="sm"
      />
    </div>
  );
}
