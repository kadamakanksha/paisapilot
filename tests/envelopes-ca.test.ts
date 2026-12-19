import { describe, expect, it } from 'vitest';
import { COACH_SYSTEM_PROMPT } from '../server/coachPrompt';
import { analyzeStatement, calculateGoalPlan } from '../shared/analyze';
import {
  ENVELOPE_CATEGORY_KEYS,
  buildCASnapshotBriefText,
  buildInitialEnvelopeData,
  computeRangeMetrics,
  detectSurplusSnapshot,
  filterHistoryByRange,
} from '../shared/envelopes';
import { createDemoStatement } from '../src/lib/demo-statement';

describe('Envelope spending tracker & Virtual CA analytics', () => {
  it('generates a 12-month envelope history anchored to real statement months', () => {
    const analysis = analyzeStatement(createDemoStatement());
    const { budgets, history } = buildInitialEnvelopeData(analysis);

    expect(history).toHaveLength(12);
    expect(history.some((m) => m.source === 'statement')).toBe(true);
    expect(history.some((m) => m.source === 'estimated')).toBe(true);
    for (const key of ENVELOPE_CATEGORY_KEYS) {
      expect(budgets[key]).toBeGreaterThan(0);
    }
  });

  it('filters ranges and computes category-toggle KPI metrics accurately', () => {
    const analysis = analyzeStatement(createDemoStatement());
    const { budgets, history } = buildInitialEnvelopeData(analysis);
    const lastMonthKey = history[history.length - 1]!.monthKey;

    expect(filterHistoryByRange(history, 'this_month', lastMonthKey)).toHaveLength(1);
    expect(filterHistoryByRange(history, '3m', lastMonthKey)).toHaveLength(3);
    expect(filterHistoryByRange(history, '6m', lastMonthKey)).toHaveLength(6);
    expect(filterHistoryByRange(history, 'full_year', lastMonthKey)).toHaveLength(12);

    const allOn = new Set(ENVELOPE_CATEGORY_KEYS);
    const withoutHousing = new Set(ENVELOPE_CATEGORY_KEYS.filter((k) => k !== 'housing'));

    const fullMetrics = computeRangeMetrics(history, budgets, allOn);
    const reducedMetrics = computeRangeMetrics(history, budgets, withoutHousing);

    expect(fullMetrics.totalSpent).toBeGreaterThan(reducedMetrics.totalSpent);
    expect(fullMetrics.cumulativeSeries).toHaveLength(12);
    expect(fullMetrics.monthlyAverage).toBe(Math.round(fullMetrics.totalSpent / 12));
  });

  it('detects monthly surplus, annualized pace, and top trimmed/leak categories', () => {
    const analysis = analyzeStatement(createDemoStatement());
    const { budgets, history } = buildInitialEnvelopeData(analysis);
    const last = history[history.length - 1]!;
    const surplus = detectSurplusSnapshot(history, budgets, last.monthKey);

    expect(surplus.monthKey).toBe(last.monthKey);
    expect(surplus.monthlySurplus).toBe(Math.round(surplus.income - surplus.actualSpent));
    expect(surplus.annualizedSurplus).toBe(Math.max(0, surplus.monthlySurplus) * 12);
    expect(surplus.topTrimmed.length).toBeLessThanOrEqual(2);
    expect(surplus.topLeaks.length).toBeLessThanOrEqual(2);

    const goalPlan = calculateGoalPlan(analysis, {
      goalName: 'Emergency fund',
      goalAmount: 100000,
      months: 18,
      monthlyIncomeOverride: null,
    });
    const yearly = computeRangeMetrics(history, budgets, new Set(ENVELOPE_CATEGORY_KEYS));
    const brief = buildCASnapshotBriefText({
      surplus,
      yearlyMetrics: yearly,
      goalPlan,
      categoryLabels: {
        housing: 'Housing & Rent',
        groceries_food: 'Groceries & Food',
        transport: 'Transport',
        utilities: 'Utilities & Bills',
        shopping: 'Shopping & Lifestyle',
        health: 'Health',
        misc: 'Miscellaneous',
      },
    });

    expect(brief).toContain('CA Financial Snapshot Brief');
    expect(brief).toContain('Emergency fund');
    expect(brief).toContain('ICAI-certified');
  });

  it('includes Virtual CA 4-step framework in coach prompt while keeping existing guardrails', () => {
    expect(COACH_SYSTEM_PROMPT).toMatch(/PaisaPilot Virtual CA/i);
    expect(COACH_SYSTEM_PROMPT).toMatch(/Cash-Flow & Expense Audit/i);
    expect(COACH_SYSTEM_PROMPT).toMatch(/Safety Net Check/i);
    expect(COACH_SYSTEM_PROMPT).toMatch(/80C/);
    expect(COACH_SYSTEM_PROMPT).toMatch(/80CCD\(1B\)/);
    expect(COACH_SYSTEM_PROMPT).toMatch(/80D/);
    expect(COACH_SYSTEM_PROMPT).toMatch(/ICAI-certified CA/i);
    expect(COACH_SYSTEM_PROMPT).toMatch(
      /never guess what small or person-to-person payments were for/i
    );
    expect(COACH_SYSTEM_PROMPT).toMatch(
      /never ask the user to remember individual transactions/i
    );
  });
});
