import type { GoalPlanResult, StatementAnalysis } from '@shared/types';

export type GoalComfortVerdict = 'comfortable' | 'stretch' | 'too_tight';

export interface GoalComfortResult {
  avgMonthlySavings: number;
  verdict: GoalComfortVerdict | null;
  comfortPct: number | null;
  ratio: number | null;
  shortfall: number;
  buffer: number;
}

export interface GoalChartPoint {
  month: number;
  amount: number;
}

export interface GoalChartSeries {
  points: GoalChartPoint[];
  desktopTicks: number[];
  mobileTicks: number[];
  showAllDots: boolean;
}

export type GoalActionCard =
  | {
      id: 'food_delivery';
      kind: 'food_delivery';
      monthlyAmount: number;
      count: number;
      monthlyTotal: number;
    }
  | {
      id: 'subscriptions';
      kind: 'subscriptions';
      monthlyAmount: number;
      serviceCount: number;
    }
  | {
      id: 'leftover';
      kind: 'leftover';
      monthlyAmount: number;
      hasSips: boolean;
    };

/**
 * Computes comfort ring percentage (share of monthly saving needed covered by
 * real average monthly savings = SIP + leftover) and the 3-step verdict from
 * the ratio of needed saving to real monthly savings.
 */
export function computeGoalComfort(
  analysis: StatementAnalysis,
  goalPlan: GoalPlanResult
): GoalComfortResult {
  const avgMonthlySavings = Math.round(
    goalPlan.usedIncomeOverride
      ? goalPlan.totalMonthlySavedWithSip
      : analysis.totals.monthlyTotalSaved
  );

  const monthlyNeeded = goalPlan.monthlyNeeded;

  if (goalPlan.goalAmount <= 0 || monthlyNeeded <= 0) {
    return {
      avgMonthlySavings,
      verdict: null,
      comfortPct: null,
      ratio: null,
      shortfall: 0,
      buffer: Math.max(0, avgMonthlySavings),
    };
  }

  if (avgMonthlySavings <= 0) {
    return {
      avgMonthlySavings,
      verdict: 'too_tight',
      comfortPct: 0,
      ratio: null,
      shortfall: monthlyNeeded,
      buffer: 0,
    };
  }

  const ratio = monthlyNeeded / avgMonthlySavings;
  const comfortPct = Math.max(0, Math.min(100, Math.round((avgMonthlySavings / monthlyNeeded) * 100)));

  let verdict: GoalComfortVerdict;
  if (ratio <= 0.8) {
    verdict = 'comfortable';
  } else if (ratio <= 1.25) {
    verdict = 'stretch';
  } else {
    verdict = 'too_tight';
  }

  return {
    avgMonthlySavings,
    verdict,
    comfortPct,
    ratio,
    shortfall: Math.max(0, monthlyNeeded - avgMonthlySavings),
    buffer: Math.max(0, avgMonthlySavings - monthlyNeeded),
  };
}

/**
 * Builds cumulative month-by-month saving points (M0..MN) and non-overlapping
 * tick lists for desktop and mobile widths.
 */
export function buildGoalChartSeries(
  goalAmount: number,
  months: number,
  monthlyNeeded: number
): GoalChartSeries {
  const safeMonths = Math.max(1, Math.min(120, Math.round(months)));
  const safeGoal = Math.max(0, Math.round(goalAmount));
  const safeStep = Math.max(0, Math.round(monthlyNeeded));

  const points: GoalChartPoint[] = [];
  for (let m = 0; m <= safeMonths; m++) {
    const amount = m === 0 ? 0 : m === safeMonths ? safeGoal : Math.min(safeGoal, m * safeStep);
    points.push({ month: m, amount });
  }

  const desktopTicks: number[] = [];
  if (safeMonths <= 12) {
    for (let m = 0; m <= safeMonths; m++) desktopTicks.push(m);
  } else {
    const step = Math.ceil(safeMonths / 8);
    for (let m = 0; m < safeMonths; m += step) {
      if (safeMonths - m >= step * 0.45) {
        desktopTicks.push(m);
      }
    }
    desktopTicks.push(safeMonths);
  }

  let mobileTicks: number[];
  if (safeMonths <= 4) {
    mobileTicks = Array.from({ length: safeMonths + 1 }, (_, i) => i);
  } else {
    mobileTicks = [0, Math.round(safeMonths / 2), safeMonths];
  }

  return {
    points,
    desktopTicks,
    mobileTicks,
    showAllDots: safeMonths <= 20,
  };
}

/**
 * Builds up to 3 "How to get there" cards strictly from real statement values.
 * Cards with zero or missing underlying data are omitted.
 */
export function buildGoalActionCards(
  analysis: StatementAnalysis,
  goalPlan: GoalPlanResult
): GoalActionCard[] {
  const cards: GoalActionCard[] = [];
  const { foodDelivery, subscriptions } = analysis.leaks;

  if (foodDelivery.count > 0 && foodDelivery.monthlyAvg > 0) {
    const halfFood = Math.round(foodDelivery.monthlyAvg * 0.5);
    if (halfFood > 0) {
      cards.push({
        id: 'food_delivery',
        kind: 'food_delivery',
        monthlyAmount: halfFood,
        count: foodDelivery.count,
        monthlyTotal: Math.round(foodDelivery.monthlyAvg),
      });
    }
  }

  if (subscriptions.count > 0 && subscriptions.monthlyAvg > 0) {
    const subMonthly = Math.round(subscriptions.monthlyAvg);
    if (subMonthly > 0) {
      cards.push({
        id: 'subscriptions',
        kind: 'subscriptions',
        monthlyAmount: subMonthly,
        serviceCount: Math.max(1, subscriptions.recurringMerchants.length),
      });
    }
  }

  const rawLeftover = goalPlan.usedIncomeOverride
    ? goalPlan.availableMonthlySurplus
    : analysis.totals.monthlyCashSurplus;
  const leftoverMonthly = Math.round(rawLeftover);
  if (leftoverMonthly > 0) {
    cards.push({
      id: 'leftover',
      kind: 'leftover',
      monthlyAmount: leftoverMonthly,
      hasSips: analysis.totals.monthlySipSavings > 0,
    });
  }

  return cards.slice(0, 3);
}
