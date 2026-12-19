import { useMemo, useState, type ComponentType } from 'react';
import {
  AlertTriangle,
  ArrowDownLeft,
  ArrowUpRight,
  Banknote,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  ClipboardPaste,
  Coffee,
  Compass,
  HeartPulse,
  Home,
  Info,
  MessageCircle,
  PiggyBank,
  Receipt,
  Repeat,
  ShoppingBag,
  ShoppingBasket,
  TrainFront,
  TrendingDown,
  TrendingUp,
  UtensilsCrossed,
  Wallet,
} from 'lucide-react';
import { formatINR, formatPercent, formatSignedINR } from '@shared/format';
import type {
  EnhancedSummary,
  ManualCashExpense,
  PayeeRuleMap,
  ReviewCategoryKey,
} from '@shared/smart-categories';
import type { CategoryId, Language, StatementAnalysis, SurplusSnapshot } from '@shared/types';
import { getDisplayCategoryLabel } from '@src/lib/category-labels';
import type { CopyDictionary } from '@src/lib/i18n';
import { buildOverviewSavingsTips, type OverviewSavingsTip } from '@src/lib/overview-savings';
import type { MicroSpendSummary } from '@src/utils/microSpends';
import type { DeduplicationStats, StatementFormat } from '@src/types/statement';
import { formatDisplayLabel } from '@src/utils/statementParser';
import { AUTOPILOT_ONBOARDING_COPY, SYNC_HUB_COPY } from '@src/data/translations';
import { CashExpenseSection } from './CashExpenseSection';
import { CATriggerBanner } from './CATriggerBanner';
import { MicroSpendsCard } from './MicroSpendsCard';
import { NeedsHelpSection } from './NeedsHelpSection';
import { Card, CategoryBar, StatNumber } from './ui';

interface OverviewViewProps {
  analysis: StatementAnalysis;
  copy: CopyDictionary;
  onOpenCategory: (category: CategoryId) => void;
  onOpenLeaks: () => void;
  onOpenCoach: () => void;
  enhanced?: EnhancedSummary;
  rules?: PayeeRuleMap;
  cashExpenses?: readonly ManualCashExpense[];
  onAssignPayee?: (payeeKey: string, category: ReviewCategoryKey, remember: boolean) => void;
  onSkipPayee?: (payeeKey: string) => void;
  onToggleRemember?: (payeeKey: string, suggestedCategory: ReviewCategoryKey) => void;
  onExportRules?: () => void;
  onImportRules?: (rawJson: string) => { ok: boolean; count?: number };
  onAddCashExpense?: (expense: Omit<ManualCashExpense, 'id'>) => void;
  onRemoveCashExpense?: (id: string) => void;
  surplus?: SurplusSnapshot;
  onAskVirtualCA?: () => void;
  onOpenConnectModal?: () => void;
  language?: Language;
  microSpends?: MicroSpendSummary;
  onOpenTransactions?: () => void;
  statementFormats?: StatementFormat[];
  dedupeStats?: DeduplicationStats | null;
  onOpenQuickSms?: () => void;
}

type IconComponent = ComponentType<{ className?: string; 'aria-hidden'?: boolean }>;

const CATEGORY_ICONS: Record<CategoryId, IconComponent> = {
  income: ArrowDownLeft,
  savings_sip: PiggyBank,
  housing: Home,
  food_delivery: UtensilsCrossed,
  groceries: ShoppingBasket,
  dining: Coffee,
  subscriptions: Repeat,
  transport: TrainFront,
  bills: Receipt,
  shopping: ShoppingBag,
  health: HeartPulse,
  cash: Banknote,
  other: Wallet,
};

function getTipCopy(
  tip: OverviewSavingsTip,
  copy: CopyDictionary
): { title: string; description: string } {
  if (tip.kind === 'food_delivery') {
    return {
      title: copy.overview.tipFoodTitle,
      description: copy.overview.tipFoodDesc(
        tip.count,
        formatINR(tip.total, 'whole'),
        formatINR(tip.avgOrder, 'whole'),
        tip.monthsCovered
      ),
    };
  }
  if (tip.kind === 'subscription') {
    return {
      title: copy.overview.tipSubTitle(tip.merchant),
      description: copy.overview.tipSubDesc(
        tip.serviceCount,
        formatINR(tip.subMonthlyTotal, 'whole'),
        formatINR(tip.yearlyEstimate, 'whole')
      ),
    };
  }
  return {
    title: copy.overview.tipCategoryTitle(copy.categories[tip.categoryId]),
    description: copy.overview.tipCategoryDesc(
      tip.count,
      formatINR(tip.total, 'whole'),
      tip.monthsCovered
    ),
  };
}

function SavingsRateRing({ ratePct }: { ratePct: number | null }) {
  const clamped = ratePct === null ? 0 : Math.max(0, Math.min(100, ratePct));
  const radius = 38;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference - (clamped / 100) * circumference;
  const isNegative = ratePct !== null && ratePct < 0;
  const digits = ratePct !== null && Number.isInteger(ratePct) ? 0 : 1;

  return (
    <div className="relative flex h-[96px] w-[96px] shrink-0 items-center justify-center">
      <svg
        className="h-full w-full -rotate-90"
        viewBox="0 0 96 96"
        role="img"
        aria-label={
          ratePct !== null ? `Savings rate ${formatPercent(ratePct, digits)}` : 'Savings rate'
        }
      >
        <circle
          cx="48"
          cy="48"
          r={radius}
          fill="none"
          stroke="rgba(255,255,255,0.2)"
          strokeWidth="8"
        />
        <circle
          cx="48"
          cy="48"
          r={radius}
          fill="none"
          stroke={isNegative ? '#FFEDE5' : '#A8EEF6'}
          strokeWidth="8"
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={dashOffset}
          style={{ transition: 'stroke-dashoffset 700ms cubic-bezier(0.22, 1, 0.36, 1)' }}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
        <span className="text-[17px] font-bold leading-none text-white tabular-nums">
          {ratePct !== null ? formatPercent(ratePct, digits) : '—'}
        </span>
        <span className="mt-1 text-[10px] font-semibold uppercase tracking-wide text-[#E9FDFF]/85">
          Rate
        </span>
      </div>
    </div>
  );
}

export function OverviewView({
  analysis,
  copy,
  onOpenCategory,
  onOpenLeaks,
  onOpenCoach,
  enhanced,
  rules,
  cashExpenses = [],
  onAssignPayee,
  onSkipPayee,
  onToggleRemember,
  onExportRules,
  onImportRules,
  onAddCashExpense,
  onRemoveCashExpense,
  surplus,
  onAskVirtualCA,
  onOpenConnectModal,
  language = 'en',
  microSpends,
  onOpenTransactions,
  statementFormats,
  dedupeStats,
  onOpenQuickSms,
}: OverviewViewProps) {
  const { totals, categories, leaks, reconciliation } = analysis;
  const displayTotalCredits = enhanced ? enhanced.adjustedTotalCredits : totals.totalCredits;
  const displayTotalSpending = enhanced ? enhanced.adjustedTotalSpending : totals.totalSpending;
  const displayTotalSaved = enhanced ? enhanced.adjustedTotalSaved : totals.totalSaved;
  const displayMonthlyIncome = enhanced ? enhanced.adjustedMonthlyIncome : totals.monthlyIncome;
  const displaySavingsRatePct = enhanced ? enhanced.adjustedSavingsRatePct : totals.savingsRatePct;
  const hasManualCash = Boolean(enhanced && enhanced.manualCashCount > 0);
  const defaultCashDate = analysis.dateTo ?? new Date().toISOString().slice(0, 10);

  const hasBalanceWarning =
    reconciliation.status === 'mismatch' || reconciliation.rowMismatchCount > 0;
  const statementKey = `${analysis.bankName}|${analysis.statementPeriod}|${analysis.transactionCount}|${reconciliation.status}|${reconciliation.reportedClosingBalance ?? ''}`;
  const [balanceToggle, setBalanceToggle] = useState<{ key: string; open: boolean } | null>(null);
  const isBalanceOpen =
    balanceToggle && balanceToggle.key === statementKey ? balanceToggle.open : hasBalanceWarning;

  const savings = useMemo(() => buildOverviewSavingsTips(analysis), [analysis]);

  // Real runway computed strictly from reported closing balance & monthly spend
  const monthlySpendAvg =
    analysis.monthsCovered > 0 ? displayTotalSpending / analysis.monthsCovered : displayTotalSpending;
  const runwayMonths =
    reconciliation.reportedClosingBalance !== null &&
    reconciliation.reportedClosingBalance > 0 &&
    monthlySpendAvg > 0
      ? reconciliation.reportedClosingBalance / monthlySpendAvg
      : null;

  const hasTurbulence =
    leaks.foodDelivery.severity !== 'ok' || leaks.subscriptions.severity !== 'ok';
  const turbulenceMonthly =
    (leaks.foodDelivery.severity !== 'ok' ? Math.round(leaks.foodDelivery.monthlyAvg * 0.5) : 0) +
    (leaks.subscriptions.severity !== 'ok' ? Math.round(leaks.subscriptions.monthlyAvg) : 0);

  let heroSubtitle: string;
  if (displayTotalCredits <= 0) {
    heroSubtitle = copy.overview.noIncomeHint;
  } else if (displayTotalSaved < 0) {
    heroSubtitle = copy.overview.shortfallHint(formatINR(Math.abs(displayTotalSaved), 'whole'));
  } else if (totals.totalSipSavings > 0) {
    heroSubtitle = copy.workspace.sipsHint(
      formatINR(totals.totalSipSavings, 'whole'),
      formatSignedINR(displayTotalSaved - totals.totalSipSavings, 'whole')
    );
  } else {
    heroSubtitle = copy.overview.savedOfIncome(
      formatINR(displayTotalSaved, 'whole'),
      formatINR(displayTotalCredits, 'whole')
    );
  }

  const displayCats = enhanced
    ? enhanced.displayCategories
    : categories.map((c) => ({
        key: c.id as string,
        total: c.total,
        totalPaise: Math.round(c.total * 100),
        count: c.count,
        sharePct: c.sharePct,
        isSmallOrPerson: c.id === 'other',
        isManualIncluded: false,
        manualTotal: 0,
        filterCategoryId: c.id as CategoryId | null,
      }));
  const maxCategoryTotal = displayCats.reduce((max, c) => Math.max(max, c.total), 0);

  const syncCopy = SYNC_HUB_COPY[language];

  return (
    <div className="overview-screen flex flex-col gap-6 text-[15px] leading-6 text-[#1E2A2B] lg:gap-7">
      {((statementFormats && statementFormats.length > 0) || onOpenQuickSms) ? (
        <div className="flex flex-wrap items-center justify-between gap-2.5 text-xs">
          <div className="flex flex-wrap items-center gap-2">
            {statementFormats?.map((fmt) => (
              <span
                key={fmt}
                className="inline-flex items-center gap-1.5 rounded-full border border-[#DCE7E7] bg-[#FFFFFF] px-3 py-1 font-semibold text-[#1B6970]"
              >
                {formatDisplayLabel(fmt)}
              </span>
            ))}
            {dedupeStats && dedupeStats.duplicatesRemoved > 0 ? (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[#E7F6EE] px-3 py-1 font-semibold text-[#176B45] tabular-nums">
                <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>
                  {dedupeStats.duplicatesRemoved} duplicate
                  {dedupeStats.duplicatesRemoved === 1 ? '' : 's'} merged
                  {dedupeStats.mergedByRrn > 0 ? ` (${dedupeStats.mergedByRrn} by RRN)` : ''}
                </span>
              </span>
            ) : null}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {onOpenQuickSms ? (
              <button
                type="button"
                onClick={onOpenQuickSms}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full border border-[#DCE7E7] bg-[#FFFFFF] px-3.5 font-semibold text-[#1E2A2B] transition-colors hover:border-[#1B6970] hover:bg-[#E8F3F4] hover:text-[#1B6970]"
              >
                <ClipboardPaste className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{syncCopy.merge.quickSmsButton}</span>
              </button>
            ) : null}
          </div>
        </div>
      ) : null}

      {/* Row 1: Single Hero Saved Card + 3-stat Cashflow Trio */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12 lg:items-stretch lg:gap-6">
        {/* Hero Saved card */}
        <section aria-labelledby="overview-hero-title" className="lg:col-span-7 flex">
          <article className="flex w-full flex-col justify-between gap-6 rounded-[24px] bg-[#1B6970] p-6 text-[#E9FDFF] shadow-[var(--shadow-hero)] sm:p-7">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Compass className="h-4 w-4 text-[#A8EEF6]" aria-hidden="true" />
                <h1
                  id="overview-hero-title"
                  className="text-[15px] font-semibold text-[#E9FDFF]"
                >
                  {copy.overview.savedThisPeriod}
                </h1>
              </div>
              {analysis.statementPeriod ? (
                <span className="inline-flex max-w-full items-center truncate rounded-full bg-[#A8EEF6] px-3 py-1 text-xs font-semibold text-[#002022]">
                  {analysis.statementPeriod}
                </span>
              ) : null}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-5">
              <div className="min-w-0 flex-1">
                <p className="text-[40px] leading-[1.08] font-bold tracking-tight text-white sm:text-[46px]">
                  <StatNumber value={displayTotalSaved} animate />
                </p>
                <div className="mt-3 flex flex-wrap items-center gap-2.5 text-xs font-medium text-[#E9FDFF]/90">
                  {displaySavingsRatePct !== null ? (
                    <span className="inline-flex items-center gap-1 rounded-full bg-white/15 px-2.5 py-1 text-[#FFFFFF] tabular-nums">
                      {displaySavingsRatePct >= 0 ? (
                        <TrendingUp className="h-3.5 w-3.5 text-[#A8EEF6]" aria-hidden="true" />
                      ) : (
                        <TrendingDown className="h-3.5 w-3.5 text-[#FFEDE5]" aria-hidden="true" />
                      )}
                      {copy.overview.rateBadge(
                        formatPercent(
                          displaySavingsRatePct,
                          Number.isInteger(displaySavingsRatePct) ? 0 : 1
                        )
                      )}
                    </span>
                  ) : null}
                  {runwayMonths !== null ? (
                    <span className="inline-flex items-center gap-1 rounded-full bg-white/15 px-2.5 py-1 text-[#FFFFFF] tabular-nums">
                      Runway: {runwayMonths.toFixed(1)} mo
                    </span>
                  ) : null}
                </div>
              </div>

              <SavingsRateRing ratePct={displaySavingsRatePct} />
            </div>

            <p className="border-t border-white/15 pt-4 text-sm leading-relaxed text-[#E9FDFF]/95 tabular-nums">
              {heroSubtitle}
            </p>
          </article>
        </section>

        {/* Cashflow Trio: Money In, Money Out, Closing Balance */}
        <section
          aria-labelledby="overview-cashflow-heading"
          className="flex flex-col gap-3.5 lg:col-span-5"
        >
          <h2 id="overview-cashflow-heading" className="sr-only">
            {copy.overview.moneyFlowHeading}
          </h2>

          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
            <Card variant="muted" padding="sm" className="flex flex-col justify-between gap-2">
              <div className="flex items-center gap-1.5 text-[#526061]">
                <ArrowDownLeft className="h-4 w-4 shrink-0 text-[#176B45]" aria-hidden="true" />
                <h3 className="text-xs font-semibold uppercase tracking-wide">
                  {copy.workspace.moneyIn}
                </h3>
              </div>
              <div className="min-w-0">
                <p className="truncate text-[22px] font-bold text-[#1E2A2B] sm:text-[24px]">
                  <StatNumber value={displayTotalCredits} />
                </p>
                {analysis.monthsCovered > 1 ? (
                  <p className="mt-0.5 text-xs text-[#526061] tabular-nums">
                    {formatINR(displayMonthlyIncome, 'whole')}
                    {copy.workspace.perMonth}
                  </p>
                ) : null}
              </div>
            </Card>

            <Card variant="muted" padding="sm" className="flex flex-col justify-between gap-2">
              <div className="flex items-center justify-between gap-1 text-[#526061]">
                <div className="flex items-center gap-1.5 min-w-0">
                  <ArrowUpRight className="h-4 w-4 shrink-0 text-[#526061]" aria-hidden="true" />
                  <h3 className="truncate text-xs font-semibold uppercase tracking-wide">
                    {copy.overview.moneyOut}
                  </h3>
                </div>
                {hasManualCash ? (
                  <span className="shrink-0 text-[10px] font-semibold text-[#1B6970]">
                    +{copy.cashExpense.manualBadge}
                  </span>
                ) : null}
              </div>
              <div className="min-w-0">
                <p className="truncate text-[22px] font-bold text-[#1E2A2B] sm:text-[24px]">
                  <StatNumber value={displayTotalSpending} />
                </p>
                {totals.totalSipSavings > 0 ? (
                  <p className="mt-0.5 text-xs text-[#526061]">{copy.workspace.spentHint}</p>
                ) : null}
              </div>
            </Card>
          </div>

          <Card variant="default" padding="md" className="flex flex-1 flex-col justify-between gap-3">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0">
                <h3 className="text-sm font-semibold text-[#1E2A2B]">
                  {copy.workspace.closingBalance}
                </h3>
                <div className="mt-1.5 flex items-center gap-1.5 text-xs font-semibold">
                  {reconciliation.status === 'matched' ? (
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-[#E7F6EE] px-2.5 py-1 text-[#176B45]">
                      <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      <span>{AUTOPILOT_ONBOARDING_COPY[language].pill.balanceVerified}</span>
                    </span>
                  ) : reconciliation.status === 'mismatch' ? (
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-[#FFEDE5] px-2.5 py-1 text-[#9B4500] tabular-nums">
                      <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      <span>
                        {copy.workspace.balanceMismatch(
                          formatINR(Math.abs(reconciliation.difference ?? 0), 'exact')
                        )}
                      </span>
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1.5 text-[#526061]">
                      <Info className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      <span>{copy.workspace.balanceUnavailable}</span>
                    </span>
                  )}
                </div>
              </div>
              <p className="shrink-0 text-[26px] leading-tight font-bold text-[#1B6970] tabular-nums">
                {reconciliation.reportedClosingBalance !== null
                  ? formatINR(reconciliation.reportedClosingBalance)
                  : '—'}
              </p>
            </div>

            <button
              type="button"
              onClick={() => setBalanceToggle({ key: statementKey, open: !isBalanceOpen })}
              aria-expanded={isBalanceOpen}
              aria-controls="overview-balance-details"
              className="inline-flex min-h-[44px] items-center gap-1 self-start text-xs font-semibold text-[#1B6970] hover:underline"
            >
              <span>
                {isBalanceOpen
                  ? copy.overview.hideBalanceDetails
                  : copy.overview.showBalanceDetails}
              </span>
              {isBalanceOpen ? (
                <ChevronUp className="h-4 w-4 shrink-0" aria-hidden="true" />
              ) : (
                <ChevronDown className="h-4 w-4 shrink-0" aria-hidden="true" />
              )}
            </button>

            {isBalanceOpen ? (
              <div
                id="overview-balance-details"
                className="border-t border-[#DCE7E7] pt-3 text-xs"
              >
                {reconciliation.status === 'unavailable' ? (
                  <p className="text-[#526061]">{copy.workspace.balanceUnavailableHint}</p>
                ) : (
                  <>
                    <dl className="divide-y divide-[#EEF6F6]">
                      <div className="flex items-center justify-between gap-4 py-1.5">
                        <dt className="text-[#526061]">
                          {copy.workspace.openingBalance}
                          {reconciliation.openingSource === 'inferred_first_row' ? (
                            <span className="ml-1">({copy.workspace.inferredLabel})</span>
                          ) : null}
                        </dt>
                        <dd className="font-semibold text-[#1E2A2B] tabular-nums">
                          {formatINR(reconciliation.openingBalance ?? 0, 'exact')}
                        </dd>
                      </div>
                      <div className="flex items-center justify-between gap-4 py-1.5">
                        <dt className="text-[#526061]">{copy.workspace.plusMoneyIn}</dt>
                        <dd className="font-semibold text-[#176B45] tabular-nums">
                          +{formatINR(totals.totalCredits, 'exact')}
                        </dd>
                      </div>
                      <div className="flex items-center justify-between gap-4 py-1.5">
                        <dt className="text-[#526061]">{copy.workspace.minusMoneyOut}</dt>
                        <dd className="font-semibold text-[#1E2A2B] tabular-nums">
                          -{formatINR(totals.totalDebits, 'exact')}
                        </dd>
                      </div>
                      <div className="flex items-center justify-between gap-4 py-1.5 font-semibold">
                        <dt className="text-[#1E2A2B]">{copy.workspace.expectedClosing}</dt>
                        <dd className="text-[#1E2A2B] tabular-nums">
                          {formatINR(reconciliation.expectedClosingBalance ?? 0, 'exact')}
                        </dd>
                      </div>
                      <div className="flex items-center justify-between gap-4 py-1.5 font-semibold">
                        <dt className="text-[#1E2A2B]">{copy.workspace.printedClosing}</dt>
                        <dd className="text-[#1E2A2B] tabular-nums">
                          {formatINR(reconciliation.reportedClosingBalance ?? 0, 'exact')}
                        </dd>
                      </div>
                      {reconciliation.status === 'mismatch' ? (
                        <div className="flex items-center justify-between gap-4 py-1.5 font-semibold text-[#9B4500]">
                          <dt>{copy.workspace.difference}</dt>
                          <dd className="tabular-nums">
                            {formatSignedINR(reconciliation.difference ?? 0, 'exact')}
                          </dd>
                        </div>
                      ) : null}
                    </dl>

                    {reconciliation.status === 'mismatch' ? (
                      <p className="mt-2.5 rounded-xl bg-[#FFEDE5] px-3 py-2 text-xs text-[#9B4500]">
                        {copy.workspace.balanceMismatchHint}
                      </p>
                    ) : null}
                    {reconciliation.rowMismatchCount > 0 ? (
                      <p className="mt-2 rounded-xl bg-[#FFEDE5] px-3 py-2 text-xs text-[#9B4500]">
                        {copy.workspace.rowJumpWarning(reconciliation.rowMismatchCount)}
                      </p>
                    ) : null}
                  </>
                )}
              </div>
            ) : null}
          </Card>
        </section>
      </div>

      {/* Friendly amber Turbulence / Leaks callout card */}
      {hasTurbulence ? (
        <Card variant="warning" padding="md">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-3">
              <div
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#FFFFFF]/80 text-[#9B4500]"
                aria-hidden="true"
              >
                <AlertTriangle className="h-5 w-5" />
              </div>
              <div className="min-w-0">
                <h2 className="text-sm font-bold text-[#9B4500]">
                  Turbulence spotted · {copy.leaks.title}
                </h2>
                <p className="mt-0.5 text-sm leading-relaxed text-[#1E2A2B] tabular-nums">
                  {[
                    leaks.foodDelivery.severity !== 'ok'
                      ? `${copy.categories.food_delivery}: ${copy.workspace.orders(leaks.foodDelivery.count)} (${formatINR(leaks.foodDelivery.total, 'whole')})`
                      : null,
                    leaks.subscriptions.severity !== 'ok'
                      ? `${copy.categories.subscriptions}: ${copy.overview.servicesCount(leaks.subscriptions.recurringMerchants.length)} (${formatINR(leaks.subscriptions.monthlyAvg, 'whole')}${copy.workspace.perMonth})`
                      : null,
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                  {turbulenceMonthly > 0
                    ? ` — ${copy.overview.savePerMonth(formatINR(turbulenceMonthly, 'whole'))}`
                    : ''}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onOpenLeaks}
              className="inline-flex min-h-[44px] shrink-0 items-center justify-center gap-1.5 rounded-full bg-[#9B4500] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#7F3800]"
            >
              <span>Review</span>
              <ChevronRight className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </Card>
      ) : null}

      {/* Micro-Spends (< ₹200) insight block inside Overview Turbulence area */}
      {microSpends ? (
        <MicroSpendsCard
          summary={microSpends}
          language={language}
          variant="overview"
          onReviewClusters={onOpenTransactions}
        />
      ) : null}

      {/* Proactive Money Saved -> Connect with CA banner */}
      {surplus && onAskVirtualCA && onOpenConnectModal ? (
        <CATriggerBanner
          surplus={surplus}
          copy={copy}
          onAskVirtualCA={onAskVirtualCA}
          onOpenConnectModal={onOpenConnectModal}
        />
      ) : null}

      {/* Row 2: Ranked Spending by Category + 3 Action Cards + Ask Coach CTA */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-start">
        <section
          aria-labelledby="overview-spending-heading"
          className="flex flex-col gap-3 lg:col-span-7"
        >
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2
              id="overview-spending-heading"
              className="text-lg font-bold text-[#1E2A2B]"
            >
              {copy.overview.spendingHeading}
            </h2>
            <span className="text-sm font-semibold text-[#526061] tabular-nums">
              {copy.overview.totalLabel(formatINR(displayTotalSpending))}
            </span>
          </div>

          <Card padding="md">
            <p className="mb-4 text-xs leading-relaxed text-[#526061]">
              {copy.workspace.whereMoneyWentSub}
            </p>

            {displayCats.length === 0 ? (
              <p className="text-sm text-[#526061]">{copy.workspace.noSpending}</p>
            ) : (
              <div className="flex flex-col gap-2">
                {displayCats.map((cat) => {
                  const isFoodLeak =
                    cat.key === 'food_delivery' && leaks.foodDelivery.severity !== 'ok';
                  const isSubLeak =
                    cat.key === 'subscriptions' && leaks.subscriptions.severity !== 'ok';
                  const isWarning = isFoodLeak || isSubLeak;

                  const Icon = isWarning
                    ? AlertTriangle
                    : cat.key === 'small_daily'
                      ? Coffee
                      : cat.key === 'friends_family'
                        ? Wallet
                        : CATEGORY_ICONS[(cat.filterCategoryId ?? 'other') as CategoryId];

                  const countText =
                    cat.key === 'food_delivery'
                      ? copy.workspace.orders(cat.count)
                      : copy.workspace.entries(cat.count);

                  const displayName =
                    cat.key === 'small_daily'
                      ? copy.extraCategories.small_daily
                      : cat.key === 'other' && enhanced
                        ? copy.extraCategories.smallAndPersonLabel(
                            formatINR(cat.total, 'whole'),
                            cat.count
                          )
                        : getDisplayCategoryLabel(cat.key, copy);

                  const subtitleParts: string[] = [];
                  if (cat.key === 'small_daily') {
                    subtitleParts.push(copy.extraCategories.small_daily_hint);
                  } else if (!(cat.key === 'other' && enhanced)) {
                    subtitleParts.push(countText);
                  }
                  if (isFoodLeak) {
                    subtitleParts.push(copy.leaks.severity[leaks.foodDelivery.severity]);
                  } else if (isSubLeak) {
                    subtitleParts.push(copy.leaks.severity[leaks.subscriptions.severity]);
                  }
                  if (cat.isManualIncluded) {
                    subtitleParts.push(copy.cashExpense.manualBadge);
                  }

                  return (
                    <CategoryBar
                      key={cat.key}
                      icon={<Icon className="h-5 w-5" aria-hidden={true} />}
                      label={displayName}
                      subtitle={subtitleParts.join(' · ') || undefined}
                      amount={cat.total}
                      sharePct={cat.sharePct}
                      barWidthPct={maxCategoryTotal > 0 ? (cat.total / maxCategoryTotal) * 100 : 0}
                      tone={isWarning ? 'warning' : 'brand'}
                      onClick={() => onOpenCategory(cat.filterCategoryId ?? 'other')}
                    />
                  );
                })}
              </div>
            )}

            {totals.totalSipSavings > 0 ? (
              <div className="mt-4 border-t border-[#DCE7E7] pt-4">
                <button
                  type="button"
                  onClick={() => onOpenCategory('savings_sip')}
                  className="flex w-full items-center justify-between gap-4 rounded-2xl bg-[#E7F6EE] p-4 text-left transition-colors hover:bg-[#D8EFE2]"
                >
                  <div className="flex min-w-0 items-start gap-3">
                    <PiggyBank
                      className="mt-0.5 h-5 w-5 shrink-0 text-[#176B45]"
                      aria-hidden="true"
                    />
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-[#176B45]">
                        {copy.workspace.sipsSeparateLabel}
                        <span className="ml-2 font-normal text-[#1E2A2B]/75 tabular-nums">
                          · {copy.workspace.entries(analysis.sipTransactions.length)}
                        </span>
                      </p>
                      <p className="mt-0.5 text-xs text-[#526061]">
                        {copy.workspace.sipsSeparateNote}
                      </p>
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-1">
                    <span className="text-sm font-bold text-[#176B45] tabular-nums">
                      {formatINR(totals.totalSipSavings)}
                    </span>
                    <ChevronRight className="h-4 w-4 text-[#176B45]" aria-hidden="true" />
                  </div>
                </button>
              </div>
            ) : null}
          </Card>
        </section>

        {/* Right column: 3 Action Cards + Ask Coach CTA */}
        <div className="flex flex-col gap-5 lg:col-span-5">
          <section aria-labelledby="overview-save-heading" className="flex flex-col gap-3">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h2
                id="overview-save-heading"
                className="text-lg font-bold text-[#1E2A2B]"
              >
                {copy.overview.waysToSaveHeading}
              </h2>
              {savings.totalMonthlySavings > 0 ? (
                <span className="text-xs font-bold text-[#176B45] tabular-nums">
                  {copy.overview.savePerMonth(formatINR(savings.totalMonthlySavings, 'whole'))}
                </span>
              ) : null}
            </div>

            {savings.tips.length === 0 ? (
              <Card variant="muted" padding="md">
                <p className="text-sm leading-relaxed text-[#526061]">
                  {copy.overview.waysToSaveEmpty}
                </p>
              </Card>
            ) : (
              <ul className="flex flex-col gap-3">
                {savings.tips.map((tip) => {
                  const { title, description } = getTipCopy(tip, copy);
                  return (
                    <li key={tip.id}>
                      <button
                        type="button"
                        onClick={() =>
                          tip.target.type === 'leaks'
                            ? onOpenLeaks()
                            : onOpenCategory(tip.target.categoryId)
                        }
                        className="flex w-full flex-col gap-1.5 rounded-[20px] border border-[#DCE7E7] bg-[#FFFFFF] p-4 text-left shadow-[var(--shadow-card)] transition-all duration-200 hover:border-[#B8CECF] hover:bg-[#EEF6F6]/60 sm:p-5"
                      >
                        <div className="flex items-start justify-between gap-3">
                          <span className="text-[15px] font-semibold text-[#1E2A2B]">
                            {title}
                          </span>
                          <span className="shrink-0 rounded-full bg-[#E7F6EE] px-2.5 py-0.5 text-xs font-bold text-[#176B45] tabular-nums">
                            {copy.overview.saveAmountShort(formatINR(tip.monthlySavings, 'whole'))}
                          </span>
                        </div>
                        <p className="text-xs leading-relaxed text-[#526061]">{description}</p>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          <button
            type="button"
            onClick={onOpenCoach}
            className="inline-flex min-h-[54px] w-full items-center justify-center gap-2.5 rounded-full bg-[#1B6970] px-6 py-3.5 text-[15px] font-semibold text-white shadow-[var(--shadow-card)] transition-all duration-200 hover:bg-[#15555B] active:bg-[#0F4045]"
          >
            <MessageCircle className="h-5 w-5 shrink-0" aria-hidden="true" />
            <span>{copy.overview.askCoach}</span>
          </button>
        </div>
      </div>

      {/* Row 3: Needs your help & manual cash expenses */}
      {enhanced &&
      rules &&
      onAssignPayee &&
      onSkipPayee &&
      onToggleRemember &&
      onExportRules &&
      onImportRules ? (
        <NeedsHelpSection
          enhanced={enhanced}
          rules={rules}
          copy={copy}
          onAssignPayee={onAssignPayee}
          onSkipPayee={onSkipPayee}
          onToggleRemember={onToggleRemember}
          onExportRules={onExportRules}
          onImportRules={onImportRules}
        />
      ) : null}

      {onAddCashExpense && onRemoveCashExpense ? (
        <CashExpenseSection
          cashExpenses={cashExpenses}
          defaultDate={defaultCashDate}
          copy={copy}
          onAdd={onAddCashExpense}
          onRemove={onRemoveCashExpense}
        />
      ) : null}
    </div>
  );
}
