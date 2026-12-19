import {
  mapDisplayCategoryKey,
  type EnhancedSummary,
  type ManualCashExpense,
} from './smart-categories.js';
import type { StatementAnalysis } from './types.js';

export interface TrendMonthPoint {
  monthKey: string; // YYYY-MM
  year: number;
  month: number; // 1-12
  income: number;
  spending: number;
  sipSavings: number;
  saved: number;
  categoryTotals: Record<string, number>;
  topCategories: Array<{ key: string; total: number; count: number }>;
  topMerchants: Array<{ merchant: string; total: number; count: number }>;
}

export interface TrendYearPoint {
  year: number;
  income: number;
  spending: number;
  sipSavings: number;
  saved: number;
  monthsCount: number;
}

export interface TrendsData {
  months: TrendMonthPoint[];
  monthsCovered: number;
  isYearlyEstimate: boolean;
  yearlyEstimate: {
    income: number;
    spending: number;
    sipSavings: number;
    saved: number;
    basedOnMonths: number;
  };
  years: TrendYearPoint[];
  bestSavingsMonth: { monthKey: string; year: number; month: number; saved: number } | null;
  highestSpendingMonth: { monthKey: string; year: number; month: number; spending: number } | null;
  categoryKeys: string[];
}

function fromPaise(paise: number): number {
  return Math.round(paise) / 100;
}

function toPaise(amount: number): number {
  if (!Number.isFinite(amount)) return 0;
  return Math.round(amount * 100);
}

const SHORT_MONTHS_EN = [
  'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
  'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
] as const;

export function formatMonthShort(year: number, month: number): string {
  const name = SHORT_MONTHS_EN[(month - 1) % 12] ?? String(month);
  return `${name} ${year}`;
}

export function formatMonthCompact(year: number, month: number): string {
  const name = SHORT_MONTHS_EN[(month - 1) % 12] ?? String(month);
  return `${name} '${String(year).slice(-2)}`;
}

interface MonthAccumulator {
  monthKey: string;
  year: number;
  month: number;
  incomePaise: number;
  spendingPaise: number;
  sipPaise: number;
  catMap: Map<string, { paise: number; count: number }>;
  merchantMap: Map<string, { paise: number; count: number }>;
}

/**
 * Computes Monthly & Yearly Trends strictly from real parsed statement transactions
 * (respecting net-zero exclusions, auto small daily spends, payee rules, and manual cash).
 */
export function buildTrendsData(
  analysis: StatementAnalysis,
  enhanced: EnhancedSummary,
  cashExpenses: readonly ManualCashExpense[] = []
): TrendsData {
  const map = new Map<string, MonthAccumulator>();
  const globalCategoryPaise = new Map<string, number>();

  function getOrCreate(monthKey: string): MonthAccumulator {
    let acc = map.get(monthKey);
    if (!acc) {
      const [yStr, mStr] = monthKey.split('-');
      acc = {
        monthKey,
        year: Number(yStr) || 2026,
        month: Number(mStr) || 1,
        incomePaise: 0,
        spendingPaise: 0,
        sipPaise: 0,
        catMap: new Map(),
        merchantMap: new Map(),
      };
      map.set(monthKey, acc);
    }
    return acc;
  }

  for (const tx of analysis.transactions) {
    if (enhanced.excludedTxIds.has(tx.id)) continue;
    const match = tx.date.match(/^(\d{4})-(\d{2})/);
    if (!match) continue;
    const monthKey = `${match[1]}-${match[2]}`;
    const acc = getOrCreate(monthKey);

    if (tx.creditPaise > 0) {
      acc.incomePaise += tx.creditPaise;
    }

    if (tx.debitPaise > 0) {
      if (tx.isSip) {
        acc.sipPaise += tx.debitPaise;
      } else {
        acc.spendingPaise += tx.debitPaise;
        const catKey = enhanced.txDisplayCategory[tx.id] ?? tx.category;
        const cCur = acc.catMap.get(catKey) ?? { paise: 0, count: 0 };
        cCur.paise += tx.debitPaise;
        cCur.count += 1;
        acc.catMap.set(catKey, cCur);
        globalCategoryPaise.set(catKey, (globalCategoryPaise.get(catKey) ?? 0) + tx.debitPaise);

        const mLabel = tx.merchant.trim() || 'Payment';
        const mCur = acc.merchantMap.get(mLabel) ?? { paise: 0, count: 0 };
        mCur.paise += tx.debitPaise;
        mCur.count += 1;
        acc.merchantMap.set(mLabel, mCur);
      }
    }
  }

  // Include manual cash expenses in monthly spending (never touches bank balance check)
  for (const exp of cashExpenses) {
    const amtPaise = toPaise(exp.amount);
    if (amtPaise <= 0) continue;
    const match = exp.date.match(/^(\d{4})-(\d{2})/);
    if (!match) continue;
    const monthKey = `${match[1]}-${match[2]}`;
    const acc = getOrCreate(monthKey);
    acc.spendingPaise += amtPaise;
    const catKey = mapDisplayCategoryKey(exp.category);
    const cCur = acc.catMap.get(catKey) ?? { paise: 0, count: 0 };
    cCur.paise += amtPaise;
    cCur.count += 1;
    acc.catMap.set(catKey, cCur);
    globalCategoryPaise.set(catKey, (globalCategoryPaise.get(catKey) ?? 0) + amtPaise);
  }

  const sortedAccumulators = [...map.values()].sort((a, b) =>
    a.monthKey.localeCompare(b.monthKey)
  );

  const months: TrendMonthPoint[] = sortedAccumulators.map((acc) => {
    const categoryTotals: Record<string, number> = {};
    const topCategories = [...acc.catMap.entries()]
      .map(([key, v]) => {
        categoryTotals[key] = fromPaise(v.paise);
        return { key, total: fromPaise(v.paise), count: v.count };
      })
      .sort((a, b) => b.total - a.total);

    const topMerchants = [...acc.merchantMap.entries()]
      .map(([merchant, v]) => ({ merchant, total: fromPaise(v.paise), count: v.count }))
      .sort((a, b) => b.total - a.total)
      .slice(0, 6);

    const savedPaise = acc.incomePaise - acc.spendingPaise;

    return {
      monthKey: acc.monthKey,
      year: acc.year,
      month: acc.month,
      income: fromPaise(acc.incomePaise),
      spending: fromPaise(acc.spendingPaise),
      sipSavings: fromPaise(acc.sipPaise),
      saved: fromPaise(savedPaise),
      categoryTotals,
      topCategories,
      topMerchants,
    };
  });

  const monthsCovered = months.length;
  const totalIncomePaise = sortedAccumulators.reduce((s, a) => s + a.incomePaise, 0);
  const totalSpendingPaise = sortedAccumulators.reduce((s, a) => s + a.spendingPaise, 0);
  const totalSipPaise = sortedAccumulators.reduce((s, a) => s + a.sipPaise, 0);
  const totalSavedPaise = totalIncomePaise - totalSpendingPaise;

  const divisor = Math.max(1, monthsCovered);
  const yearlyEstimate = {
    income: fromPaise((totalIncomePaise / divisor) * 12),
    spending: fromPaise((totalSpendingPaise / divisor) * 12),
    sipSavings: fromPaise((totalSipPaise / divisor) * 12),
    saved: fromPaise((totalSavedPaise / divisor) * 12),
    basedOnMonths: monthsCovered,
  };

  // Real year-by-year aggregation
  const yearMap = new Map<number, TrendYearPoint>();
  for (const m of months) {
    const cur = yearMap.get(m.year) ?? {
      year: m.year,
      income: 0,
      spending: 0,
      sipSavings: 0,
      saved: 0,
      monthsCount: 0,
    };
    cur.income = Math.round((cur.income + m.income) * 100) / 100;
    cur.spending = Math.round((cur.spending + m.spending) * 100) / 100;
    cur.sipSavings = Math.round((cur.sipSavings + m.sipSavings) * 100) / 100;
    cur.saved = Math.round((cur.saved + m.saved) * 100) / 100;
    cur.monthsCount += 1;
    yearMap.set(m.year, cur);
  }
  const years = [...yearMap.values()].sort((a, b) => a.year - b.year);

  let bestSavingsMonth: TrendsData['bestSavingsMonth'] = null;
  let highestSpendingMonth: TrendsData['highestSpendingMonth'] = null;

  for (const m of months) {
    if (!bestSavingsMonth || m.saved > bestSavingsMonth.saved) {
      bestSavingsMonth = { monthKey: m.monthKey, year: m.year, month: m.month, saved: m.saved };
    }
    if (!highestSpendingMonth || m.spending > highestSpendingMonth.spending) {
      highestSpendingMonth = {
        monthKey: m.monthKey,
        year: m.year,
        month: m.month,
        spending: m.spending,
      };
    }
  }

  const categoryKeys = [...globalCategoryPaise.entries()]
    .sort((a, b) => b[1] - a[1])
    .map(([key]) => key);

  return {
    months,
    monthsCovered,
    isYearlyEstimate: monthsCovered < 12,
    yearlyEstimate,
    years,
    bestSavingsMonth,
    highestSpendingMonth,
    categoryKeys,
  };
}
