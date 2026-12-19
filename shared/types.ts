export type Language = 'en' | 'hi' | 'mr';

export type CategoryId =
  | 'income'
  | 'savings_sip'
  | 'housing'
  | 'food_delivery'
  | 'groceries'
  | 'dining'
  | 'subscriptions'
  | 'transport'
  | 'bills'
  | 'shopping'
  | 'health'
  | 'cash'
  | 'other';

export const ALL_CATEGORIES: readonly CategoryId[] = [
  'income',
  'savings_sip',
  'housing',
  'food_delivery',
  'groceries',
  'dining',
  'subscriptions',
  'transport',
  'bills',
  'shopping',
  'health',
  'cash',
  'other',
] as const;

export const SPENDING_CATEGORIES: readonly CategoryId[] = [
  'housing',
  'food_delivery',
  'groceries',
  'dining',
  'subscriptions',
  'transport',
  'bills',
  'shopping',
  'health',
  'cash',
  'other',
] as const;

export interface ExtractedTransaction {
  date: string;
  description: string;
  debit: number;
  credit: number;
  balance: number | null;
}

export interface ExtractedStatement {
  bankName: string;
  statementPeriod: string;
  openingBalance: number | null;
  closingBalance: number | null;
  transactions: ExtractedTransaction[];
}

export interface CategorisedTransaction {
  id: string;
  index: number;
  date: string;
  description: string;
  merchant: string;
  debit: number;
  credit: number;
  debitPaise: number;
  creditPaise: number;
  balance: number | null;
  balancePaise: number | null;
  category: CategoryId;
  isSip: boolean;
  isSubscription: boolean;
  isFoodDelivery: boolean;
  isRecurringDetected: boolean;
  balanceMismatch: boolean;
}

export interface CategorySummary {
  id: CategoryId;
  total: number;
  monthlyAvg: number;
  sharePct: number;
  count: number;
}

export type LeakSeverity = 'high' | 'watch' | 'ok';

export interface RecurringMerchant {
  merchant: string;
  total: number;
  count: number;
  latestAmount: number;
}

export interface ReconciliationResult {
  status: 'matched' | 'mismatch' | 'unavailable';
  openingBalance: number | null;
  openingSource: 'statement' | 'inferred_first_row' | 'none';
  expectedClosingBalance: number | null;
  reportedClosingBalance: number | null;
  closingSource: 'statement' | 'last_row' | 'none';
  difference: number | null;
  rowMismatchCount: number;
}

export interface StatementTotals {
  totalCredits: number;
  totalDebits: number;
  totalSipSavings: number;
  totalSpending: number;
  netCashFlow: number;
  totalSaved: number;
  savingsRatePct: number | null;
  monthlyIncome: number;
  monthlySpending: number;
  monthlySipSavings: number;
  monthlyCashSurplus: number;
  monthlyTotalSaved: number;
}

export interface StatementAnalysis {
  bankName: string;
  statementPeriod: string;
  dateFrom: string | null;
  dateTo: string | null;
  spanDays: number;
  monthsCovered: number;
  transactionCount: number;
  transactions: CategorisedTransaction[];
  totals: StatementTotals;
  categories: CategorySummary[];
  sipTransactions: CategorisedTransaction[];
  leaks: {
    foodDelivery: {
      total: number;
      monthlyAvg: number;
      count: number;
      avgOrder: number;
      shareOfSpendingPct: number;
      severity: LeakSeverity;
      transactions: CategorisedTransaction[];
    };
    subscriptions: {
      total: number;
      monthlyAvg: number;
      yearlyEstimate: number;
      count: number;
      severity: LeakSeverity;
      transactions: CategorisedTransaction[];
      recurringMerchants: RecurringMerchant[];
    };
    potentialMonthlyCut: number;
  };
  reconciliation: ReconciliationResult;
}

export interface GoalInput {
  goalName: string;
  goalAmount: number;
  months: number;
  monthlyIncomeOverride: number | null;
}

export type GoalVerdict = 'realistic' | 'tight' | 'stretch' | 'needs_income';

export interface GoalPlanResult {
  goalName: string;
  goalAmount: number;
  months: number;
  monthlyNeeded: number;
  availableMonthlySurplus: number;
  totalMonthlySavedWithSip: number;
  shortfall: number;
  bufferAfterGoal: number;
  verdict: GoalVerdict;
  suggestedMonths: number | null;
  suggestedMonthsWithCuts: number | null;
  potentialMonthlyCut: number;
  foodDeliveryHalfSave: number;
  subscriptionsTrimSave: number;
  effectiveMonthlyIncome: number;
  usedIncomeOverride: boolean;
  percentOfIncome: number | null;
}

export type CoachPersonaMode = 'coach' | 'ca';

export type EnvelopeCategoryKey =
  | 'housing'
  | 'groceries_food'
  | 'transport'
  | 'utilities'
  | 'shopping'
  | 'health'
  | 'misc';

export type EnvelopeTimeframe = 'monthly' | 'yearly';

export type EnvelopeRangeFilter = 'this_month' | '3m' | '6m' | 'ytd' | 'full_year';

export type EnvelopeChartType = 'stacked_bar' | 'donut' | 'cashflow';

export type EnvelopeBudgetMap = Record<EnvelopeCategoryKey, number>;

export type EnvelopeSpendMap = Record<EnvelopeCategoryKey, number>;

export interface MonthlyEnvelopeRecord {
  monthKey: string; // YYYY-MM
  year: number;
  month: number; // 1..12
  income: number;
  spentByCategory: EnvelopeSpendMap;
  source: 'statement' | 'estimated';
}

export interface SurplusCategoryDelta {
  key: EnvelopeCategoryKey;
  budgeted: number;
  actual: number;
  variance: number; // budgeted - actual (>0 saved, <0 over)
}

export interface SurplusSnapshot {
  monthKey: string;
  income: number;
  budgetedTotal: number;
  actualSpent: number;
  monthlySurplus: number; // income - actualSpent
  underBudgetSaved: number; // budgetedTotal - actualSpent
  currentMonthSaved: number; // max(0, monthlySurplus)
  annualizedSurplus: number; // currentMonthSaved * 12
  savingsRatePct: number | null;
  topTrimmed: SurplusCategoryDelta[];
  topLeaks: SurplusCategoryDelta[];
  hasSavings: boolean;
}

export interface EnvelopeAnalyticsContext {
  monthKey: string;
  timeframeLabel: string;
  totalSpent: number;
  monthlyAverageSpent: number;
  totalIncome: number;
  budgetedTotal: number;
  budgetVariance: number;
  netMoneySaved: number;
  categoryTotals: EnvelopeSpendMap;
  budgets: EnvelopeBudgetMap;
}

export interface CoachSummaryContext {
  bankName: string;
  statementPeriod: string;
  monthsCovered: number;
  transactionCount: number;
  totals: StatementTotals;
  reconciliation: ReconciliationResult;
  categories: CategorySummary[];
  sipSummary: {
    count: number;
    total: number;
    monthlyAvg: number;
  };
  foodDelivery: {
    count: number;
    total: number;
    monthlyAvg: number;
    avgOrder: number;
    shareOfSpendingPct: number;
    severity: LeakSeverity;
  };
  subscriptions: {
    count: number;
    total: number;
    monthlyAvg: number;
    yearlyEstimate: number;
    severity: LeakSeverity;
    merchants: string[];
  };
  activeGoal?: {
    goalName: string;
    goalAmount: number;
    months: number;
    monthlyNeeded: number;
    verdict: GoalVerdict;
    shortfall: number;
    availableMonthlySurplus: number;
    suggestedMonths: number | null;
  };
  smallAndPersonSummary?: {
    count: number;
    total: number;
  };
  manualCashSummary?: {
    count: number;
    total: number;
  };
  dataLimitations?: string[];
  coachMode?: CoachPersonaMode;
  surplusSnapshot?: SurplusSnapshot;
  envelopeOverview?: EnvelopeAnalyticsContext;
}

export interface ChatMessage {
  role: 'user' | 'assistant';
  text: string;
  persona?: CoachPersonaMode;
}

export type CategoryOverrides = Record<string, CategoryId>;

export type ApiErrorCode =
  | 'quota_exceeded'
  | 'service_unavailable'
  | 'timeout'
  | 'upstream_error'
  | 'api_key_missing'
  | 'api_key_invalid'
  | 'model_unavailable'
  | 'pdf_unreadable'
  | 'pdf_empty_text'
  | 'pdf_no_transactions'
  | 'pdf_invalid_type'
  | 'pdf_invalid_file'
  | 'pdf_empty_file'
  | 'pdf_too_large'
  | 'coach_empty_reply'
  | 'network_error'
  | 'invalid_request'
  | 'server_error';
