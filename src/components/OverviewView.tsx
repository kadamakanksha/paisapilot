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
  Coffee,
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
import type { CategoryId, StatementAnalysis } from '@shared/types';
import type { CopyDictionary } from '@src/lib/i18n';
import { buildOverviewSavingsTips, type OverviewSavingsTip } from '@src/lib/overview-savings';

interface OverviewViewProps {
  analysis: StatementAnalysis;
  copy: CopyDictionary;
  onOpenCategory: (category: CategoryId) => void;
  onOpenLeaks: () => void;
  onOpenCoach: () => void;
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

export function OverviewView({
  analysis,
  copy,
  onOpenCategory,
  onOpenLeaks,
  onOpenCoach,
}: OverviewViewProps) {
  const { totals, categories, leaks, reconciliation } = analysis;
  const hasBalanceWarning =
    reconciliation.status === 'mismatch' || reconciliation.rowMismatchCount > 0;
  const statementKey = `${analysis.bankName}|${analysis.statementPeriod}|${analysis.transactionCount}|${reconciliation.status}|${reconciliation.reportedClosingBalance ?? ''}`;
  const [balanceToggle, setBalanceToggle] = useState<{ key: string; open: boolean } | null>(null);
  const isBalanceOpen =
    balanceToggle && balanceToggle.key === statementKey ? balanceToggle.open : hasBalanceWarning;

  const savings = useMemo(() => buildOverviewSavingsTips(analysis), [analysis]);

  const rateDigits =
    totals.savingsRatePct !== null && Number.isInteger(totals.savingsRatePct) ? 0 : 1;
  const heroBarWidth =
    totals.savingsRatePct !== null && totals.savingsRatePct > 0
      ? Math.max(2, Math.min(100, totals.savingsRatePct))
      : 0;

  let heroSubtitle: string;
  if (totals.totalCredits <= 0) {
    heroSubtitle = copy.overview.noIncomeHint;
  } else if (totals.totalSaved < 0) {
    heroSubtitle = copy.overview.shortfallHint(formatINR(Math.abs(totals.totalSaved), 'whole'));
  } else if (totals.totalSipSavings > 0) {
    heroSubtitle = copy.workspace.sipsHint(
      formatINR(totals.totalSipSavings, 'whole'),
      formatSignedINR(totals.netCashFlow, 'whole')
    );
  } else {
    heroSubtitle = copy.overview.savedOfIncome(
      formatINR(totals.totalSaved, 'whole'),
      formatINR(totals.totalCredits, 'whole')
    );
  }

  return (
    <div className="overview-screen flex flex-col gap-6 text-[15px] leading-6 text-[#2A3435] lg:gap-8">
      {/* Row 1: (1) Hero card + (2) Money flow */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-start lg:gap-8">
        {/* 1. Teal hero card */}
        <section aria-labelledby="overview-hero-title" className="lg:col-span-7">
          <article className="flex w-full flex-col justify-between gap-6 rounded-[20px] bg-[#1B6970] p-5 text-[#E9FDFF] sm:p-6 lg:min-h-[268px] lg:p-7">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h1
                id="overview-hero-title"
                className="text-[15px] font-semibold text-[#E9FDFF] sm:text-[16px]"
              >
                {copy.overview.savedThisPeriod}
              </h1>
              {analysis.statementPeriod ? (
                <span className="inline-flex max-w-full items-center truncate rounded-full bg-[#A8EEF6] px-3 py-1 text-[13px] font-semibold text-[#005B62]">
                  {analysis.statementPeriod}
                </span>
              ) : null}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-[32px] leading-tight font-bold tracking-tight text-white tabular-nums sm:text-[40px] lg:text-[44px]">
                {formatINR(totals.totalSaved)}
              </p>
              {totals.savingsRatePct !== null ? (
                <div className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-[#A8EEF6] px-3.5 py-1.5 text-[15px] font-semibold text-[#005B62] tabular-nums">
                  {totals.savingsRatePct >= 0 ? (
                    <TrendingUp className="h-[18px] w-[18px] shrink-0" aria-hidden="true" />
                  ) : (
                    <TrendingDown className="h-[18px] w-[18px] shrink-0" aria-hidden="true" />
                  )}
                  <span>
                    {copy.overview.rateBadge(formatPercent(totals.savingsRatePct, rateDigits))}
                  </span>
                </div>
              ) : null}
            </div>

            <div className="flex flex-col gap-2">
              {heroBarWidth > 0 ? (
                <div className="h-2 w-full overflow-hidden rounded-full bg-[#005B62]">
                  <svg
                    className="block h-full w-full"
                    viewBox="0 0 100 8"
                    preserveAspectRatio="none"
                    aria-hidden="true"
                  >
                    <rect
                      x="0"
                      y="0"
                      width={heroBarWidth}
                      height="8"
                      className="fill-[#A8EEF6]"
                    />
                  </svg>
                </div>
              ) : null}
              <p className="text-[15px] leading-6 text-[#E9FDFF] tabular-nums">{heroSubtitle}</p>
            </div>
          </article>
        </section>

        {/* 2. Money in & Money out side by side, Closing balance full width below */}
        <section
          aria-labelledby="overview-cashflow-heading"
          className="flex flex-col gap-3 lg:col-span-5"
        >
          <h2
            id="overview-cashflow-heading"
            className="text-[18px] font-semibold text-[#2A3435] lg:sr-only"
          >
            {copy.overview.moneyFlowHeading}
          </h2>

          <div className="grid grid-cols-2 items-stretch gap-3 sm:gap-4">
            <article className="flex h-full min-w-0 flex-col justify-start gap-2 rounded-[16px] bg-[#EEF5F5] p-4 sm:p-5">
              <div className="flex items-center gap-1.5 text-[#566162]">
                <ArrowDownLeft className="h-[18px] w-[18px] shrink-0 text-[#1B6970]" aria-hidden="true" />
                <h3 className="text-[15px] font-semibold">{copy.workspace.moneyIn}</h3>
              </div>
              <div className="min-w-0">
                <p className="truncate text-[20px] leading-snug font-bold text-[#2A3435] tabular-nums sm:text-[24px]">
                  {formatINR(totals.totalCredits)}
                </p>
                {analysis.monthsCovered > 1 ? (
                  <p className="mt-0.5 text-[15px] text-[#566162] tabular-nums">
                    {formatINR(totals.monthlyIncome, 'whole')}
                    {copy.workspace.perMonth}
                  </p>
                ) : null}
              </div>
            </article>

            <article className="flex h-full min-w-0 flex-col justify-start gap-2 rounded-[16px] bg-[#EEF5F5] p-4 sm:p-5">
              <div className="flex items-center gap-1.5 text-[#566162]">
                <ArrowUpRight className="h-[18px] w-[18px] shrink-0 text-[#566162]" aria-hidden="true" />
                <h3 className="text-[15px] font-semibold">{copy.overview.moneyOut}</h3>
              </div>
              <div className="min-w-0">
                <p className="truncate text-[20px] leading-snug font-bold text-[#2A3435] tabular-nums sm:text-[24px]">
                  {formatINR(totals.totalSpending)}
                </p>
                {totals.totalSipSavings > 0 ? (
                  <p className="mt-0.5 text-[15px] text-[#566162]">{copy.workspace.spentHint}</p>
                ) : null}
              </div>
            </article>

            <article className="col-span-2 flex flex-col gap-3 rounded-[16px] border border-[#A9B4B5] bg-white p-4 sm:p-5">
              <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 sm:flex-nowrap">
                <div className="min-w-0">
                  <h3 className="text-[16px] font-semibold text-[#2A3435]">
                    {copy.workspace.closingBalance}
                  </h3>
                  <p className="mt-1 flex items-center gap-1.5 text-[15px] font-medium">
                    {reconciliation.status === 'matched' ? (
                      <>
                        <CheckCircle2
                          className="h-4 w-4 shrink-0 text-[#1B6970]"
                          aria-hidden="true"
                        />
                        <span className="text-[#566162]">{copy.workspace.balanceMatched}</span>
                      </>
                    ) : reconciliation.status === 'mismatch' ? (
                      <>
                        <AlertTriangle
                          className="h-4 w-4 shrink-0 text-[#9B4500]"
                          aria-hidden="true"
                        />
                        <span className="text-[#9B4500] tabular-nums">
                          {copy.workspace.balanceMismatch(
                            formatINR(Math.abs(reconciliation.difference ?? 0), 'exact')
                          )}
                        </span>
                      </>
                    ) : (
                      <>
                        <Info className="h-4 w-4 shrink-0 text-[#566162]" aria-hidden="true" />
                        <span className="text-[#566162]">{copy.workspace.balanceUnavailable}</span>
                      </>
                    )}
                  </p>
                </div>
                <p className="shrink-0 text-[24px] leading-tight font-bold text-[#1B6970] tabular-nums sm:text-[28px]">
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
                className="inline-flex min-h-[36px] items-center gap-1 self-start text-[15px] font-medium text-[#1B6970] hover:underline"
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
                  className="border-t border-[#A9B4B5]/50 pt-3 text-[15px]"
                >
                  {reconciliation.status === 'unavailable' ? (
                    <p className="text-[#566162]">{copy.workspace.balanceUnavailableHint}</p>
                  ) : (
                    <>
                      <dl className="divide-y divide-[#E1EAEB]">
                        <div className="flex items-center justify-between gap-4 py-2">
                          <dt className="text-[#566162]">
                            {copy.workspace.openingBalance}
                            {reconciliation.openingSource === 'inferred_first_row' ? (
                              <span className="ml-1.5 text-[14px]">
                                ({copy.workspace.inferredLabel})
                              </span>
                            ) : null}
                          </dt>
                          <dd className="font-medium text-[#2A3435] tabular-nums">
                            {formatINR(reconciliation.openingBalance ?? 0, 'exact')}
                          </dd>
                        </div>
                        <div className="flex items-center justify-between gap-4 py-2">
                          <dt className="text-[#566162]">{copy.workspace.plusMoneyIn}</dt>
                          <dd className="font-medium text-[#1B6970] tabular-nums">
                            +{formatINR(totals.totalCredits, 'exact')}
                          </dd>
                        </div>
                        <div className="flex items-center justify-between gap-4 py-2">
                          <dt className="text-[#566162]">{copy.workspace.minusMoneyOut}</dt>
                          <dd className="font-medium text-[#2A3435] tabular-nums">
                            -{formatINR(totals.totalDebits, 'exact')}
                          </dd>
                        </div>
                        <div className="flex items-center justify-between gap-4 py-2 font-semibold">
                          <dt className="text-[#2A3435]">{copy.workspace.expectedClosing}</dt>
                          <dd className="text-[#2A3435] tabular-nums">
                            {formatINR(reconciliation.expectedClosingBalance ?? 0, 'exact')}
                          </dd>
                        </div>
                        <div className="flex items-center justify-between gap-4 py-2 font-semibold">
                          <dt className="text-[#2A3435]">{copy.workspace.printedClosing}</dt>
                          <dd className="text-[#2A3435] tabular-nums">
                            {formatINR(reconciliation.reportedClosingBalance ?? 0, 'exact')}
                          </dd>
                        </div>
                        {reconciliation.status === 'mismatch' ? (
                          <div className="flex items-center justify-between gap-4 py-2 font-semibold text-[#9B4500]">
                            <dt>{copy.workspace.difference}</dt>
                            <dd className="tabular-nums">
                              {formatSignedINR(reconciliation.difference ?? 0, 'exact')}
                            </dd>
                          </div>
                        ) : null}
                      </dl>

                      {reconciliation.status === 'mismatch' ? (
                        <p className="mt-3 rounded-[12px] bg-[#FFDBCA] px-3.5 py-2.5 text-[15px] text-[#331200]">
                          {copy.workspace.balanceMismatchHint}
                        </p>
                      ) : null}

                      {reconciliation.rowMismatchCount > 0 ? (
                        <p className="mt-2.5 rounded-[12px] bg-[#FFDBCA] px-3.5 py-2.5 text-[15px] text-[#331200]">
                          {copy.workspace.rowJumpWarning(reconciliation.rowMismatchCount)}
                        </p>
                      ) : null}
                    </>
                  )}
                </div>
              ) : null}
            </article>
          </div>
        </section>
      </div>

      {/* Row 2: (3) Spending by category + (4) Ways to save + (5) Ask coach */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-start lg:gap-8">
        {/* 3. Spending by category */}
        <section
          aria-labelledby="overview-spending-heading"
          className="flex flex-col gap-3 lg:col-span-7"
        >
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2
              id="overview-spending-heading"
              className="text-[18px] font-semibold text-[#2A3435] sm:text-[20px]"
            >
              {copy.overview.spendingHeading}
            </h2>
            <span className="text-[15px] font-semibold text-[#566162] tabular-nums">
              {copy.overview.totalLabel(formatINR(totals.totalSpending))}
            </span>
          </div>

          <div className="rounded-[16px] border border-[#A9B4B5] bg-white p-3 sm:p-4">
            <p className="px-2.5 pt-1 pb-2.5 text-[15px] text-[#566162] sm:px-3">
              {copy.workspace.whereMoneyWentSub}
            </p>
            {categories.length === 0 ? (
              <p className="p-2 text-[15px] text-[#566162]">{copy.workspace.noSpending}</p>
            ) : (
              <ul className="flex flex-col gap-1">
                {categories.map((cat) => {
                  const isFoodLeak =
                    cat.id === 'food_delivery' && leaks.foodDelivery.severity !== 'ok';
                  const isSubLeak =
                    cat.id === 'subscriptions' && leaks.subscriptions.severity !== 'ok';
                  const isWarning = isFoodLeak || isSubLeak;
                  const widthPct = Math.max(2, Math.min(100, cat.sharePct));
                  const Icon = isWarning ? AlertTriangle : CATEGORY_ICONS[cat.id];
                  const countText =
                    cat.id === 'food_delivery'
                      ? copy.workspace.orders(cat.count)
                      : copy.workspace.entries(cat.count);

                  return (
                    <li key={cat.id}>
                      <button
                        type="button"
                        onClick={() => onOpenCategory(cat.id)}
                        className="group flex w-full flex-col gap-2 rounded-[12px] px-2.5 py-2.5 text-left transition-colors hover:bg-[#EEF5F5]/75 sm:px-3"
                      >
                        <div className="flex items-center justify-between gap-3">
                          <div className="flex min-w-0 items-center gap-2.5">
                            <Icon
                              className={`h-5 w-5 shrink-0 ${
                                isWarning ? 'text-[#9B4500]' : 'text-[#1B6970]'
                              }`}
                              aria-hidden={true}
                            />
                            <span className="truncate text-[16px] font-medium text-[#2A3435] group-hover:text-[#1B6970]">
                              {copy.categories[cat.id]}
                            </span>
                            <span className="hidden shrink-0 text-[15px] text-[#566162] tabular-nums sm:inline">
                              · {countText}
                            </span>
                          </div>
                          <div className="flex shrink-0 items-baseline gap-2.5">
                            <span
                              className={`text-[16px] font-semibold tabular-nums ${
                                isWarning ? 'text-[#9B4500]' : 'text-[#2A3435]'
                              }`}
                            >
                              {formatINR(cat.total)}
                            </span>
                            <span className="w-10 text-right text-[15px] text-[#566162] tabular-nums">
                              {formatPercent(cat.sharePct, 0)}
                            </span>
                          </div>
                        </div>

                        <div className="h-2.5 w-full overflow-hidden rounded-full bg-[#E1EAEB]">
                          <svg
                            className="block h-full w-full"
                            viewBox="0 0 100 10"
                            preserveAspectRatio="none"
                            aria-hidden="true"
                          >
                            <rect
                              x="0"
                              y="0"
                              width={widthPct}
                              height="10"
                              className={isWarning ? 'fill-[#9B4500]' : 'fill-[#1B6970]'}
                            />
                          </svg>
                        </div>

                        {isFoodLeak ? (
                          <div className="pt-0.5">
                            <span className="inline-flex flex-wrap items-center rounded-[8px] bg-[#FFDBCA] px-2.5 py-1 text-[13px] font-semibold text-[#331200] tabular-nums">
                              {copy.leaks.severity[leaks.foodDelivery.severity]} ·{' '}
                              {copy.workspace.orders(leaks.foodDelivery.count)} ·{' '}
                              {copy.workspace.avgOrder(
                                formatINR(leaks.foodDelivery.avgOrder, 'whole')
                              )}
                            </span>
                          </div>
                        ) : isSubLeak ? (
                          <div className="pt-0.5">
                            <span className="inline-flex flex-wrap items-center rounded-[8px] bg-[#FFDBCA] px-2.5 py-1 text-[13px] font-semibold text-[#331200] tabular-nums">
                              {copy.leaks.severity[leaks.subscriptions.severity]} ·{' '}
                              {copy.overview.servicesCount(
                                leaks.subscriptions.recurringMerchants.length
                              )}{' '}
                              · {formatINR(leaks.subscriptions.monthlyAvg, 'whole')}
                              {copy.workspace.perMonth}
                            </span>
                          </div>
                        ) : null}
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}

            {totals.totalSipSavings > 0 ? (
              <div className="mt-3 border-t border-[#A9B4B5]/50 px-1 pt-3">
                <button
                  type="button"
                  onClick={() => onOpenCategory('savings_sip')}
                  className="flex w-full items-center justify-between gap-4 rounded-[12px] bg-[#EEF5F5] p-4 text-left transition-colors hover:bg-[#E1EAEB]"
                >
                  <div className="flex min-w-0 items-start gap-3">
                    <PiggyBank
                      className="mt-0.5 h-5 w-5 shrink-0 text-[#1B6970]"
                      aria-hidden="true"
                    />
                    <div className="min-w-0">
                      <p className="text-[16px] font-semibold text-[#1B6970]">
                        {copy.workspace.sipsSeparateLabel}
                        <span className="ml-2 text-[15px] font-normal text-[#566162] tabular-nums">
                          · {copy.workspace.entries(analysis.sipTransactions.length)}
                        </span>
                      </p>
                      <p className="mt-0.5 text-[15px] text-[#566162]">
                        {copy.workspace.sipsSeparateNote}
                      </p>
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-1">
                    <span className="text-[16px] font-semibold text-[#1B6970] tabular-nums">
                      {formatINR(totals.totalSipSavings)}
                    </span>
                    <ChevronRight className="h-4 w-4 text-[#1B6970]" aria-hidden="true" />
                  </div>
                </button>
              </div>
            ) : null}
          </div>
        </section>

        {/* Right column: (4) Ways to save + (5) Ask coach */}
        <div className="flex flex-col gap-6 lg:col-span-5">
          {/* 4. Up to 3 ways to save */}
          <section aria-labelledby="overview-save-heading" className="flex flex-col gap-3">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h2
                id="overview-save-heading"
                className="text-[18px] font-semibold text-[#2A3435] sm:text-[20px]"
              >
                {copy.overview.waysToSaveHeading}
              </h2>
              {savings.totalMonthlySavings > 0 ? (
                <span className="text-[15px] font-semibold text-[#1B6970] tabular-nums">
                  {copy.overview.savePerMonth(formatINR(savings.totalMonthlySavings, 'whole'))}
                </span>
              ) : null}
            </div>

            {savings.tips.length === 0 ? (
              <p className="rounded-[16px] bg-[#EEF5F5] p-5 text-[15px] leading-6 text-[#566162]">
                {copy.overview.waysToSaveEmpty}
              </p>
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
                        className="flex w-full flex-col gap-1.5 rounded-[16px] bg-[#EEF5F5] p-4 text-left transition-colors hover:bg-[#E1EAEB] sm:p-5"
                      >
                        <div className="flex items-start justify-between gap-3">
                          <span className="text-[16px] font-semibold text-[#2A3435]">{title}</span>
                          <span className="shrink-0 text-[16px] font-semibold text-[#1B6970] tabular-nums">
                            {copy.overview.saveAmountShort(formatINR(tip.monthlySavings, 'whole'))}
                          </span>
                        </div>
                        <p className="text-[15px] leading-6 text-[#566162]">{description}</p>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          {/* 5. Large rounded Ask coach button */}
          <button
            type="button"
            onClick={onOpenCoach}
            className="inline-flex min-h-[56px] w-full items-center justify-center gap-2.5 rounded-full bg-[#1B6970] px-6 py-4 text-[16px] font-semibold text-[#E9FDFF] transition-colors hover:bg-[#155359] active:scale-[0.99]"
          >
            <MessageCircle className="h-6 w-6 shrink-0" aria-hidden="true" />
            <span>{copy.overview.askCoach}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
