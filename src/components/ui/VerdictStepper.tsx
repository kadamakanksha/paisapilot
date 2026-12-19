import { CheckCircle2, AlertTriangle, Compass } from 'lucide-react';

export type VerdictStepStatus = 'comfortable' | 'stretch' | 'tight';

export interface VerdictStepperProps {
  status: VerdictStepStatus;
  labels: {
    comfortable: string;
    stretch: string;
    tight: string;
  };
  explanation: string;
  className?: string;
}

const STEPS: VerdictStepStatus[] = ['comfortable', 'stretch', 'tight'];

export function VerdictStepper({
  status,
  labels,
  explanation,
  className = '',
}: VerdictStepperProps) {
  const activeIdx = STEPS.indexOf(status);

  const toneSurface =
    status === 'comfortable'
      ? 'bg-[#E7F6EE] border-[#BCE2CD] text-[#176B45]'
      : status === 'stretch'
        ? 'bg-[#EEF6F6] border-[#B8CECF] text-[#1B6970]'
        : 'bg-[#FFEDE5] border-[#F2C7B3] text-[#9B4500]';

  const activeSegmentColor = (step: VerdictStepStatus) => {
    if (step !== status) return 'bg-[#DCE7E7]';
    if (step === 'comfortable') return 'bg-[#176B45]';
    if (step === 'stretch') return 'bg-[#1B6970]';
    return 'bg-[#9B4500]';
  };

  const Icon =
    status === 'comfortable'
      ? CheckCircle2
      : status === 'stretch'
        ? Compass
        : AlertTriangle;

  return (
    <div className={`rounded-[20px] border p-4 sm:p-5 ${toneSurface} ${className}`}>
      <div className="grid grid-cols-3 gap-2" role="list" aria-label="Plan comfort level">
        {STEPS.map((step, idx) => {
          const isCurrent = step === status;
          return (
            <div key={step} role="listitem" className="min-w-0">
              <div
                className={`h-2 w-full rounded-full transition-colors duration-300 ${
                  idx <= activeIdx && isCurrent
                    ? activeSegmentColor(step)
                    : 'bg-[#FFFFFF]/70'
                }`}
              />
              <span
                className={`mt-2 block text-xs leading-snug ${
                  isCurrent
                    ? 'font-bold opacity-100'
                    : 'font-medium opacity-70'
                }`}
              >
                {labels[step]}
              </span>
            </div>
          );
        })}
      </div>

      <div className="mt-3.5 flex items-start gap-2.5 border-t border-current/15 pt-3">
        <Icon className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
        <p className="text-sm font-medium leading-relaxed text-[#1E2A2B]">
          {explanation}
        </p>
      </div>
    </div>
  );
}
