import { useState } from 'react';
import {
  BarChart3,
  Calendar,
  TrendingDown,
  TrendingUp,
  Wallet,
} from 'lucide-react';
import { formatINR } from '@shared/format';
import {
  formatMonthCompact,
  formatMonthShort,
  type TrendsData,
} from '@shared/trends';
import type {
  EnvelopeBudgetMap,
  EnvelopeCategoryKey,
  Language,
  MonthlyEnvelopeRecord,
  SurplusSnapshot,
} from '@shared/types';
import { getDisplayCategoryLabel, getTrendCategoryColor } from '@src/lib/category-labels';
import type { CopyDictionary } from '@src/lib/i18n';
import type { MicroSpendSummary } from '@src/utils/microSpends';
import type { DeduplicationStats, StatementFormat } from '@src/types/statement';
import { formatDisplayLabel } from '@src/utils/statementParser';
import { CATriggerBanner } from './CATriggerBanner';
import { MicroSpendsCard } from './MicroSpendsCard';
import { SpendingAnalyticsCard } from './SpendingAnalyticsCard';
import { Card, CategoryBar, EmptyState, StatNumber } from './ui';

interface TrendsViewProps {
  trends: TrendsData;
  copy: CopyDictionary;
  envelopeHistory?: readonly MonthlyEnvelopeRecord[];
  envelopeBudgets?: EnvelopeBudgetMap;
  selectedEnvelopeMonthKey?: string;
  surplus?: SurplusSnapshot;
  onSelectEnvelopeMonth?: (monthKey: string) => void;
  onUpdateBudget?: (category: EnvelopeCategoryKey, amount: number) => void;
  onUpdateActual?: (monthKey: string, category: EnvelopeCategoryKey, amount: number) => void;
  onQuickLogExpense?: (monthKey: string, category: EnvelopeCategoryKey, amount: number) => void;
  onAskVirtualCA?: () => void;
  onOpenConnectModal?: () => void;
  language?: Language;
  microSpends?: MicroSpendSummary;
  onOpenTransactions?: () => void;
  statementFormats?: StatementFormat[];
  dedupeStats?: DeduplicationStats | null;
}

export function TrendsView({
  trends,
  copy,
  envelopeHistory,
  envelopeBudgets,
  selectedEnvelopeMonthKey,
  surplus,
  onSelectEnvelopeMonth,
  onUpdateBudget,
  onUpdateActual,
  onQuickLogExpense,
  onAskVirtualCA,
  onOpenConnectModal,
  language = 'en',
  microSpends,
  onOpenTransactions,
  statementFormats,
  dedupeStats,
}: TrendsViewProps) {
  const [selectedMonthKey, setSelectedMonthKey] = useState<string | null>(
    trends.months.length > 0 ? trends.months[trends.months.length - 1]!.monthKey : null
  );

  if (trends.months.length === 0) {
    return (
      <EmptyState
        icon={<BarChart3 className="h-6 w-6" />}
        title={copy.trends.title}
        description={copy.trends.empty}
      />
    );
  }

  const activeMonth =
    trends.months.find((m) => m.monthKey === selectedMonthKey) ??
    trends.months[trends.months.length - 1]!;

  const maxGroupedValue = Math.max(
    1,
    ...trends.months.flatMap((m) => [m.income, m.spending, Math.max(0, m.saved)])
  );

  const maxStackedValue = Math.max(1, ...trends.months.map((m) => m.spending));
  const stackCategories = trends.categoryKeys.slice(0, 8);

  const maxYearValue = Math.max(
    1,
    ...trends.years.flatMap((y) => [y.income, y.spending, Math.max(0, y.saved)])
  );

  const activeMonthMaxCat = activeMonth.topCategories.reduce(
    (max, cat) => Math.max(max, cat.total),
    0
  );

  return (
    <div className="overview-screen flex flex-col gap-6 text-[15px] text-[#1E2A2B] lg:gap-7">
      <div className="flex flex-col gap-1">
        <h1 className="text-2xl font-bold tracking-tight text-[#1E2A2B] sm:text-[28px]">
          {copy.trends.title}
        </h1>
        <p className="text-sm leading-relaxed text-[#526061]">{copy.trends.subtitle}</p>
        {statementFormats && statementFormats.length > 0 ? (
          <div className="mt-2 flex flex-wrap items-center gap-2 text-xs">
            {statementFormats.map((fmt) => (
              <span
                key={fmt}
                className="inline-flex items-center rounded-full border border-[#DCE7E7] bg-[#FFFFFF] px-2.5 py-0.5 font-semibold text-[#1B6970]"
              >
                {formatDisplayLabel(fmt)}
              </span>
            ))}
            {dedupeStats && dedupeStats.duplicatesRemoved > 0 ? (
              <span className="inline-flex items-center rounded-full bg-[#E7F6EE] px-2.5 py-0.5 font-semibold text-[#176B45] tabular-nums">
                {dedupeStats.uniqueCount} unique transactions ({dedupeStats.duplicatesRemoved} merged)
              </span>
            ) : null}
          </div>
        ) : null}
      </div>

      {/* Proactive Money Saved -> Connect with CA trigger */}
      {surplus && onAskVirtualCA && onOpenConnectModal ? (
        <CATriggerBanner
          surplus={surplus}
          copy={copy}
          onAskVirtualCA={onAskVirtualCA}
          onOpenConnectModal={onOpenConnectModal}
        />
      ) : null}

      {/* Highlights strip */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        {trends.bestSavingsMonth ? (
          <Card variant="positive" padding="md">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/80 text-[#176B45]">
                  <TrendingUp className="h-5 w-5" aria-hidden="true" />
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-[#176B45]">
                    {copy.trends.bestSavingsMonth}
                  </p>
                  <p className="truncate text-[15px] font-bold text-[#1E2A2B]">
                    {formatMonthShort(trends.bestSavingsMonth.year, trends.bestSavingsMonth.month)}
                  </p>
                </div>
              </div>
              <p className="shrink-0 text-xl font-bold text-[#176B45]">
                <StatNumber value={trends.bestSavingsMonth.saved} animate />
              </p>
            </div>
          </Card>
        ) : null}

        {trends.highestSpendingMonth ? (
          <Card variant="muted" padding="md">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white text-[#9B4500]">
                  <TrendingDown className="h-5 w-5" aria-hidden="true" />
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-[#526061]">
                    {copy.trends.highestSpendingMonth}
                  </p>
                  <p className="truncate text-[15px] font-bold text-[#1E2A2B]">
                    {formatMonthShort(
                      trends.highestSpendingMonth.year,
                      trends.highestSpendingMonth.month
                    )}
                  </p>
                </div>
              </div>
              <p className="shrink-0 text-xl font-bold text-[#9B4500]">
                <StatNumber value={trends.highestSpendingMonth.spending} animate />
              </p>
            </div>
          </Card>
        ) : null}
      </div>

      {/* Micro-Spends (< ₹200) Big Picture analytics */}
      {microSpends ? (
        <MicroSpendsCard
          summary={microSpends}
          language={language}
          variant="trends"
          onReviewClusters={onOpenTransactions}
        />
      ) : null}

      {/* Monthly grouped bar chart: Income, Spending, Savings */}
      <Card padding="lg">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-[#1E2A2B]">
              {copy.trends.monthlyHeading}
            </h2>
            <p className="mt-0.5 text-xs leading-relaxed text-[#526061]">
              {copy.trends.monthlySubtitle}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3.5 text-xs font-semibold text-[#526061]">
            <span className="inline-flex items-center gap-1.5">
              <span className="inline-block h-2.5 w-2.5 rounded-full bg-[#1B6970]" />
              {copy.trends.income}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="inline-block h-2.5 w-2.5 rounded-full bg-[#9BB7B9]" />
              {copy.trends.spending}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="inline-block h-2.5 w-2.5 rounded-full bg-[#176B45]" />
              {copy.trends.savings}
            </span>
          </div>
        </div>

        <div className="mt-5 overflow-x-auto pb-2">
          <div className="flex min-w-[300px] items-end justify-around gap-3">
            {trends.months.map((m) => {
              const isSelected = m.monthKey === activeMonth.monthKey;
              const incH = Math.max(4, Math.round((m.income / maxGroupedValue) * 136));
              const spdH = Math.max(4, Math.round((m.spending / maxGroupedValue) * 136));
              const savH = Math.max(4, Math.round((Math.max(0, m.saved) / maxGroupedValue) * 136));

              return (
                <button
                  key={m.monthKey}
                  type="button"
                  onClick={() => setSelectedMonthKey(m.monthKey)}
                  aria-pressed={isSelected}
                  className={`flex flex-1 min-w-[88px] flex-col items-center gap-2 rounded-2xl border p-2.5 transition-all duration-200 ${
                    isSelected
                      ? 'border-[#1B6970] bg-[#E8F3F4]'
                      : 'border-transparent hover:bg-[#EEF6F6]'
                  }`}
                >
                  <svg
                    viewBox="0 0 84 150"
                    className="h-[150px] w-full max-w-[104px]"
                    role="img"
                    aria-label={`${formatMonthShort(m.year, m.month)} ${copy.trends.income} ${formatINR(m.income, 'whole')}, ${copy.trends.spending} ${formatINR(m.spending, 'whole')}, ${copy.trends.savings} ${formatINR(m.saved, 'whole')}`}
                  >
                    <line x1="0" y1="145" x2="84" y2="145" stroke="#DCE7E7" strokeWidth="1" />
                    <rect x="6" y={145 - incH} width="19" height={incH} rx="6" fill="#1B6970" />
                    <rect x="32.5" y={145 - spdH} width="19" height={spdH} rx="6" fill="#9BB7B9" />
                    <rect x="59" y={145 - savH} width="19" height={savH} rx="6" fill="#176B45" />
                  </svg>
                  <span className="text-xs font-bold text-[#1E2A2B] whitespace-nowrap">
                    {formatMonthCompact(m.year, m.month)}
                  </span>
                  <span className="text-[11px] font-medium text-[#526061] tabular-nums">
                    {formatINR(m.spending, 'whole')}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </Card>

      {/* Selected month breakdown with CategoryBar */}
      <Card padding="lg">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#DCE7E7] pb-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#E8F3F4] text-[#1B6970]">
              <Calendar className="h-4 w-4" aria-hidden="true" />
            </div>
            <h2 className="text-lg font-bold text-[#1E2A2B]">
              {copy.trends.monthBreakdownTitle(formatMonthShort(activeMonth.year, activeMonth.month))}
            </h2>
          </div>
          <div className="flex flex-wrap gap-4 text-xs font-semibold tabular-nums">
            <span className="text-[#1B6970]">
              {copy.trends.income}: {formatINR(activeMonth.income, 'whole')}
            </span>
            <span className="text-[#526061]">
              {copy.trends.spending}: {formatINR(activeMonth.spending, 'whole')}
            </span>
            <span className="text-[#176B45]">
              {copy.trends.savings}: {formatINR(activeMonth.saved, 'whole')}
            </span>
          </div>
        </div>

        <div className="mt-5 grid grid-cols-1 gap-6 md:grid-cols-2">
          <div>
            <h3 className="mb-3 text-sm font-bold text-[#1E2A2B]">
              {copy.trends.topCategories}
            </h3>
            <div className="flex flex-col gap-2">
              {activeMonth.topCategories.slice(0, 6).map((cat) => {
                const share =
                  activeMonth.spending > 0 ? (cat.total / activeMonth.spending) * 100 : 0;
                return (
                  <CategoryBar
                    key={cat.key}
                    icon={<Wallet className="h-4 w-4" />}
                    label={getDisplayCategoryLabel(cat.key, copy)}
                    amount={cat.total}
                    sharePct={share}
                    barWidthPct={
                      activeMonthMaxCat > 0 ? (cat.total / activeMonthMaxCat) * 100 : 0
                    }
                    tone="brand"
                  />
                );
              })}
            </div>
          </div>

          <div>
            <h3 className="mb-3 text-sm font-bold text-[#1E2A2B]">
              {copy.trends.topMerchants}
            </h3>
            <ul className="divide-y divide-[#EEF6F6] rounded-2xl border border-[#DCE7E7] bg-[#F6FAFA] px-4">
              {activeMonth.topMerchants.map((m) => (
                <li
                  key={m.merchant}
                  className="flex items-center justify-between gap-3 py-3 text-sm"
                >
                  <span className="truncate font-medium text-[#1E2A2B]">{m.merchant}</span>
                  <span className="shrink-0 font-bold text-[#1E2A2B] tabular-nums">
                    {formatINR(m.total, 'whole')}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </Card>

      {/* Stacked bar chart: Spending by category per month */}
      <Card padding="lg">
        <h2 className="text-lg font-bold text-[#1E2A2B]">
          {copy.trends.categoryStackHeading}
        </h2>
        <p className="mt-0.5 text-xs leading-relaxed text-[#526061]">
          {copy.trends.categoryStackSubtitle}
        </p>

        <div className="mt-5 overflow-x-auto pb-2">
          <div className="flex min-w-[300px] items-end justify-around gap-3">
            {trends.months.map((m) => {
              const isSelected = m.monthKey === activeMonth.monthKey;
              let yCursor = 145;
              const segments: Array<{ key: string; y: number; h: number; color: string }> = [];
              const totalBarH = Math.max(4, Math.round((m.spending / maxStackedValue) * 136));
              const ordered = trends.categoryKeys
                .map((k, idx) => ({
                  key: k,
                  val: m.categoryTotals[k] ?? 0,
                  color: getTrendCategoryColor(k, idx),
                }))
                .filter((s) => s.val > 0);

              for (const seg of ordered) {
                const segH = Math.max(1, (seg.val / Math.max(1, m.spending)) * totalBarH);
                yCursor -= segH;
                segments.push({
                  key: seg.key,
                  y: yCursor,
                  h: segH,
                  color: seg.color,
                });
              }

              return (
                <button
                  key={m.monthKey}
                  type="button"
                  onClick={() => setSelectedMonthKey(m.monthKey)}
                  aria-pressed={isSelected}
                  className={`flex flex-1 min-w-[84px] flex-col items-center gap-2 rounded-2xl border p-2.5 transition-all duration-200 ${
                    isSelected
                      ? 'border-[#1B6970] bg-[#E8F3F4]'
                      : 'border-transparent hover:bg-[#EEF6F6]'
                  }`}
                >
                  <svg
                    viewBox="0 0 60 150"
                    className="h-[150px] w-full max-w-[72px]"
                    aria-hidden="true"
                  >
                    <line x1="0" y1="145" x2="60" y2="145" stroke="#DCE7E7" strokeWidth="1" />
                    {segments.map((seg) => (
                      <rect
                        key={seg.key}
                        x="11"
                        y={seg.y}
                        width="38"
                        height={seg.h}
                        rx="2"
                        fill={seg.color}
                      />
                    ))}
                  </svg>
                  <span className="text-xs font-bold text-[#1E2A2B] whitespace-nowrap">
                    {formatMonthCompact(m.year, m.month)}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="mt-4 flex flex-wrap gap-x-4 gap-y-2 border-t border-[#DCE7E7] pt-3.5 text-xs text-[#526061]">
          {stackCategories.map((key, idx) => (
            <span key={key} className="inline-flex items-center gap-1.5">
              <span
                className="inline-block h-2.5 w-2.5 rounded-full shrink-0"
                style={{ backgroundColor: getTrendCategoryColor(key, idx) }}
              />
              <span>{getDisplayCategoryLabel(key, copy)}</span>
            </span>
          ))}
        </div>
      </Card>

      {/* Yearly Estimate / Comparison callout */}
      <Card variant={trends.isYearlyEstimate ? 'muted' : 'default'} padding="lg">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2.5">
            <h2 className="text-lg font-bold text-[#1E2A2B]">
              {trends.isYearlyEstimate
                ? copy.trends.yearlyEstimateTitle
                : copy.trends.yearComparisonHeading}
            </h2>
            {trends.isYearlyEstimate ? (
              <span className="inline-flex items-center rounded-full bg-[#A8EEF6] px-2.5 py-0.5 text-xs font-semibold text-[#002022]">
                {copy.trends.estimateBadge}
              </span>
            ) : null}
          </div>
          {trends.isYearlyEstimate ? (
            <p className="text-xs font-medium text-[#526061]">
              {copy.trends.basedOnMonths(trends.yearlyEstimate.basedOnMonths)}
            </p>
          ) : null}
        </div>

        {trends.isYearlyEstimate ? (
          <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="rounded-2xl border border-[#DCE7E7] bg-[#FFFFFF] p-4">
              <p className="text-xs font-semibold uppercase tracking-wide text-[#526061]">
                {copy.trends.income}
              </p>
              <p className="mt-1 text-2xl font-bold text-[#1B6970]">
                <StatNumber value={trends.yearlyEstimate.income} />
              </p>
            </div>
            <div className="rounded-2xl border border-[#DCE7E7] bg-[#FFFFFF] p-4">
              <p className="text-xs font-semibold uppercase tracking-wide text-[#526061]">
                {copy.trends.spending}
              </p>
              <p className="mt-1 text-2xl font-bold text-[#1E2A2B]">
                <StatNumber value={trends.yearlyEstimate.spending} />
              </p>
            </div>
            <div className="rounded-2xl border border-[#DCE7E7] bg-[#FFFFFF] p-4">
              <p className="text-xs font-semibold uppercase tracking-wide text-[#526061]">
                {copy.trends.savings}
              </p>
              <p className="mt-1 text-2xl font-bold text-[#176B45]">
                <StatNumber value={trends.yearlyEstimate.saved} />
              </p>
            </div>
          </div>
        ) : (
          <div className="mt-4 space-y-3">
            {trends.years.map((y) => (
              <div
                key={y.year}
                className="space-y-2.5 rounded-2xl border border-[#DCE7E7] bg-[#F6FAFA] p-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-base font-bold text-[#1E2A2B]">{y.year}</span>
                  <div className="flex flex-wrap gap-4 text-xs font-semibold tabular-nums">
                    <span className="text-[#1B6970]">
                      {copy.trends.income}: {formatINR(y.income, 'whole')}
                    </span>
                    <span className="text-[#526061]">
                      {copy.trends.spending}: {formatINR(y.spending, 'whole')}
                    </span>
                    <span className="text-[#176B45]">
                      {copy.trends.savings}: {formatINR(y.saved, 'whole')}
                    </span>
                  </div>
                </div>
                <div className="grid grid-cols-3 gap-2">
                  <div className="h-2.5 overflow-hidden rounded-full bg-white">
                    <div
                      className="pp-bar-grow h-full rounded-full bg-[#1B6970]"
                      style={{
                        width: `${Math.max(2, Math.round((y.income / maxYearValue) * 100))}%`,
                      }}
                    />
                  </div>
                  <div className="h-2.5 overflow-hidden rounded-full bg-white">
                    <div
                      className="pp-bar-grow h-full rounded-full bg-[#9BB7B9]"
                      style={{
                        width: `${Math.max(2, Math.round((y.spending / maxYearValue) * 100))}%`,
                      }}
                    />
                  </div>
                  <div className="h-2.5 overflow-hidden rounded-full bg-white">
                    <div
                      className="pp-bar-grow h-full rounded-full bg-[#176B45]"
                      style={{
                        width: `${Math.max(2, Math.round((Math.max(0, y.saved) / maxYearValue) * 100))}%`,
                      }}
                    />
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>

      {/* Envelope spending tracker & reporting suite */}
      {envelopeHistory &&
      envelopeBudgets &&
      selectedEnvelopeMonthKey &&
      onSelectEnvelopeMonth &&
      onUpdateBudget &&
      onUpdateActual &&
      onQuickLogExpense ? (
        <SpendingAnalyticsCard
          history={envelopeHistory}
          budgets={envelopeBudgets}
          selectedMonthKey={selectedEnvelopeMonthKey}
          onSelectMonth={onSelectEnvelopeMonth}
          onUpdateBudget={onUpdateBudget}
          onUpdateActual={onUpdateActual}
          onQuickLogExpense={onQuickLogExpense}
          copy={copy}
        />
      ) : null}
    </div>
  );
}
