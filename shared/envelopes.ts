import { formatINR } from './format.js';
import type { EnhancedSummary } from './smart-categories.js';
import type {
  EnvelopeAnalyticsContext,
  EnvelopeBudgetMap,
  EnvelopeCategoryKey,
  EnvelopeRangeFilter,
  EnvelopeSpendMap,
  GoalPlanResult,
  MonthlyEnvelopeRecord,
  StatementAnalysis,
  SurplusCategoryDelta,
  SurplusSnapshot,
} from './types.js';

export interface EnvelopeCategoryMeta {
  key: EnvelopeCategoryKey;
  color: string;
  coreFixed: boolean;
}

export const ENVELOPE_CATEGORIES: readonly EnvelopeCategoryMeta[] = [
  { key: 'housing', color: '#1B6970', coreFixed: true },
  { key: 'groceries_food', color: '#0D9488', coreFixed: true },
  { key: 'transport', color: '#2B9CA5', coreFixed: false },
  { key: 'utilities', color: '#475569', coreFixed: true },
  { key: 'shopping', color: '#C25914', coreFixed: false },
  { key: 'health', color: '#059669', coreFixed: true },
  { key: 'misc', color: '#94A3B8', coreFixed: false },
] as const;

export const ENVELOPE_CATEGORY_KEYS: readonly EnvelopeCategoryKey[] = ENVELOPE_CATEGORIES.map(
  (c) => c.key
);

export function createEmptySpendMap(): EnvelopeSpendMap {
  return {
    housing: 0,
    groceries_food: 0,
    transport: 0,
    utilities: 0,
    shopping: 0,
    health: 0,
    misc: 0,
  };
}

export function mapCategoryToEnvelope(categoryKey: string): EnvelopeCategoryKey {
  switch (categoryKey) {
    case 'housing':
    case 'rent':
      return 'housing';
    case 'groceries':
    case 'food_delivery':
    case 'dining':
    case 'snacks_chai':
      return 'groceries_food';
    case 'transport':
    case 'auto_travel':
      return 'transport';
    case 'bills':
    case 'subscriptions':
    case 'utilities':
      return 'utilities';
    case 'shopping':
      return 'shopping';
    case 'health':
      return 'health';
    case 'cash':
    case 'small_daily':
    case 'friends_family':
    case 'other':
    case 'misc':
    default:
      return 'misc';
  }
}

function roundWhole(val: number): number {
  if (!Number.isFinite(val)) return 0;
  return Math.max(0, Math.round(val));
}

function shiftMonth(year: number, month: number, deltaMonths: number): { year: number; month: number } {
  const total = year * 12 + (month - 1) + deltaMonths;
  const nextYear = Math.floor(total / 12);
  const nextMonth = (total % 12 + 12) % 12 + 1;
  return { year: nextYear, month: nextMonth };
}

function toMonthKey(year: number, month: number): string {
  return `${year}-${String(month).padStart(2, '0')}`;
}

/** Deterministic seasonal multipliers so pre-populated historical months look realistic. */
const SEASONAL_FACTOR: Record<EnvelopeCategoryKey, readonly number[]> = {
  housing: [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1],
  groceries_food: [0.96, 0.94, 1.0, 0.98, 1.02, 0.97, 0.99, 1.01, 1.04, 1.08, 1.06, 1.03],
  transport: [0.95, 0.92, 1.02, 1.05, 1.1, 0.94, 0.9, 0.96, 1.0, 1.08, 1.04, 1.12],
  utilities: [0.94, 0.9, 0.98, 1.12, 1.18, 1.14, 1.02, 1.0, 0.98, 0.96, 0.92, 0.95],
  shopping: [0.85, 0.8, 0.92, 0.88, 0.96, 0.9, 0.86, 0.95, 1.02, 1.28, 1.22, 1.18],
  health: [0.9, 0.85, 1.0, 0.95, 1.15, 0.9, 1.08, 1.12, 0.92, 0.95, 0.88, 1.0],
  misc: [0.92, 0.88, 1.0, 0.94, 1.04, 0.96, 0.92, 1.0, 1.06, 1.14, 1.1, 1.15],
};

function computeBaselineShares(income: number): EnvelopeSpendMap {
  const safeIncome = Math.max(25000, income);
  return {
    housing: roundWhole(safeIncome * 0.28),
    groceries_food: roundWhole(safeIncome * 0.16),
    transport: roundWhole(safeIncome * 0.06),
    utilities: roundWhole(safeIncome * 0.06),
    shopping: roundWhole(safeIncome * 0.08),
    health: roundWhole(safeIncome * 0.04),
    misc: roundWhole(safeIncome * 0.05),
  };
}

/**
 * Generates an Actual Budget–style 12-month envelope history & budget map
 * synced with the user's real statement totals and income override.
 */
export function buildInitialEnvelopeData(
  analysis: StatementAnalysis,
  enhanced?: EnhancedSummary,
  incomeOverride?: number | null
): { budgets: EnvelopeBudgetMap; history: MonthlyEnvelopeRecord[] } {
  const baseMonthlyIncome =
    incomeOverride !== null && incomeOverride !== undefined && incomeOverride > 0
      ? incomeOverride
      : enhanced
        ? enhanced.adjustedMonthlyIncome
        : analysis.totals.monthlyIncome;
  const fallbackIncome = Math.max(baseMonthlyIncome, analysis.totals.monthlySpending * 1.15, 35000);
  const anchorIncome = roundWhole(baseMonthlyIncome > 0 ? baseMonthlyIncome : fallbackIncome);

  // Aggregate real statement transactions by YYYY-MM
  const realMonths = new Map<string, { income: number; spentByCategory: EnvelopeSpendMap }>();
  const excludedIds = enhanced?.excludedTxIds;

  for (const tx of analysis.transactions) {
    if (excludedIds?.has(tx.id)) continue;
    if (!/^\d{4}-\d{2}/.test(tx.date)) continue;
    const mk = tx.date.slice(0, 7);
    const entry = realMonths.get(mk) ?? {
      income: 0,
      spentByCategory: createEmptySpendMap(),
    };
    if (tx.credit > 0 && !tx.isSip) {
      entry.income += tx.credit;
    }
    if (tx.debit > 0 && !tx.isSip) {
      const displayCat = enhanced?.txDisplayCategory[tx.id] ?? tx.category;
      const envKey = mapCategoryToEnvelope(displayCat);
      entry.spentByCategory[envKey] += tx.debit;
    }
    realMonths.set(mk, entry);
  }

  // Round real month buckets
  for (const entry of realMonths.values()) {
    entry.income = roundWhole(entry.income);
    for (const key of ENVELOPE_CATEGORY_KEYS) {
      entry.spentByCategory[key] = roundWhole(entry.spentByCategory[key]);
    }
  }

  const realKeys = [...realMonths.keys()].sort();
  let endYear = new Date().getFullYear();
  let endMonth = new Date().getMonth() + 1;
  if (realKeys.length > 0) {
    const last = realKeys[realKeys.length - 1]!;
    const [y, m] = last.split('-').map(Number);
    if (y && m) {
      endYear = y;
      endMonth = m;
    }
  }

  // Average real category spend across statement months to seed realistic historical months
  const avgRealSpend = createEmptySpendMap();
  if (realKeys.length > 0) {
    for (const key of ENVELOPE_CATEGORY_KEYS) {
      const sum = realKeys.reduce((acc, mk) => acc + (realMonths.get(mk)?.spentByCategory[key] ?? 0), 0);
      avgRealSpend[key] = roundWhole(sum / realKeys.length);
    }
  }

  const baselineShares = computeBaselineShares(anchorIncome);
  const seedSpend = createEmptySpendMap();
  for (const key of ENVELOPE_CATEGORY_KEYS) {
    seedSpend[key] = avgRealSpend[key] > 0 ? avgRealSpend[key] : baselineShares[key];
  }

  // Build 12-month timeline ending on endYear-endMonth
  const history: MonthlyEnvelopeRecord[] = [];
  for (let offset = -11; offset <= 0; offset += 1) {
    const { year, month } = shiftMonth(endYear, endMonth, offset);
    const monthKey = toMonthKey(year, month);
    const real = realMonths.get(monthKey);

    if (real) {
      history.push({
        monthKey,
        year,
        month,
        income: real.income > 0 ? real.income : anchorIncome,
        spentByCategory: { ...real.spentByCategory },
        source: 'statement',
      });
    } else {
      const idx = month - 1;
      const spent = createEmptySpendMap();
      for (const key of ENVELOPE_CATEGORY_KEYS) {
        const factor = SEASONAL_FACTOR[key][idx] ?? 1;
        // Slight deterministic drift so bars are organically varied without randomness
        const ripple = key === 'housing' ? 1 : 0.96 + ((offset + 12) % 3) * 0.03;
        spent[key] = roundWhole(seedSpend[key] * factor * ripple);
      }
      history.push({
        monthKey,
        year,
        month,
        income: anchorIncome,
        spentByCategory: spent,
        source: 'estimated',
      });
    }
  }

  // Build budgets that reflect realistic envelopes (rounded to nearest ₹100 / ₹500)
  const budgets = createEmptySpendMap();
  for (const key of ENVELOPE_CATEGORY_KEYS) {
    const reference = seedSpend[key];
    // Give housing/utilities tight realistic cap; discretionary gets slight headroom so users see both under/over states
    const buffer = key === 'housing' || key === 'utilities' ? 1.0 : key === 'shopping' ? 0.92 : 1.08;
    const raw = reference * buffer;
    const step = raw >= 5000 ? 500 : 100;
    budgets[key] = Math.max(step, Math.round(raw / step) * step);
  }

  return { budgets, history };
}

export function sumSpendMap(
  map: EnvelopeSpendMap,
  enabled?: ReadonlySet<EnvelopeCategoryKey>
): number {
  let total = 0;
  for (const key of ENVELOPE_CATEGORY_KEYS) {
    if (enabled && !enabled.has(key)) continue;
    total += map[key] ?? 0;
  }
  return roundWhole(total);
}

export function filterHistoryByRange(
  history: readonly MonthlyEnvelopeRecord[],
  range: EnvelopeRangeFilter,
  selectedMonthKey: string
): MonthlyEnvelopeRecord[] {
  if (history.length === 0) return [];
  if (range === 'this_month') {
    const match = history.find((m) => m.monthKey === selectedMonthKey);
    return [match ?? history[history.length - 1]!];
  }
  if (range === '3m') {
    return history.slice(-3);
  }
  if (range === '6m') {
    return history.slice(-6);
  }
  if (range === 'ytd') {
    const lastYear = history[history.length - 1]!.year;
    const ytd = history.filter((m) => m.year === lastYear);
    return ytd.length > 0 ? ytd : history.slice(-6);
  }
  return [...history];
}

export interface RangeMetrics {
  months: MonthlyEnvelopeRecord[];
  monthCount: number;
  totalIncome: number;
  totalBudgeted: number;
  totalSpent: number;
  monthlyAverage: number;
  budgetVariance: number; // totalBudgeted - totalSpent (>0 under budget, <0 over budget)
  netMoneySaved: number; // totalIncome - totalSpent
  categoryTotals: EnvelopeSpendMap;
  cumulativeSeries: Array<{
    monthKey: string;
    income: number;
    spent: number;
    monthlySaved: number;
    cumulativeSaved: number;
  }>;
}

export function computeRangeMetrics(
  months: readonly MonthlyEnvelopeRecord[],
  budgets: EnvelopeBudgetMap,
  enabledCategories: ReadonlySet<EnvelopeCategoryKey>
): RangeMetrics {
  const categoryTotals = createEmptySpendMap();
  let totalIncome = 0;
  let totalSpent = 0;
  let cumulativeSaved = 0;

  const perMonthBudget = sumSpendMap(budgets, enabledCategories);
  const cumulativeSeries: RangeMetrics['cumulativeSeries'] = [];

  for (const m of months) {
    const spent = sumSpendMap(m.spentByCategory, enabledCategories);
    totalIncome += m.income;
    totalSpent += spent;
    const monthlySaved = m.income - spent;
    cumulativeSaved += monthlySaved;
    cumulativeSeries.push({
      monthKey: m.monthKey,
      income: m.income,
      spent,
      monthlySaved,
      cumulativeSaved,
    });
    for (const key of ENVELOPE_CATEGORY_KEYS) {
      if (!enabledCategories.has(key)) continue;
      categoryTotals[key] += m.spentByCategory[key] ?? 0;
    }
  }

  const monthCount = Math.max(1, months.length);
  const totalBudgeted = perMonthBudget * months.length;

  return {
    months: [...months],
    monthCount: months.length,
    totalIncome: roundWhole(totalIncome),
    totalBudgeted: roundWhole(totalBudgeted),
    totalSpent: roundWhole(totalSpent),
    monthlyAverage: roundWhole(totalSpent / monthCount),
    budgetVariance: Math.round(totalBudgeted - totalSpent),
    netMoneySaved: Math.round(totalIncome - totalSpent),
    categoryTotals,
    cumulativeSeries,
  };
}

/**
 * Detects whenever a user saves money (income > actual spent and/or under-budget)
 * and identifies top 2 trimmed categories and top 2 overrun/leak categories.
 */
export function detectSurplusSnapshot(
  history: readonly MonthlyEnvelopeRecord[],
  budgets: EnvelopeBudgetMap,
  selectedMonthKey: string
): SurplusSnapshot {
  const month =
    history.find((m) => m.monthKey === selectedMonthKey) ?? history[history.length - 1];
  if (!month) {
    return {
      monthKey: selectedMonthKey,
      income: 0,
      budgetedTotal: 0,
      actualSpent: 0,
      monthlySurplus: 0,
      underBudgetSaved: 0,
      currentMonthSaved: 0,
      annualizedSurplus: 0,
      savingsRatePct: null,
      topTrimmed: [],
      topLeaks: [],
      hasSavings: false,
    };
  }

  const budgetedTotal = sumSpendMap(budgets);
  const actualSpent = sumSpendMap(month.spentByCategory);
  const monthlySurplus = Math.round(month.income - actualSpent);
  const underBudgetSaved = Math.round(budgetedTotal - actualSpent);
  const currentMonthSaved = Math.max(0, monthlySurplus);
  const annualizedSurplus = currentMonthSaved * 12;
  const savingsRatePct =
    month.income > 0 ? Math.round((monthlySurplus / month.income) * 1000) / 10 : null;

  const deltas: SurplusCategoryDelta[] = ENVELOPE_CATEGORY_KEYS.map((key) => {
    const budgeted = budgets[key] ?? 0;
    const actual = month.spentByCategory[key] ?? 0;
    return {
      key,
      budgeted,
      actual,
      variance: Math.round(budgeted - actual),
    };
  });

  const topTrimmed = deltas
    .filter((d) => d.variance > 0)
    .sort((a, b) => b.variance - a.variance)
    .slice(0, 2);

  const overBudget = deltas
    .filter((d) => d.variance < 0)
    .sort((a, b) => a.variance - b.variance)
    .slice(0, 2);

  const topLeaks =
    overBudget.length > 0
      ? overBudget
      : deltas
          .filter((d) => d.key !== 'housing' && d.actual > 0)
          .sort((a, b) => b.actual - a.actual)
          .slice(0, 2);

  return {
    monthKey: month.monthKey,
    income: month.income,
    budgetedTotal,
    actualSpent,
    monthlySurplus,
    underBudgetSaved,
    currentMonthSaved,
    annualizedSurplus,
    savingsRatePct,
    topTrimmed,
    topLeaks,
    hasSavings: currentMonthSaved > 0 || underBudgetSaved > 0,
  };
}

export function buildEnvelopeAnalyticsContext(
  metrics: RangeMetrics,
  budgets: EnvelopeBudgetMap,
  timeframeLabel: string
): EnvelopeAnalyticsContext {
  const last = metrics.months[metrics.months.length - 1];
  return {
    monthKey: last?.monthKey ?? '',
    timeframeLabel,
    totalSpent: metrics.totalSpent,
    monthlyAverageSpent: metrics.monthlyAverage,
    totalIncome: metrics.totalIncome,
    budgetedTotal: metrics.totalBudgeted,
    budgetVariance: metrics.budgetVariance,
    netMoneySaved: metrics.netMoneySaved,
    categoryTotals: { ...metrics.categoryTotals },
    budgets: { ...budgets },
  };
}

export function buildCASnapshotBriefText(params: {
  surplus: SurplusSnapshot;
  yearlyMetrics: RangeMetrics;
  goalPlan: GoalPlanResult;
  categoryLabels: Record<EnvelopeCategoryKey, string>;
}): string {
  const { surplus, yearlyMetrics, goalPlan, categoryLabels } = params;
  const lines: string[] = [
    'PaisaPilot — CA Financial Snapshot Brief',
    '========================================',
    `Selected Month: ${surplus.monthKey}`,
    `Monthly Income: ${formatINR(surplus.income, 'whole')}`,
    `Monthly Actual Spent: ${formatINR(surplus.actualSpent, 'whole')}`,
    `Monthly Budgeted Total: ${formatINR(surplus.budgetedTotal, 'whole')}`,
    `Monthly Surplus (Saved): ${formatINR(surplus.currentMonthSaved, 'whole')}`,
    `Annualized Surplus Pace: ${formatINR(surplus.annualizedSurplus, 'whole')}/yr`,
    `Savings Rate: ${surplus.savingsRatePct !== null ? `${surplus.savingsRatePct}%` : 'N/A'}`,
    '',
    'Yearly Spending Summary (12-Month View)',
    '---------------------------------------',
    `Annual Income: ${formatINR(yearlyMetrics.totalIncome, 'whole')}`,
    `Annual Spent: ${formatINR(yearlyMetrics.totalSpent, 'whole')}`,
    `Monthly Average Spend: ${formatINR(yearlyMetrics.monthlyAverage, 'whole')}`,
    `Budget Variance: ${yearlyMetrics.budgetVariance >= 0 ? 'Under by ' : 'Over by '}${formatINR(Math.abs(yearlyMetrics.budgetVariance), 'whole')}`,
    `Net Money Saved (Year): ${formatINR(yearlyMetrics.netMoneySaved, 'whole')}`,
    '',
    'Active Financial Goal',
    '---------------------',
    `Goal: ${goalPlan.goalName}`,
    `Target Amount: ${formatINR(goalPlan.goalAmount, 'whole')}`,
    `Timeline: ${goalPlan.months} months`,
    `Monthly Needed: ${formatINR(goalPlan.monthlyNeeded, 'whole')}/mo`,
    `Current Verdict: ${goalPlan.verdict}`,
    '',
    'Top Trimmed Envelopes (Under Budget)',
    '------------------------------------',
    ...(surplus.topTrimmed.length > 0
      ? surplus.topTrimmed.map(
          (t) => `- ${categoryLabels[t.key]}: saved ${formatINR(t.variance, 'whole')} vs budget`
        )
      : ['- None this month']),
    '',
    'Watch Categories (Over Budget / Top Spend)',
    '------------------------------------------',
    ...(surplus.topLeaks.length > 0
      ? surplus.topLeaks.map((l) =>
          l.variance < 0
            ? `- ${categoryLabels[l.key]}: over budget by ${formatINR(Math.abs(l.variance), 'whole')}`
            : `- ${categoryLabels[l.key]}: ${formatINR(l.actual, 'whole')} spent`
        )
      : ['- None flagged']),
    '',
    'Note: Prepared for educational planning and CA consultation prep. Formal tax filings should be reviewed and signed by a practicing ICAI-certified Chartered Accountant.',
  ];
  return lines.join('\n');
}
