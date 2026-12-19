import { describe, expect, it } from 'vitest';
import { COACH_SYSTEM_PROMPT } from '../server/coachPrompt';
import { analyzeStatement, buildCoachSummary } from '../shared/analyze';
import {
  buildAnonymisedCoachSummary,
  buildEnhancedSummary,
  exportRulesJson,
  parseRulesJson,
} from '../shared/smart-categories';
import { buildTrendsData } from '../shared/trends';
import type { ExtractedStatement } from '../shared/types';
import { createDemoStatement } from '../src/lib/demo-statement';

function createSampleStatement2(): ExtractedStatement {
  // Opening ₹12,400, closing ₹28,788 (Oct–Nov 2026)
  // Includes Priya S ₹2,500 out, Rahul M ₹1,200 out + ₹1,200 in (net-zero),
  // and small UPI debits under ₹100 with no known merchant.
  return {
    bankName: 'Sample Bank 2',
    statementPeriod: '01/10/2026 to 30/11/2026',
    openingBalance: 12400,
    closingBalance: 28788,
    transactions: [
      {
        date: '2026-10-01',
        description: 'NEFT CR ACME TECHNOLOGIES SALARY OCT',
        debit: 0,
        credit: 40000,
        balance: 52400,
      },
      {
        date: '2026-10-03',
        description: 'UPI/DR/NOBROKER HOUSE RENT OCT',
        debit: 15000,
        credit: 0,
        balance: 37400,
      },
      {
        date: '2026-10-05',
        description: 'UPI/DR/112233/PRIYA S/SBIN/priya@okaxis',
        debit: 2500,
        credit: 0,
        balance: 34900,
      },
      {
        date: '2026-10-09',
        description: 'UPI/DR/223344/RAHUL M/HDFC/rahul@okhdfcbank',
        debit: 1200,
        credit: 0,
        balance: 33700,
      },
      {
        date: '2026-10-10',
        description: 'UPI/CR/223345/RAHUL M/HDFC/rahul@okhdfcbank',
        debit: 0,
        credit: 1200,
        balance: 34900,
      },
      {
        date: '2026-10-12',
        description: 'UPI/DR/334455/SHARMA CHAI/YESB/sharma@ybl',
        debit: 40,
        credit: 0,
        balance: 34860,
      },
      {
        date: '2026-10-14',
        description: 'UPI/DR/445566/RAJU AUTO/ICIC/raju@okicici',
        debit: 75,
        credit: 0,
        balance: 34785,
      },
      {
        date: '2026-10-20',
        description: 'UPI/DR/SWIGGY ORDER',
        debit: 450,
        credit: 0,
        balance: 34335,
      },
      {
        date: '2026-10-25',
        description: 'UPI/DR/DMART GROCERIES',
        debit: 2547,
        credit: 0,
        balance: 31788,
      },
      {
        date: '2026-11-05',
        description: 'NACH DB INDIAN CLEARING CORP SIP',
        debit: 3000,
        credit: 0,
        balance: 28788,
      },
    ],
  };
}

describe('Needs your help, Small daily spends, and net-zero transfers', () => {
  it('flags Priya S (₹2,500), excludes net-zero Rahul M (₹1,200), and preserves verified bank balance check', () => {
    const analysis = analyzeStatement(createSampleStatement2());
    expect(analysis.reconciliation.status).toBe('matched');
    expect(analysis.reconciliation.reportedClosingBalance).toBe(28788);

    const enhanced = buildEnhancedSummary(analysis);

    // Priya S (₹2,500) appears in top payee review list
    const priya = enhanced.pendingReviewItems.find((i) => i.payeeName.toLowerCase().includes('priya'));
    expect(priya).toBeDefined();
    expect(priya?.total).toBe(2500);
    expect(priya?.suggestedCategory).toBeDefined();

    // Rahul M (₹1,200 out and ₹1,200 in) is detected as net-zero and excluded from totals & review
    expect(enhanced.netZeroPairs).toHaveLength(1);
    expect(enhanced.netZeroPairs[0]?.amount).toBe(1200);
    expect(enhanced.pendingReviewItems.some((i) => i.payeeName.toLowerCase().includes('rahul'))).toBe(false);
    expect(enhanced.adjustedTotalCredits).toBe(40000); // ₹41,200 raw - ₹1,200 net-zero
    expect(enhanced.adjustedTotalSpending).toBe(20612); // ₹21,812 raw - ₹1,200 net-zero

    // Assigning Priya S to Friends & family updates totals immediately while bank check stays matched
    const assigned = buildEnhancedSummary(analysis, {
      payeeAssignments: { [priya!.payeeKey]: 'friends_family' },
    });
    expect(assigned.pendingReviewItems.some((i) => i.payeeKey === priya!.payeeKey)).toBe(false);
    const ffRow = assigned.displayCategories.find((c) => c.key === 'friends_family');
    expect(ffRow?.total).toBe(2500);
    expect(assigned.verifiedReconciliation.status).toBe('matched');
    expect(assigned.verifiedReconciliation.reportedClosingBalance).toBe(28788);
  });

  it('auto-categorizes UPI debits under ₹100 with no known merchant into Small daily spends without asking review', () => {
    const analysis = analyzeStatement(createSampleStatement2());
    const enhanced = buildEnhancedSummary(analysis);

    expect(enhanced.smallDailyCount).toBe(2); // ₹40 + ₹75
    expect(enhanced.smallDailyTotal).toBe(115);

    const smallRow = enhanced.displayCategories.find((c) => c.key === 'small_daily');
    expect(smallRow?.total).toBe(115);
    expect(smallRow?.count).toBe(2);

    // Neither small UPI debit appears in the "Needs your help" review list
    expect(
      enhanced.pendingReviewItems.some(
        (i) =>
          i.payeeName.toLowerCase().includes('sharma') ||
          i.payeeName.toLowerCase().includes('raju')
      )
    ).toBe(false);
  });

  it('supports JSON export and import for session-only learned rules', () => {
    const raw = exportRulesJson({ 'priya s': 'friends_family', 'milkman': 'groceries' });
    const parsed = parseRulesJson(raw);
    expect(parsed.ok).toBe(true);
    if (parsed.ok) {
      expect(parsed.rules['priya s']).toBe('friends_family');
      expect(parsed.rules['milkman']).toBe('groceries');
    }
    expect(parseRulesJson('not json').ok).toBe(false);
  });
});

describe('Trends tab calculations on Sample Statement 1 (84 entries, closing ₹18,286)', () => {
  it('produces 3 monthly points and a Yearly Estimate based on 3 months', () => {
    const analysis = analyzeStatement(createDemoStatement());
    expect(analysis.transactionCount).toBe(84);
    expect(analysis.reconciliation.status).toBe('matched');
    expect(analysis.reconciliation.reportedClosingBalance).toBe(18286);

    const enhanced = buildEnhancedSummary(analysis);
    const trends = buildTrendsData(analysis, enhanced);

    expect(trends.months).toHaveLength(3);
    expect(trends.months.map((m) => m.monthKey)).toEqual(['2026-09', '2026-10', '2026-11']);
    expect(trends.isYearlyEstimate).toBe(true);
    expect(trends.yearlyEstimate.basedOnMonths).toBe(3);
    expect(trends.bestSavingsMonth?.monthKey).toBe('2026-09');
    expect(trends.highestSpendingMonth?.monthKey).toBe('2026-10');
  });
});

describe('Manual cash expense isolation', () => {
  it('adds manual cash expense to spending totals without modifying verified bank closing balance check', () => {
    const analysis = analyzeStatement(createSampleStatement2());
    const baseEnhanced = buildEnhancedSummary(analysis);
    const withCash = buildEnhancedSummary(analysis, {
      cashExpenses: [
        { id: 'c1', amount: 300, category: 'small_daily', date: '2026-10-15', note: 'Auto & tea' },
      ],
    });

    expect(withCash.manualCashCount).toBe(1);
    expect(withCash.manualCashTotal).toBe(300);
    expect(withCash.adjustedTotalSpending).toBe(baseEnhanced.adjustedTotalSpending + 300);
    const smallRow = withCash.displayCategories.find((c) => c.key === 'small_daily');
    expect(smallRow?.isManualIncluded).toBe(true);

    // Verified bank balance check stays strictly untouched
    expect(withCash.verifiedReconciliation.status).toBe('matched');
    expect(withCash.verifiedReconciliation.reportedClosingBalance).toBe(28788);
    expect(withCash.verifiedReconciliation.expectedClosingBalance).toBe(28788);
  });
});

describe('Coach privacy and data limitations', () => {
  it('omits raw payee names, includes small/person data limitation, and forbids guessing/asking to remember', () => {
    const analysis = analyzeStatement(createSampleStatement2());
    const enhanced = buildEnhancedSummary(analysis);
    const baseCoach = buildCoachSummary(analysis, null);
    const anonymised = buildAnonymisedCoachSummary(baseCoach, enhanced);
    const serialized = JSON.stringify(anonymised);

    expect(serialized).not.toMatch(/priya/i);
    expect(serialized).not.toMatch(/rahul/i);
    expect(serialized).not.toMatch(/sharma chai/i);
    expect(anonymised.smallAndPersonSummary?.count).toBeGreaterThan(0);
    expect(anonymised.smallAndPersonSummary?.total).toBeGreaterThan(0);
    expect(
      anonymised.dataLimitations?.some((line) =>
        /went to small or person-to-person payments, so I can't say what they were for/i.test(
          line
        )
      )
    ).toBe(true);
    expect(COACH_SYSTEM_PROMPT).toMatch(/never guess what small or person-to-person payments were for/i);
    expect(COACH_SYSTEM_PROMPT).toMatch(/never ask the user to remember individual transactions/i);
  });
});
