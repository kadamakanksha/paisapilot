import { Briefcase, Sparkles, TrendingDown, TrendingUp } from 'lucide-react';
import { formatINR } from '@shared/format';
import type { SurplusSnapshot } from '@shared/types';
import type { CopyDictionary } from '@src/lib/i18n';

interface CATriggerBannerProps {
  surplus: SurplusSnapshot;
  copy: CopyDictionary;
  onAskVirtualCA: () => void;
  onOpenConnectModal: () => void;
}

export function CATriggerBanner({
  surplus,
  copy,
  onAskVirtualCA,
  onOpenConnectModal,
}: CATriggerBannerProps) {
  if (!surplus.hasSavings) {
    return null;
  }

  const displaySaved =
    surplus.currentMonthSaved > 0 ? surplus.currentMonthSaved : surplus.underBudgetSaved;
  const displayAnnual = displaySaved * 12;

  return (
    <section
      aria-label={copy.caTrigger.eyebrow}
      className="overview-screen rounded-[20px] border border-[#DCE7E7] bg-[#EEF6F6] p-5 shadow-[var(--shadow-card)] sm:p-6"
    >
      <div className="flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
        <div className="min-w-0 flex-1 space-y-2">
          <div className="inline-flex items-center gap-1.5 rounded-full bg-[#A8EEF6] px-3 py-1 text-[12px] font-semibold text-[#002022]">
            <Sparkles className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>{copy.caTrigger.eyebrow}</span>
          </div>

          <h2 className="text-[20px] font-bold leading-snug text-[#1E2A2B] tabular-nums sm:text-[22px]">
            {copy.caTrigger.headline(
              formatINR(displaySaved, 'whole'),
              formatINR(displayAnnual, 'whole')
            )}
          </h2>

          <p className="text-[14px] leading-relaxed text-[#526061]">{copy.caTrigger.subline}</p>

          {(surplus.topTrimmed.length > 0 || surplus.topLeaks.length > 0) && (
            <div className="flex flex-wrap gap-2 pt-1">
              {surplus.topTrimmed.map((item) => (
                <span
                  key={`trim-${item.key}`}
                  className="inline-flex items-center gap-1.5 rounded-full border border-[#BCE2CD] bg-[#E7F6EE] px-3 py-1 text-[12px] font-semibold text-[#176B45] tabular-nums"
                >
                  <TrendingUp className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>
                    {copy.caTrigger.trimmedLabel}: {copy.spendingAnalytics.categories[item.key]} (
                    {formatINR(item.variance, 'whole')})
                  </span>
                </span>
              ))}
              {surplus.topLeaks.map((item) => (
                <span
                  key={`leak-${item.key}`}
                  className="inline-flex items-center gap-1.5 rounded-full border border-[#F2C7B3] bg-[#FFEDE5] px-3 py-1 text-[12px] font-semibold text-[#9B4500] tabular-nums"
                >
                  <TrendingDown className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>
                    {copy.caTrigger.leakLabel}: {copy.spendingAnalytics.categories[item.key]} (
                    {item.variance < 0
                      ? `+${formatINR(Math.abs(item.variance), 'whole')}`
                      : formatINR(item.actual, 'whole')}
                    )
                  </span>
                </span>
              ))}
            </div>
          )}
        </div>

        <div className="flex flex-col gap-2.5 sm:flex-row lg:flex-col xl:flex-row shrink-0">
          <button
            type="button"
            onClick={onAskVirtualCA}
            className="inline-flex min-h-[46px] items-center justify-center gap-2 rounded-full bg-[#1B6970] px-5 text-[14px] font-semibold text-white whitespace-nowrap transition-colors hover:bg-[#15555B]"
          >
            <Sparkles className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{copy.caTrigger.askCta}</span>
          </button>

          <button
            type="button"
            onClick={onOpenConnectModal}
            className="inline-flex min-h-[46px] items-center justify-center gap-2 rounded-full border border-[#1B6970] bg-white px-5 text-[14px] font-semibold text-[#1B6970] whitespace-nowrap transition-colors hover:bg-[#E8F3F4]"
          >
            <Briefcase className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{copy.caTrigger.connectCta}</span>
          </button>
        </div>
      </div>
    </section>
  );
}
