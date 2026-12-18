import type { CategoryId, StatementAnalysis } from '@shared/types';

export type OverviewSavingsTip =
  | {
      id: 'food_delivery';
      kind: 'food_delivery';
      monthlySavings: number;
      count: number;
      total: number;
      avgOrder: number;
      monthsCovered: number;
      target: { type: 'leaks' };
    }
  | {
      id: string;
      kind: 'subscription';
      monthlySavings: number;
      merchant: string;
      serviceCount: number;
      subMonthlyTotal: number;
      yearlyEstimate: number;
      target: { type: 'leaks' };
    }
  | {
      id: 'dining' | 'shopping';
      kind: 'category';
      categoryId: Extract<CategoryId, 'dining' | 'shopping'>;
      monthlySavings: number;
      count: number;
      total: number;
      monthsCovered: number;
      target: { type: 'category'; categoryId: Extract<CategoryId, 'dining' | 'shopping'> };
    };

export interface OverviewSavingsResult {
  tips: OverviewSavingsTip[];
  totalMonthlySavings: number;
}

const MAX_TIPS = 3;
const DISCRETIONARY_CATEGORIES: ReadonlyArray<Extract<CategoryId, 'dining' | 'shopping'>> = [
  'dining',
  'shopping',
];

/**
 * Derives up to 3 concrete, verifiable savings suggestions strictly from the
 * analysed statement transactions. Never invents budgets, app usage, or pass
 * prices, and never suggests cutting essential categories or SIPs.
 */
export function buildOverviewSavingsTips(analysis: StatementAnalysis): OverviewSavingsResult {
  const months = Math.max(1, analysis.monthsCovered);
  const { foodDelivery, subscriptions } = analysis.leaks;

  const primaryCandidates: OverviewSavingsTip[] = [];
  const secondaryCandidates: OverviewSavingsTip[] = [];

  // 1. Halving repeat food delivery orders (matches existing goal-planner half-cut formula).
  if (foodDelivery.count >= 2 && foodDelivery.monthlyAvg > 0) {
    const monthlySavings = Math.round(foodDelivery.monthlyAvg * 0.5);
    if (monthlySavings >= 50) {
      primaryCandidates.push({
        id: 'food_delivery',
        kind: 'food_delivery',
        monthlySavings,
        count: foodDelivery.count,
        total: foodDelivery.total,
        avgOrder: foodDelivery.avgOrder,
        monthsCovered: months,
        target: { type: 'leaks' },
      });
    }
  }

  // 2. Reviewing the largest recurring subscription (exact monthly charge, no usage assumptions).
  const merchants = subscriptions.recurringMerchants;
  if (merchants.length > 0 && subscriptions.monthlyAvg > 0) {
    const top = merchants[0]!;
    const topMonthly = Math.round(top.total / months);
    if (topMonthly > 0) {
      primaryCandidates.push({
        id: `sub_${top.merchant.toLowerCase().replace(/[^a-z0-9]+/g, '_')}`,
        kind: 'subscription',
        monthlySavings: topMonthly,
        merchant: top.merchant,
        serviceCount: merchants.length,
        subMonthlyTotal: subscriptions.monthlyAvg,
        yearlyEstimate: topMonthly * 12,
        target: { type: 'leaks' },
      });
    }

    if (merchants.length >= 2) {
      const second = merchants[1]!;
      const secondMonthly = Math.round(second.total / months);
      if (secondMonthly >= 50) {
        secondaryCandidates.push({
          id: `sub_${second.merchant.toLowerCase().replace(/[^a-z0-9]+/g, '_')}`,
          kind: 'subscription',
          monthlySavings: secondMonthly,
          merchant: second.merchant,
          serviceCount: merchants.length,
          subMonthlyTotal: subscriptions.monthlyAvg,
          yearlyEstimate: secondMonthly * 12,
          target: { type: 'leaks' },
        });
      }
    }
  }

  // 3. Trimming 25% from repeat discretionary categories (dining / shopping) when present.
  for (const catId of DISCRETIONARY_CATEGORIES) {
    const summary = analysis.categories.find((c) => c.id === catId);
    if (!summary || summary.count < 2 || summary.monthlyAvg <= 0) continue;
    const monthlySavings = Math.round(summary.monthlyAvg * 0.25);
    if (monthlySavings >= 100) {
      primaryCandidates.push({
        id: catId,
        kind: 'category',
        categoryId: catId,
        monthlySavings,
        count: summary.count,
        total: summary.total,
        monthsCovered: months,
        target: { type: 'category', categoryId: catId },
      });
    }
  }

  const byImpactDesc = (a: OverviewSavingsTip, b: OverviewSavingsTip) =>
    b.monthlySavings - a.monthlySavings;

  const selected = [...primaryCandidates].sort(byImpactDesc).slice(0, MAX_TIPS);

  if (selected.length < MAX_TIPS && secondaryCandidates.length > 0) {
    const remaining = MAX_TIPS - selected.length;
    selected.push(...[...secondaryCandidates].sort(byImpactDesc).slice(0, remaining));
    selected.sort(byImpactDesc);
  }

  const totalMonthlySavings = selected.reduce((sum, tip) => sum + tip.monthlySavings, 0);

  return { tips: selected, totalMonthlySavings };
}
