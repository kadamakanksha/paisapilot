import { ArrowRight, Coffee, Sparkles, TrainFront, Wallet } from 'lucide-react';
import { formatINR } from '@shared/format';
import type { Language } from '@shared/types';
import { MICRO_SPEND_COPY } from '@src/lib/microSpendCopy';
import type { MicroSpendSummary } from '@src/utils/microSpends';
import { Card, StatNumber } from './ui';

export interface MicroSpendsCardProps {
  summary: MicroSpendSummary;
  language: Language;
  /** Compact variant embeds nicely inside Overview Turbulence area. */
  variant?: 'overview' | 'trends';
  onReviewClusters?: () => void;
}

export function MicroSpendsCard({
  summary,
  language,
  variant = 'trends',
  onReviewClusters,
}: MicroSpendsCardProps) {
  const c = MICRO_SPEND_COPY[language];
  const hasAnyData = summary.totalMicroSpent > 0 || summary.walletCashTotal > 0;

  if (!hasAnyData) {
    return null;
  }

  const { auto_commute, breakfast_chai, impulse_misc } = summary.breakdown;
  const pct = summary.breakdownPct;
  const potentialAnnualSave = Math.round(summary.annualizedPace * 0.5);

  return (
    <Card
      variant={variant === 'overview' ? 'muted' : 'default'}
      padding={variant === 'overview' ? 'md' : 'lg'}
      className="space-y-4"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-3 min-w-0">
          <div
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#E8F3F4] text-[#1B6970]"
            aria-hidden="true"
          >
            <Coffee className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-base font-bold text-[#1E2A2B] sm:text-lg">
                {c.title}
              </h2>
              <span className="rounded-full bg-[#A8EEF6] px-2.5 py-0.5 text-[11px] font-semibold text-[#002022] tabular-nums">
                &lt; ₹200
              </span>
            </div>
            <p className="mt-0.5 text-xs leading-relaxed text-[#526061]">
              {c.subtitle}
            </p>
          </div>
        </div>

        {onReviewClusters && summary.needsReviewCount > 0 ? (
          <button
            type="button"
            onClick={onReviewClusters}
            className="inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-full bg-[#1B6970] px-4 text-xs font-semibold text-white transition-colors hover:bg-[#15555B]"
          >
            <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{c.reviewClustersCta(summary.needsReviewCount)}</span>
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        ) : null}
      </div>

      {/* Key metrics row */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        <div className="rounded-2xl border border-[#DCE7E7] bg-[#FFFFFF] p-3.5 sm:p-4">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-[#526061]">
            {c.totalLabel}
          </p>
          <p className="mt-1 text-2xl font-bold text-[#1E2A2B] sm:text-[26px]">
            <StatNumber value={summary.totalMicroSpent} animate />
          </p>
          <p className="mt-0.5 text-xs text-[#526061] tabular-nums">
            {c.countLabel(summary.txCount)}
          </p>
        </div>

        <div className="rounded-2xl border border-[#DCE7E7] bg-[#FFFFFF] p-3.5 sm:p-4">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-[#526061]">
            Daily avg
          </p>
          <p className="mt-1 text-2xl font-bold text-[#1B6970] sm:text-[26px]">
            <StatNumber value={summary.dailyAvg} animate />
          </p>
          <p className="mt-0.5 text-xs text-[#526061] tabular-nums">
            {c.dailyAvgLabel(formatINR(summary.dailyAvg, 'whole'))}
          </p>
        </div>

        <div className="col-span-2 rounded-2xl border border-[#DCE7E7] bg-[#FFFFFF] p-3.5 sm:col-span-1 sm:p-4">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-[#526061]">
            Yearly pace
          </p>
          <p className="mt-1 text-2xl font-bold text-[#9B4500] sm:text-[26px]">
            <StatNumber value={summary.annualizedPace} animate />
          </p>
          <p className="mt-0.5 text-xs text-[#526061] tabular-nums">
            {c.annualPaceLabel(formatINR(summary.annualizedPace, 'whole'))}
          </p>
        </div>
      </div>

      {/* 3-segment breakdown bar */}
      {summary.totalMicroSpent > 0 ? (
        <div className="space-y-3 rounded-2xl border border-[#DCE7E7] bg-[#FFFFFF] p-4">
          <div
            className="flex h-3.5 w-full overflow-hidden rounded-full bg-[#EEF6F6]"
            role="img"
            aria-label={`${c.bucketAuto} ${pct.auto_commute}%, ${c.bucketChai} ${pct.breakfast_chai}%, ${c.bucketMisc} ${pct.impulse_misc}%`}
          >
            {pct.auto_commute > 0 ? (
              <div
                className="h-full bg-[#1B6970] transition-all duration-500"
                style={{ width: `${pct.auto_commute}%` }}
              />
            ) : null}
            {pct.breakfast_chai > 0 ? (
              <div
                className="h-full bg-[#4FA4AA] transition-all duration-500"
                style={{ width: `${pct.breakfast_chai}%` }}
              />
            ) : null}
            {pct.impulse_misc > 0 ? (
              <div
                className="h-full bg-[#B8CECF] transition-all duration-500"
                style={{ width: `${pct.impulse_misc}%` }}
              />
            ) : null}
          </div>

          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
            <div className="flex items-center justify-between gap-2 rounded-xl bg-[#F6FAFA] px-3 py-2 sm:flex-col sm:items-start sm:gap-0.5">
              <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#526061]">
                <TrainFront className="h-3.5 w-3.5 text-[#1B6970]" aria-hidden="true" />
                {c.bucketAuto}
              </span>
              <span className="text-sm font-bold text-[#1E2A2B] tabular-nums">
                {formatINR(auto_commute, 'whole')}{' '}
                <span className="text-xs font-medium text-[#526061]">({pct.auto_commute}%)</span>
              </span>
            </div>

            <div className="flex items-center justify-between gap-2 rounded-xl bg-[#F6FAFA] px-3 py-2 sm:flex-col sm:items-start sm:gap-0.5">
              <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#526061]">
                <Coffee className="h-3.5 w-3.5 text-[#4FA4AA]" aria-hidden="true" />
                {c.bucketChai}
              </span>
              <span className="text-sm font-bold text-[#1E2A2B] tabular-nums">
                {formatINR(breakfast_chai, 'whole')}{' '}
                <span className="text-xs font-medium text-[#526061]">({pct.breakfast_chai}%)</span>
              </span>
            </div>

            <div className="flex items-center justify-between gap-2 rounded-xl bg-[#F6FAFA] px-3 py-2 sm:flex-col sm:items-start sm:gap-0.5">
              <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#526061]">
                <Wallet className="h-3.5 w-3.5 text-[#526061]" aria-hidden="true" />
                {c.bucketMisc}
              </span>
              <span className="text-sm font-bold text-[#1E2A2B] tabular-nums">
                {formatINR(impulse_misc, 'whole')}{' '}
                <span className="text-xs font-medium text-[#526061]">({pct.impulse_misc}%)</span>
              </span>
            </div>
          </div>
        </div>
      ) : null}

      {/* Hidden UPI Lite / Wallet / ATM cash callout */}
      {summary.walletCashTotal > 0 ? (
        <div className="flex items-start gap-2.5 rounded-2xl border border-[#F2C7B3] bg-[#FFEDE5] px-4 py-3 text-xs leading-relaxed text-[#9B4500]">
          <Wallet className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span className="font-medium">
            {c.hiddenWalletNote(formatINR(summary.walletCashTotal, 'whole'))}
          </span>
        </div>
      ) : null}

      {/* Encouraging "older sibling" tip */}
      {summary.dailyAvg > 0 ? (
        <p className="rounded-2xl bg-[#E7F6EE] px-4 py-3 text-xs font-medium leading-relaxed text-[#176B45]">
          {c.encouragingTip(
            formatINR(summary.dailyAvg, 'whole'),
            formatINR(potentialAnnualSave, 'whole')
          )}
        </p>
      ) : null}
    </Card>
  );
}
