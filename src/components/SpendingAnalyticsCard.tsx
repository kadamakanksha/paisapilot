import { useMemo, useState } from 'react';
import {
  BarChart3,
  PieChart,
  Plus,
  SlidersHorizontal,
  TrendingUp,
  X,
} from 'lucide-react';
import {
  ENVELOPE_CATEGORIES,
  ENVELOPE_CATEGORY_KEYS,
  computeRangeMetrics,
  filterHistoryByRange,
  sumSpendMap,
} from '@shared/envelopes';
import { formatINR, formatPercent } from '@shared/format';
import { formatMonthCompact, formatMonthShort } from '@shared/trends';
import type {
  EnvelopeBudgetMap,
  EnvelopeCategoryKey,
  EnvelopeChartType,
  EnvelopeRangeFilter,
  EnvelopeTimeframe,
  MonthlyEnvelopeRecord,
} from '@shared/types';
import type { CopyDictionary } from '@src/lib/i18n';

interface SpendingAnalyticsCardProps {
  history: readonly MonthlyEnvelopeRecord[];
  budgets: EnvelopeBudgetMap;
  selectedMonthKey: string;
  onSelectMonth: (monthKey: string) => void;
  onUpdateBudget: (category: EnvelopeCategoryKey, amount: number) => void;
  onUpdateActual: (monthKey: string, category: EnvelopeCategoryKey, amount: number) => void;
  onQuickLogExpense: (monthKey: string, category: EnvelopeCategoryKey, amount: number) => void;
  copy: CopyDictionary;
}

const RANGE_OPTIONS: readonly EnvelopeRangeFilter[] = [
  'this_month',
  '3m',
  '6m',
  'ytd',
  'full_year',
] as const;

const CHART_OPTIONS: readonly EnvelopeChartType[] = [
  'stacked_bar',
  'donut',
  'cashflow',
] as const;

export function SpendingAnalyticsCard({
  history,
  budgets,
  selectedMonthKey,
  onSelectMonth,
  onUpdateBudget,
  onUpdateActual,
  onQuickLogExpense,
  copy,
}: SpendingAnalyticsCardProps) {
  const [timeframe, setTimeframe] = useState<EnvelopeTimeframe>('yearly');
  const [range, setRange] = useState<EnvelopeRangeFilter>('full_year');
  const [chartType, setChartType] = useState<EnvelopeChartType>('stacked_bar');
  const [disabledCategories, setDisabledCategories] = useState<ReadonlySet<EnvelopeCategoryKey>>(
    () => new Set()
  );
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [quickCategory, setQuickCategory] = useState<EnvelopeCategoryKey>('groceries_food');
  const [quickAmount, setQuickAmount] = useState('');
  const [hoveredSlice, setHoveredSlice] = useState<EnvelopeCategoryKey | null>(null);

  const enabledCategories = useMemo(() => {
    const next = new Set<EnvelopeCategoryKey>();
    for (const key of ENVELOPE_CATEGORY_KEYS) {
      if (!disabledCategories.has(key)) {
        next.add(key);
      }
    }
    return next;
  }, [disabledCategories]);

  const effectiveRange: EnvelopeRangeFilter = timeframe === 'monthly' ? 'this_month' : range;

  const filteredMonths = useMemo(
    () => filterHistoryByRange(history, effectiveRange, selectedMonthKey),
    [history, effectiveRange, selectedMonthKey]
  );

  const metrics = useMemo(
    () => computeRangeMetrics(filteredMonths, budgets, enabledCategories),
    [filteredMonths, budgets, enabledCategories]
  );

  const activeMonth =
    history.find((m) => m.monthKey === selectedMonthKey) ?? history[history.length - 1];

  function handleTimeframeChange(next: EnvelopeTimeframe) {
    setTimeframe(next);
    if (next === 'monthly') {
      setRange('this_month');
    } else if (range === 'this_month') {
      setRange('full_year');
    }
  }

  function handleRangeChange(next: EnvelopeRangeFilter) {
    setRange(next);
    if (next === 'this_month') {
      setTimeframe('monthly');
    } else {
      setTimeframe('yearly');
    }
  }

  function toggleCategory(key: EnvelopeCategoryKey) {
    setDisabledCategories((prev) => {
      const next = new Set(prev);
      if (next.has(key)) {
        next.delete(key);
      } else {
        next.add(key);
      }
      return next;
    });
  }

  function handleQuickLogSubmit() {
    if (!activeMonth) return;
    const cleaned = Number(quickAmount.replace(/[^0-9.]/g, ''));
    if (!Number.isFinite(cleaned) || cleaned <= 0) return;
    onQuickLogExpense(activeMonth.monthKey, quickCategory, Math.round(cleaned));
    setQuickAmount('');
  }

  if (history.length === 0 || !activeMonth) {
    return null;
  }

  const isSingleMonth = filteredMonths.length === 1;
  const activeMonthSpent = sumSpendMap(activeMonth.spentByCategory, enabledCategories);
  const weeklyPace = Math.round(activeMonthSpent / 4);
  const activeMonthBudget = sumSpendMap(budgets, enabledCategories);

  const varianceIsPositive = metrics.budgetVariance > 0;
  const varianceIsNegative = metrics.budgetVariance < 0;
  const varianceText = varianceIsPositive
    ? copy.spendingAnalytics.underBudget(formatINR(metrics.budgetVariance, 'whole'))
    : varianceIsNegative
      ? copy.spendingAnalytics.overBudget(formatINR(Math.abs(metrics.budgetVariance), 'whole'))
      : copy.spendingAnalytics.onBudget;

  return (
    <section
      aria-labelledby="envelope-analytics-title"
      className="overview-screen rounded-[16px] border border-[#A9B4B5] bg-white p-4 sm:p-6"
    >
      {/* Header row + Timeframe toggle + Edit Envelopes trigger */}
      <div className="flex flex-col gap-4 border-b border-[#E1EAEB] pb-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h2
              id="envelope-analytics-title"
              className="text-[18px] font-semibold leading-relaxed text-[#2A3435] sm:text-[20px]"
            >
              {copy.spendingAnalytics.title}
            </h2>
            <span className="inline-flex items-center rounded-full bg-[#EEF5F5] px-2.5 py-0.5 text-[11px] font-semibold text-[#005B62]">
              {activeMonth.source === 'statement'
                ? copy.spendingAnalytics.sourceStatement
                : copy.spendingAnalytics.sourceEstimated}
            </span>
          </div>
          <p className="mt-0.5 text-[14px] leading-relaxed text-[#566162]">
            {copy.spendingAnalytics.subtitle}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          {/* Monthly / Yearly Toggle */}
          <div
            role="group"
            aria-label={copy.spendingAnalytics.title}
            className="inline-flex rounded-full border border-[#A9B4B5]/70 bg-[#EEF5F5] p-0.5"
          >
            <button
              type="button"
              onClick={() => handleTimeframeChange('monthly')}
              aria-pressed={timeframe === 'monthly'}
              className={`min-h-[44px] rounded-full px-3.5 text-[13px] font-semibold whitespace-nowrap transition-colors md:min-h-[34px] ${
                timeframe === 'monthly'
                  ? 'bg-[#1B6970] text-white'
                  : 'text-[#566162] hover:text-[#2A3435]'
              }`}
            >
              {copy.spendingAnalytics.monthlyView}
            </button>
            <button
              type="button"
              onClick={() => handleTimeframeChange('yearly')}
              aria-pressed={timeframe === 'yearly'}
              className={`min-h-[44px] rounded-full px-3.5 text-[13px] font-semibold whitespace-nowrap transition-colors md:min-h-[34px] ${
                timeframe === 'yearly'
                  ? 'bg-[#1B6970] text-white'
                  : 'text-[#566162] hover:text-[#2A3435]'
              }`}
            >
              {copy.spendingAnalytics.yearlyView}
            </button>
          </div>

          <button
            type="button"
            onClick={() => setIsModalOpen(true)}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full border border-[#1B6970] bg-white px-3.5 text-[13px] font-semibold text-[#1B6970] whitespace-nowrap transition-colors hover:bg-[#EEF5F5] md:min-h-[38px]"
          >
            <SlidersHorizontal className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>{copy.spendingAnalytics.editEnvelopesButton}</span>
          </button>
        </div>
      </div>

      {/* Controls row: Range chips + Month selector + Chart switcher */}
      <div className="mt-4 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-2">
          {RANGE_OPTIONS.map((opt) => {
            const active = effectiveRange === opt;
            return (
              <button
                key={opt}
                type="button"
                onClick={() => handleRangeChange(opt)}
                aria-pressed={active}
                className={`min-h-[44px] rounded-full border px-3 text-[12px] font-semibold whitespace-nowrap transition-colors md:min-h-[32px] ${
                  active
                    ? 'border-[#1B6970] bg-[#A8EEF6] text-[#005B62]'
                    : 'border-[#E1EAEB] bg-white text-[#566162] hover:border-[#A9B4B5] hover:text-[#2A3435]'
                }`}
              >
                {copy.spendingAnalytics.ranges[opt]}
              </button>
            );
          })}

          <label className="ml-1 inline-flex items-center gap-1.5 text-[12px] font-medium text-[#566162]">
            <span>{copy.spendingAnalytics.selectMonth}:</span>
            <select
              value={activeMonth.monthKey}
              onChange={(e) => onSelectMonth(e.target.value)}
              className="min-h-[44px] rounded-lg border border-[#A9B4B5]/80 bg-[#EEF5F5] px-2.5 text-base font-semibold text-[#2A3435] focus:border-[#1B6970] focus:bg-white focus:outline-none md:min-h-[32px] md:px-2 md:text-[12px]"
            >
              {history.map((m) => (
                <option key={m.monthKey} value={m.monthKey}>
                  {formatMonthShort(m.year, m.month)}
                </option>
              ))}
            </select>
          </label>
        </div>

        {/* Multi-chart switcher */}
        <div
          role="tablist"
          aria-label="Chart type"
          className="inline-flex flex-wrap items-center gap-1 rounded-xl border border-[#E1EAEB] bg-[#F8FAFC] p-1 self-start lg:self-auto"
        >
          {CHART_OPTIONS.map((opt) => {
            const active = chartType === opt;
            const Icon =
              opt === 'stacked_bar'
                ? BarChart3
                : opt === 'donut'
                  ? PieChart
                  : TrendingUp;
            return (
              <button
                key={opt}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setChartType(opt)}
                className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-lg px-2.5 text-[12px] font-semibold whitespace-nowrap transition-colors md:min-h-[32px] ${
                  active
                    ? 'bg-white text-[#1B6970] shadow-xs ring-1 ring-[#A9B4B5]/50'
                    : 'text-[#566162] hover:text-[#2A3435]'
                }`}
              >
                <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>{copy.spendingAnalytics.charts[opt]}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Category filter chips */}
      <div className="mt-3 flex flex-wrap items-center gap-1.5">
        <span className="mr-1 text-[12px] font-medium text-[#566162]">
          {copy.spendingAnalytics.filterCategoriesHint}
        </span>
        {ENVELOPE_CATEGORIES.map((cat) => {
          const isOn = enabledCategories.has(cat.key);
          return (
            <button
              key={cat.key}
              type="button"
              onClick={() => toggleCategory(cat.key)}
              aria-pressed={isOn}
              className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-full border px-3 text-[12px] font-medium leading-relaxed transition-all md:min-h-[28px] md:px-2.5 ${
                isOn
                  ? 'border-[#A9B4B5]/70 bg-white text-[#2A3435]'
                  : 'border-dashed border-[#cbd5e1] bg-slate-50 text-slate-400 line-through'
              }`}
            >
              <span
                className="h-2.5 w-2.5 shrink-0 rounded-full"
                style={{ backgroundColor: isOn ? cat.color : '#cbd5e1' }}
                aria-hidden="true"
              />
              <span>{copy.spendingAnalytics.categories[cat.key]}</span>
            </button>
          );
        })}
        {disabledCategories.size > 0 ? (
          <button
            type="button"
            onClick={() => setDisabledCategories(new Set())}
            className="ml-1 text-[12px] font-semibold text-[#1B6970] underline underline-offset-2"
          >
            {copy.spendingAnalytics.showAllCategories}
          </button>
        ) : null}
      </div>

      {/* 4 KPI Summary Cards */}
      <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4 lg:gap-4">
        <article className="rounded-[12px] bg-[#EEF5F5] p-3.5 sm:p-4">
          <p className="text-[12px] font-medium leading-relaxed text-[#566162]">
            {copy.spendingAnalytics.kpiTotalSpent}
          </p>
          <p className="mt-1 text-[20px] font-bold text-[#2A3435] tabular-nums sm:text-[22px]">
            {formatINR(metrics.totalSpent, 'whole')}
          </p>
          <p className="mt-0.5 text-[12px] text-[#566162] tabular-nums">
            {copy.spendingAnalytics.budgetedLabel}: {formatINR(metrics.totalBudgeted, 'whole')}
          </p>
        </article>

        <article className="rounded-[12px] bg-[#EEF5F5] p-3.5 sm:p-4">
          <p className="text-[12px] font-medium leading-relaxed text-[#566162]">
            {copy.spendingAnalytics.kpiMonthlyAvg}
          </p>
          <p className="mt-1 text-[20px] font-bold text-[#2A3435] tabular-nums sm:text-[22px]">
            {formatINR(metrics.monthlyAverage, 'whole')}
          </p>
          <p className="mt-0.5 text-[12px] text-[#566162] tabular-nums">
            {copy.workspace.months(metrics.monthCount)}
          </p>
        </article>

        <article
          className={`rounded-[12px] p-3.5 sm:p-4 ${
            varianceIsNegative ? 'bg-[#FFDBCA]/60' : 'bg-[#EEF5F5]'
          }`}
        >
          <p className="text-[12px] font-medium leading-relaxed text-[#566162]">
            {copy.spendingAnalytics.kpiBudgetVariance}
          </p>
          <p
            className={`mt-1 text-[20px] font-bold tabular-nums sm:text-[22px] ${
              varianceIsNegative ? 'text-[#9B4500]' : 'text-[#1B6970]'
            }`}
          >
            {varianceIsPositive ? '+' : ''}
            {formatINR(metrics.budgetVariance, 'whole')}
          </p>
          <p
            className={`mt-0.5 text-[12px] font-medium ${
              varianceIsNegative ? 'text-[#9B4500]' : 'text-[#005B62]'
            }`}
          >
            {varianceText}
          </p>
        </article>

        <article className="rounded-[12px] bg-[#1B6970] p-3.5 text-white sm:p-4">
          <p className="text-[12px] font-medium leading-relaxed text-[#E9FDFF]/90">
            {copy.spendingAnalytics.kpiNetSaved}
          </p>
          <p className="mt-1 text-[20px] font-bold text-white tabular-nums sm:text-[22px]">
            {formatINR(metrics.netMoneySaved, 'whole')}
          </p>
          <p className="mt-0.5 text-[12px] text-[#A8EEF6] tabular-nums">
            {metrics.totalIncome > 0
              ? formatPercent((metrics.netMoneySaved / metrics.totalIncome) * 100, 1)
              : '—'}
          </p>
        </article>
      </div>

      {/* Monthly weekly-pace strip when in single-month view */}
      {isSingleMonth ? (
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-[12px] border border-[#E1EAEB] bg-[#F8FAFC] px-4 py-3">
          <div>
            <p className="text-[13px] font-semibold text-[#2A3435]">
              {copy.spendingAnalytics.weeklyPaceTitle}
            </p>
            <p className="text-[12px] text-[#566162] tabular-nums">
              {copy.spendingAnalytics.weeklyPaceSub(formatINR(weeklyPace, 'whole'))}
            </p>
          </div>
          <div className="flex flex-1 min-w-[160px] max-w-[320px] items-center gap-1.5">
            {[1, 2, 3, 4].map((wk) => {
              const target = Math.max(1, activeMonthBudget / 4);
              const pct = Math.min(100, Math.round((weeklyPace / target) * 100));
              const isOver = weeklyPace > target;
              return (
                <div key={wk} className="flex-1">
                  <div className="h-2.5 overflow-hidden rounded-full bg-[#E1EAEB]">
                    <div
                      className={`h-full rounded-full ${
                        isOver ? 'bg-[#9B4500]' : 'bg-[#1B6970]'
                      }`}
                      style={{ width: `${Math.max(8, pct)}%` }}
                    />
                  </div>
                  <p className="mt-1 text-center text-[11px] font-medium text-[#566162]">
                    W{wk}
                  </p>
                </div>
              );
            })}
          </div>
        </div>
      ) : null}

      {/* Main Chart Surface */}
      <div className="mt-5 rounded-[14px] border border-[#E1EAEB] bg-[#FBFDFF] p-3.5 sm:p-5">
        {enabledCategories.size === 0 ? (
          <p className="py-10 text-center text-[14px] text-[#566162]">
            {copy.spendingAnalytics.emptyCategories}
          </p>
        ) : chartType === 'stacked_bar' ? (
          isSingleMonth ? (
            <BudgetVsActualClusteredChart
              month={activeMonth}
              budgets={budgets}
              enabledCategories={enabledCategories}
              copy={copy}
            />
          ) : (
            <StackedMonthlyBarsChart
              months={filteredMonths}
              selectedMonthKey={activeMonth.monthKey}
              enabledCategories={enabledCategories}
              onSelectMonth={onSelectMonth}
              copy={copy}
            />
          )
        ) : chartType === 'donut' ? (
          <CategoryDonutChart
            categoryTotals={metrics.categoryTotals}
            totalSpent={metrics.totalSpent}
            enabledCategories={enabledCategories}
            hoveredSlice={hoveredSlice}
            onHoverSlice={setHoveredSlice}
            copy={copy}
          />
        ) : (
          <CashFlowTrendChart series={metrics.cumulativeSeries} history={history} copy={copy} />
        )}
      </div>

      {/* Inline / Lightweight Modal: Log Expense / Adjust Envelopes */}
      {isModalOpen ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="envelope-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4 backdrop-blur-xs"
        >
          <div className="flex max-h-[88dvh] w-full max-w-xl flex-col overflow-hidden rounded-[20px] border border-[#A9B4B5] bg-white shadow-xl">
            <div className="flex items-start justify-between gap-3 border-b border-[#E1EAEB] px-5 py-4">
              <div>
                <h3
                  id="envelope-modal-title"
                  className="text-[18px] font-bold leading-relaxed text-[#2A3435]"
                >
                  {copy.spendingAnalytics.modalTitle}
                </h3>
                <p className="text-[13px] leading-relaxed text-[#566162]">
                  {copy.spendingAnalytics.modalSubtitle}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                aria-label={copy.spendingAnalytics.modalClose}
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-[#E1EAEB] text-[#566162] hover:bg-[#EEF5F5] hover:text-[#2A3435] md:h-9 md:w-9"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto px-5 py-4 space-y-5">
              {/* Quick log form */}
              <div className="rounded-[14px] bg-[#EEF5F5] p-3.5">
                <p className="text-[13px] font-semibold text-[#2A3435]">
                  {copy.spendingAnalytics.modalQuickLogTitle} ({formatMonthShort(activeMonth.year, activeMonth.month)})
                </p>
                <div className="mt-2.5 flex flex-wrap gap-2">
                  <select
                    value={quickCategory}
                    onChange={(e) => setQuickCategory(e.target.value as EnvelopeCategoryKey)}
                    className="min-h-[44px] flex-1 min-w-[140px] rounded-lg border border-[#A9B4B5]/80 bg-white px-2.5 text-base font-medium text-[#2A3435] sm:text-[13px] md:min-h-[40px]"
                  >
                    {ENVELOPE_CATEGORIES.map((cat) => (
                      <option key={cat.key} value={cat.key}>
                        {copy.spendingAnalytics.categories[cat.key]}
                      </option>
                    ))}
                  </select>
                  <input
                    type="number"
                    min={1}
                    step={50}
                    inputMode="numeric"
                    value={quickAmount}
                    onChange={(e) => setQuickAmount(e.target.value)}
                    placeholder={copy.spendingAnalytics.modalAmountPlaceholder}
                    className="min-h-[44px] w-28 rounded-lg border border-[#A9B4B5]/80 bg-white px-2.5 text-base font-medium text-[#2A3435] tabular-nums sm:text-[13px] md:min-h-[40px]"
                  />
                  <button
                    type="button"
                    onClick={handleQuickLogSubmit}
                    className="inline-flex min-h-[44px] items-center gap-1 rounded-lg bg-[#1B6970] px-3.5 text-[13px] font-semibold text-white hover:bg-[#155359] md:min-h-[40px]"
                  >
                    <Plus className="h-4 w-4" aria-hidden="true" />
                    <span>{copy.spendingAnalytics.modalAddSpend}</span>
                  </button>
                </div>
              </div>

              {/* Month selector */}
              <div className="flex items-center justify-between gap-3">
                <label
                  htmlFor="modal-month-select"
                  className="text-[13px] font-semibold text-[#2A3435]"
                >
                  {copy.spendingAnalytics.modalMonthTab}
                </label>
                <select
                  id="modal-month-select"
                  value={activeMonth.monthKey}
                  onChange={(e) => onSelectMonth(e.target.value)}
                  className="min-h-[44px] rounded-lg border border-[#A9B4B5] bg-[#EEF5F5] px-3 text-base font-semibold text-[#2A3435] sm:text-[13px] md:min-h-[36px]"
                >
                  {history.map((m) => (
                    <option key={m.monthKey} value={m.monthKey}>
                      {formatMonthShort(m.year, m.month)}
                    </option>
                  ))}
                </select>
              </div>

              {/* Envelope budget & actual table */}
              <div className="overflow-x-auto">
                <table className="w-full text-left text-[13px]">
                  <thead>
                    <tr className="border-b border-[#E1EAEB] text-[#566162]">
                      <th className="pb-2 font-semibold">{copy.transactions.colCategory}</th>
                      <th className="pb-2 text-right font-semibold">
                        {copy.spendingAnalytics.modalBudgetCol}
                      </th>
                      <th className="pb-2 text-right font-semibold">
                        {copy.spendingAnalytics.modalActualCol}
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E1EAEB]">
                    {ENVELOPE_CATEGORIES.map((cat) => (
                      <tr key={cat.key}>
                        <td className="py-2.5 pr-2">
                          <span className="inline-flex items-center gap-2 font-medium text-[#2A3435]">
                            <span
                              className="h-2.5 w-2.5 shrink-0 rounded-full"
                              style={{ backgroundColor: cat.color }}
                              aria-hidden="true"
                            />
                            <span>{copy.spendingAnalytics.categories[cat.key]}</span>
                          </span>
                        </td>
                        <td className="py-2 text-right">
                          <input
                            type="number"
                            min={0}
                            step={100}
                            inputMode="numeric"
                            value={budgets[cat.key]}
                            onChange={(e) => {
                              const v = Math.max(0, Math.round(Number(e.target.value) || 0));
                              onUpdateBudget(cat.key, v);
                            }}
                            aria-label={`${copy.spendingAnalytics.categories[cat.key]} budget`}
                            className="min-h-[44px] w-28 rounded-lg border border-[#A9B4B5]/70 bg-[#EEF5F5] px-2 text-right text-base font-medium text-[#2A3435] tabular-nums focus:border-[#1B6970] focus:bg-white focus:outline-none sm:w-24 sm:text-[13px] md:min-h-[36px]"
                          />
                        </td>
                        <td className="py-2 text-right">
                          <input
                            type="number"
                            min={0}
                            step={100}
                            inputMode="numeric"
                            value={activeMonth.spentByCategory[cat.key]}
                            onChange={(e) => {
                              const v = Math.max(0, Math.round(Number(e.target.value) || 0));
                              onUpdateActual(activeMonth.monthKey, cat.key, v);
                            }}
                            aria-label={`${copy.spendingAnalytics.categories[cat.key]} actual`}
                            className="min-h-[44px] w-28 rounded-lg border border-[#A9B4B5]/70 bg-white px-2 text-right text-base font-medium text-[#2A3435] tabular-nums focus:border-[#1B6970] focus:outline-none sm:w-24 sm:text-[13px] md:min-h-[36px]"
                          />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="flex justify-end border-t border-[#E1EAEB] bg-[#F8FAFC] px-5 py-3">
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="inline-flex min-h-[44px] items-center justify-center rounded-full bg-[#1B6970] px-6 text-[14px] font-semibold text-white hover:bg-[#155359]"
              >
                {copy.spendingAnalytics.modalSave}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </section>
  );
}

/* ---------- Chart 1a: Monthly Clustered Budgeted vs Actual Bars ---------- */
function BudgetVsActualClusteredChart({
  month,
  budgets,
  enabledCategories,
  copy,
}: {
  month: MonthlyEnvelopeRecord;
  budgets: EnvelopeBudgetMap;
  enabledCategories: ReadonlySet<EnvelopeCategoryKey>;
  copy: CopyDictionary;
}) {
  const rows = ENVELOPE_CATEGORIES.filter((c) => enabledCategories.has(c.key)).map((c) => ({
    ...c,
    budgeted: budgets[c.key] ?? 0,
    actual: month.spentByCategory[c.key] ?? 0,
  }));
  const maxVal = Math.max(1, ...rows.flatMap((r) => [r.budgeted, r.actual]));

  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2 text-[13px] text-[#566162]">
        <span className="font-semibold text-[#2A3435]">
          {formatMonthShort(month.year, month.month)} — {copy.spendingAnalytics.budgetedLabel} vs.{' '}
          {copy.spendingAnalytics.actualLabel}
        </span>
        <div className="flex items-center gap-3">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-xs bg-[#cbd5e1]" />
            {copy.spendingAnalytics.budgetedLabel}
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-xs bg-[#1B6970]" />
            {copy.spendingAnalytics.actualLabel}
          </span>
        </div>
      </div>

      <div className="space-y-3">
        {rows.map((r) => {
          const isOver = r.actual > r.budgeted;
          const bPct = Math.max(2, Math.round((r.budgeted / maxVal) * 100));
          const aPct = Math.max(2, Math.round((r.actual / maxVal) * 100));
          const diff = r.budgeted - r.actual;
          return (
            <div key={r.key} className="space-y-1">
              <div className="flex flex-wrap items-center justify-between gap-2 text-[13px]">
                <span className="font-medium text-[#2A3435]">
                  {copy.spendingAnalytics.categories[r.key]}
                </span>
                <span className="tabular-nums text-[#566162]">
                  {formatINR(r.actual, 'whole')} / {formatINR(r.budgeted, 'whole')}{' '}
                  <span
                    className={`ml-1 font-semibold ${
                      isOver ? 'text-[#9B4500]' : 'text-[#1B6970]'
                    }`}
                  >
                    ({isOver ? `+${formatINR(Math.abs(diff), 'whole')}` : `-${formatINR(diff, 'whole')}`})
                  </span>
                </span>
              </div>
              <div className="space-y-1">
                <div className="h-2.5 overflow-hidden rounded-full bg-[#EEF5F5]">
                  <div
                    className="h-full rounded-full bg-[#cbd5e1] transition-all duration-300"
                    style={{ width: `${bPct}%` }}
                  />
                </div>
                <div className="h-2.5 overflow-hidden rounded-full bg-[#EEF5F5]">
                  <div
                    className={`h-full rounded-full transition-all duration-300 ${
                      isOver ? 'bg-[#9B4500]' : ''
                    }`}
                    style={{
                      width: `${aPct}%`,
                      backgroundColor: isOver ? undefined : r.color,
                    }}
                  />
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

/* ---------- Chart 1b: Yearly Stacked Monthly Bars ---------- */
function StackedMonthlyBarsChart({
  months,
  selectedMonthKey,
  enabledCategories,
  onSelectMonth,
  copy,
}: {
  months: readonly MonthlyEnvelopeRecord[];
  selectedMonthKey: string;
  enabledCategories: ReadonlySet<EnvelopeCategoryKey>;
  onSelectMonth: (monthKey: string) => void;
  copy: CopyDictionary;
}) {
  const totals = months.map((m) => sumSpendMap(m.spentByCategory, enabledCategories));
  const maxVal = Math.max(1, ...totals);

  return (
    <div>
      <div className="overflow-x-auto pb-2">
        <div
          className="grid items-end gap-2 sm:gap-3"
          style={{
            minWidth: months.length > 6 ? `${months.length * 56}px` : '100%',
            gridTemplateColumns: `repeat(${months.length}, minmax(44px, 1fr))`,
          }}
        >
          {months.map((m, i) => {
            const total = totals[i] ?? 0;
            const isSelected = m.monthKey === selectedMonthKey;
            const totalBarH = Math.max(4, Math.round((total / maxVal) * 148));
            let yCursor = 156;
            const segments = ENVELOPE_CATEGORIES.filter(
              (c) => enabledCategories.has(c.key) && (m.spentByCategory[c.key] ?? 0) > 0
            ).map((c) => {
              const val = m.spentByCategory[c.key] ?? 0;
              const h = Math.max(1.5, (val / Math.max(1, total)) * totalBarH);
              yCursor -= h;
              return { key: c.key, y: yCursor, h, color: c.color, val };
            });

            return (
              <button
                key={m.monthKey}
                type="button"
                onClick={() => onSelectMonth(m.monthKey)}
                aria-pressed={isSelected}
                title={`${formatMonthShort(m.year, m.month)}: ${formatINR(total, 'whole')}`}
                className={`flex flex-col items-center gap-1.5 rounded-[10px] p-1.5 transition-colors ${
                  isSelected ? 'bg-[#EEF5F5] ring-2 ring-[#1B6970]' : 'hover:bg-slate-50'
                }`}
              >
                <svg viewBox="0 0 44 162" className="h-[162px] w-full max-w-[48px]" aria-hidden="true">
                  <line x1="0" y1="156" x2="44" y2="156" stroke="#cbd5e1" strokeWidth="1" />
                  {segments.map((seg) => (
                    <rect
                      key={seg.key}
                      x="6"
                      y={seg.y}
                      width="32"
                      height={seg.h}
                      fill={seg.color}
                      rx="1"
                    />
                  ))}
                </svg>
                <span className="text-[11px] font-semibold text-[#2A3435] whitespace-nowrap">
                  {formatMonthCompact(m.year, m.month)}
                </span>
                <span className="text-[10px] text-[#566162] tabular-nums">
                  {total >= 1000 ? `₹${Math.round(total / 1000)}k` : formatINR(total, 'whole')}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1.5 border-t border-[#E1EAEB] pt-3 text-[12px] text-[#566162]">
        {ENVELOPE_CATEGORIES.filter((c) => enabledCategories.has(c.key)).map((cat) => (
          <span key={cat.key} className="inline-flex items-center gap-1.5">
            <span
              className="h-2.5 w-2.5 shrink-0 rounded-xs"
              style={{ backgroundColor: cat.color }}
              aria-hidden="true"
            />
            <span>{copy.spendingAnalytics.categories[cat.key]}</span>
          </span>
        ))}
      </div>
    </div>
  );
}

/* ---------- Chart 2: Category Donut Chart ---------- */
function CategoryDonutChart({
  categoryTotals,
  totalSpent,
  enabledCategories,
  hoveredSlice,
  onHoverSlice,
  copy,
}: {
  categoryTotals: Record<EnvelopeCategoryKey, number>;
  totalSpent: number;
  enabledCategories: ReadonlySet<EnvelopeCategoryKey>;
  hoveredSlice: EnvelopeCategoryKey | null;
  onHoverSlice: (key: EnvelopeCategoryKey | null) => void;
  copy: CopyDictionary;
}) {
  const radius = 68;
  const circumference = 2 * Math.PI * radius;
  const safeTotal = Math.max(1, totalSpent);

  const slices = ENVELOPE_CATEGORIES.filter(
    (c) => enabledCategories.has(c.key) && (categoryTotals[c.key] ?? 0) > 0
  )
    .map((c) => {
      const value = categoryTotals[c.key] ?? 0;
      const pct = (value / safeTotal) * 100;
      return { ...c, value, pct };
    })
    .sort((a, b) => b.value - a.value);

  let cumulativeOffset = 0;
  const renderedSlices = slices.map((s) => {
    const dashLen = (s.value / safeTotal) * circumference;
    const dashOffset = -cumulativeOffset;
    cumulativeOffset += dashLen;
    return { ...s, dashLen, dashOffset };
  });

  const activeSlice = hoveredSlice ? slices.find((s) => s.key === hoveredSlice) : null;

  return (
    <div className="grid grid-cols-1 items-center gap-6 md:grid-cols-12">
      <div className="relative mx-auto flex h-[210px] w-[210px] items-center justify-center md:col-span-5">
        <svg viewBox="0 0 180 180" className="h-full w-full" role="img" aria-label={copy.spendingAnalytics.charts.donut}>
          <circle cx="90" cy="90" r={radius} fill="none" stroke="#E1EAEB" strokeWidth="24" />
          {renderedSlices.map((s) => {
            const isDim = hoveredSlice !== null && hoveredSlice !== s.key;
            return (
              <circle
                key={s.key}
                cx="90"
                cy="90"
                r={radius}
                fill="none"
                stroke={s.color}
                strokeWidth={hoveredSlice === s.key ? 28 : 24}
                strokeDasharray={`${s.dashLen} ${circumference}`}
                strokeDashoffset={s.dashOffset}
                transform="rotate(-90 90 90)"
                opacity={isDim ? 0.35 : 1}
                className="cursor-pointer transition-all duration-200"
                onMouseEnter={() => onHoverSlice(s.key)}
                onMouseLeave={() => onHoverSlice(null)}
              />
            );
          })}
        </svg>
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center px-4 text-center">
          <span className="text-[11px] font-medium text-[#566162]">
            {activeSlice
              ? copy.spendingAnalytics.categories[activeSlice.key]
              : copy.spendingAnalytics.donutCenterLabel}
          </span>
          <span className="mt-0.5 text-[18px] font-bold text-[#2A3435] tabular-nums">
            {formatINR(activeSlice ? activeSlice.value : totalSpent, 'whole')}
          </span>
          {activeSlice ? (
            <span className="text-[12px] font-semibold text-[#1B6970] tabular-nums">
              {formatPercent(activeSlice.pct, 1)}
            </span>
          ) : null}
        </div>
      </div>

      <ul className="divide-y divide-[#E1EAEB] md:col-span-7">
        {slices.map((s) => (
          <li
            key={s.key}
            onMouseEnter={() => onHoverSlice(s.key)}
            onMouseLeave={() => onHoverSlice(null)}
            className={`flex items-center justify-between gap-3 rounded-lg px-2 py-2.5 text-[14px] transition-colors ${
              hoveredSlice === s.key ? 'bg-[#EEF5F5]' : ''
            }`}
          >
            <div className="flex min-w-0 items-center gap-2.5">
              <span
                className="h-3 w-3 shrink-0 rounded-full"
                style={{ backgroundColor: s.color }}
                aria-hidden="true"
              />
              <span className="truncate font-medium text-[#2A3435]">
                {copy.spendingAnalytics.categories[s.key]}
              </span>
            </div>
            <div className="flex shrink-0 items-baseline gap-3 tabular-nums">
              <span className="font-semibold text-[#2A3435]">{formatINR(s.value, 'whole')}</span>
              <span className="w-11 text-right text-[12px] font-medium text-[#566162]">
                {formatPercent(s.pct, 0)}
              </span>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}

/* ---------- Chart 3: Cash Flow & Cumulative Net Savings Area/Line ---------- */
function CashFlowTrendChart({
  series,
  history,
  copy,
}: {
  series: Array<{
    monthKey: string;
    income: number;
    spent: number;
    monthlySaved: number;
    cumulativeSaved: number;
  }>;
  history: readonly MonthlyEnvelopeRecord[];
  copy: CopyDictionary;
}) {
  const width = 680;
  const height = 228;
  const padL = 62;
  const padR = 18;
  const padT = 18;
  const padB = 34;
  const plotW = width - padL - padR;
  const plotH = height - padT - padB;

  const allVals = series.flatMap((p) => [p.income, p.spent, p.cumulativeSaved, 0]);
  const maxVal = Math.max(1000, ...allVals);
  const minVal = Math.min(0, ...allVals);
  const span = Math.max(1, maxVal - minVal);

  const toX = (i: number) =>
    series.length <= 1 ? padL + plotW / 2 : padL + (i / (series.length - 1)) * plotW;
  const toY = (v: number) => padT + plotH - ((v - minVal) / span) * plotH;

  const incomePts = series.map((p, i) => `${toX(i).toFixed(1)},${toY(p.income).toFixed(1)}`).join(' ');
  const spentPts = series.map((p, i) => `${toX(i).toFixed(1)},${toY(p.spent).toFixed(1)}`).join(' ');
  const cumPts = series
    .map((p, i) => `${toX(i).toFixed(1)},${toY(p.cumulativeSaved).toFixed(1)}`)
    .join(' ');
  const zeroY = toY(0);
  const cumAreaPath =
    series.length > 0
      ? `M ${toX(0).toFixed(1)},${zeroY.toFixed(1)} ` +
        series.map((p, i) => `L ${toX(i).toFixed(1)},${toY(p.cumulativeSaved).toFixed(1)}`).join(' ') +
        ` L ${toX(series.length - 1).toFixed(1)},${zeroY.toFixed(1)} Z`
      : '';

  const yTicks = [minVal, Math.round((minVal + maxVal) / 2), maxVal];
  const monthMeta = new Map(history.map((m) => [m.monthKey, m]));

  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center gap-4 text-[12px] font-medium text-[#566162]">
        <span className="inline-flex items-center gap-1.5">
          <span className="h-0.5 w-4 rounded-full bg-[#1B6970]" />
          {copy.spendingAnalytics.incomeLabel}
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-0.5 w-4 rounded-full bg-[#9B4500]" />
          {copy.spendingAnalytics.spendingLabel}
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-4 rounded-xs bg-[#A8EEF6] ring-1 ring-[#2B9CA5]" />
          {copy.spendingAnalytics.cumulativeSavedLabel}
        </span>
      </div>

      <div className="overflow-x-auto">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="h-auto w-full min-w-[340px]"
          role="img"
          aria-label={copy.spendingAnalytics.charts.cashflow}
        >
          {yTicks.map((val, idx) => {
            const y = toY(val);
            return (
              <g key={idx}>
                <line
                  x1={padL}
                  y1={y}
                  x2={width - padR}
                  y2={y}
                  stroke="#E1EAEB"
                  strokeWidth="1"
                />
                <text
                  x={padL - 8}
                  y={y + 4}
                  textAnchor="end"
                  className="fill-[#566162] text-[11px] tabular-nums"
                >
                  {Math.abs(val) >= 100000
                    ? `₹${(val / 100000).toFixed(1)}L`
                    : Math.abs(val) >= 1000
                      ? `₹${Math.round(val / 1000)}k`
                      : `₹${val}`}
                </text>
              </g>
            );
          })}

          {cumAreaPath ? <path d={cumAreaPath} fill="#A8EEF6" fillOpacity="0.45" /> : null}
          {series.length > 1 ? (
            <>
              <polyline
                points={cumPts}
                fill="none"
                stroke="#2B9CA5"
                strokeWidth="2"
                strokeDasharray="5 3"
              />
              <polyline
                points={incomePts}
                fill="none"
                stroke="#1B6970"
                strokeWidth="2.5"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <polyline
                points={spentPts}
                fill="none"
                stroke="#9B4500"
                strokeWidth="2.5"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </>
          ) : null}

          {series.map((p, i) => {
            const m = monthMeta.get(p.monthKey);
            const showLabel = series.length <= 6 || i % 2 === 0 || i === series.length - 1;
            return (
              <g key={p.monthKey}>
                <circle cx={toX(i)} cy={toY(p.income)} r="3.5" fill="#1B6970">
                  <title>{`${p.monthKey} ${copy.spendingAnalytics.incomeLabel}: ${formatINR(p.income, 'whole')}`}</title>
                </circle>
                <circle cx={toX(i)} cy={toY(p.spent)} r="3.5" fill="#9B4500">
                  <title>{`${p.monthKey} ${copy.spendingAnalytics.spendingLabel}: ${formatINR(p.spent, 'whole')}`}</title>
                </circle>
                <circle cx={toX(i)} cy={toY(p.cumulativeSaved)} r="3" fill="#2B9CA5">
                  <title>{`${p.monthKey} ${copy.spendingAnalytics.cumulativeSavedLabel}: ${formatINR(p.cumulativeSaved, 'whole')}`}</title>
                </circle>
                {showLabel && m ? (
                  <text
                    x={toX(i)}
                    y={height - 10}
                    textAnchor="middle"
                    className="fill-[#566162] text-[11px]"
                  >
                    {formatMonthCompact(m.year, m.month)}
                  </text>
                ) : null}
              </g>
            );
          })}
        </svg>
      </div>
    </div>
  );
}
