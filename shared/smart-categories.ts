import { formatINR } from './format.js';
import type {
  CategorisedTransaction,
  CategoryId,
  CoachSummaryContext,
  ReconciliationResult,
  StatementAnalysis,
} from './types.js';

export type ReviewCategoryKey =
  | 'auto_travel'
  | 'snacks_chai'
  | 'small_daily'
  | 'groceries'
  | 'rent'
  | 'friends_family'
  | 'shopping'
  | 'other';

export type ReviewChipKey = ReviewCategoryKey | 'skip';

export const REVIEW_CHIPS: readonly ReviewChipKey[] = [
  'auto_travel',
  'snacks_chai',
  'small_daily',
  'groceries',
  'rent',
  'friends_family',
  'shopping',
  'other',
  'skip',
] as const;

export const CASH_EXPENSE_CATEGORIES: readonly ReviewCategoryKey[] = [
  'small_daily',
  'auto_travel',
  'snacks_chai',
  'groceries',
  'rent',
  'friends_family',
  'shopping',
  'other',
] as const;

const VALID_REVIEW_CATEGORIES: ReadonlySet<string> = new Set(CASH_EXPENSE_CATEGORIES);

export type PayeeRuleMap = Record<string, ReviewCategoryKey>;

export interface ManualCashExpense {
  id: string;
  amount: number;
  category: ReviewCategoryKey;
  date: string;
  note?: string;
}

export interface NetZeroPair {
  payee: string;
  normalizedPayee: string;
  amount: number;
  amountPaise: number;
  debitTxId: string;
  creditTxId: string;
  debitDate: string;
  creditDate: string;
}

export type SuggestionReason =
  | 'repeated_small'
  | 'large_round_monthly'
  | 'weekend_social'
  | 'mid_regular'
  | 'single_person';

export interface PayeeReviewItem {
  payeeKey: string;
  payeeName: string;
  txIds: string[];
  count: number;
  total: number;
  totalPaise: number;
  dates: string[];
  suggestedCategory: ReviewCategoryKey;
  suggestionReason: SuggestionReason;
  isRemembered: boolean;
}

export interface DisplayCategoryRow {
  key: string;
  total: number;
  totalPaise: number;
  count: number;
  sharePct: number;
  isSmallOrPerson: boolean;
  isManualIncluded: boolean;
  manualTotal: number;
  /** Original CategoryId when clickable in Transactions filter, null for virtual/review keys. */
  filterCategoryId: CategoryId | null;
}

export interface EnhancedSummary {
  netZeroPairs: NetZeroPair[];
  excludedTxIds: ReadonlySet<string>;
  excludedDebitPaise: number;
  excludedCreditPaise: number;
  smallDailyTxIds: string[];
  smallDailyPaise: number;
  smallDailyTotal: number;
  smallDailyCount: number;
  allPayeeReviewItems: PayeeReviewItem[];
  pendingReviewItems: PayeeReviewItem[];
  pendingReviewCount: number;
  pendingReviewTotal: number;
  smallAndPersonCount: number;
  smallAndPersonTotal: number;
  manualCashTotal: number;
  manualCashPaise: number;
  manualCashCount: number;
  adjustedTotalCredits: number;
  adjustedTotalSpending: number;
  adjustedTotalSaved: number;
  adjustedMonthlyIncome: number;
  adjustedMonthlySpending: number;
  adjustedSavingsRatePct: number | null;
  displayCategories: DisplayCategoryRow[];
  /** Always an exact untouched copy of the bank statement reconciliation. */
  verifiedReconciliation: ReconciliationResult;
  txDisplayCategory: Record<string, string>;
  dataLimitations: string[];
}

export const SMALL_DAILY_THRESHOLD_PAISE = 10000; // ₹100.00

const NON_PERSON_KEYWORDS =
  /\b(pvt|ltd|llp|inc|corp|mart|store|stores|shop|supermarket|traders|enterprises|pharmacy|medical|hospital|clinic|hotel|restaurant|cafe|bakery|motors|fuels|petrol|electric|electricity|bill|broadband|fiber|telecom|insurance|emi|loan|bank|solutions|services|technologies|tech|india|online|digital|paytm|phonepe|gpay|amazon|flipkart|swiggy|zomato|netflix|spotify|uber|ola|rapido|zepto|blinkit|dmart|salary|refund|cashback|interest|dividend|sip|mutual|fund|clearing|atm|cash|wdl|charge|fee|tax|gst|tds)\b/i;

const KNOWN_GENERIC_MERCHANTS: ReadonlySet<string> = new Set([
  '',
  'transaction',
  'upi payment',
  'upi',
  'transfer',
  'payment',
]);

function toPaise(amount: number): number {
  if (!Number.isFinite(amount)) return 0;
  return Math.round(amount * 100);
}

function fromPaise(paise: number): number {
  return Math.round(paise) / 100;
}

export function normalizePayeeKey(name: string): string {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function isUpiTransaction(tx: Pick<CategorisedTransaction, 'description'>): boolean {
  return /\bupi\b/i.test(tx.description);
}

/**
 * Extracts a clean payee display label from a UPI narration when needed,
 * falling back to the transaction's parsed merchant name.
 */
export function resolvePayeeName(tx: CategorisedTransaction): string {
  const merchant = tx.merchant.trim();
  if (merchant && merchant.toLowerCase() !== 'transaction') {
    return merchant;
  }
  const parts = tx.description
    .split('/')
    .map((p) => p.trim())
    .filter(Boolean);
  for (const part of parts.slice(1)) {
    if (part.includes('@') || /^\d+$/.test(part) || /^X+\d*$/i.test(part)) continue;
    if (/^(DR|CR|DB|P2M|P2P|P2A|UPI|PAY|REF|NA)$/i.test(part)) continue;
    return part;
  }
  return merchant || 'Payment';
}

export function isPersonLikePayeeName(name: string): boolean {
  const cleaned = name.trim();
  if (!cleaned || cleaned.length < 2) return false;
  const key = normalizePayeeKey(cleaned);
  if (!key || KNOWN_GENERIC_MERCHANTS.has(key)) return false;
  if (NON_PERSON_KEYWORDS.test(cleaned)) return false;
  if (/\d/.test(cleaned)) return false;
  const words = key.split(' ').filter(Boolean);
  if (words.length < 1 || words.length > 4) return false;
  return words.every((w) => /^[a-z]+$/.test(w));
}

const KNOWN_MERCHANT_BRAND_PATTERN =
  /\b(swiggy|instamart|zomato|blinkit|zepto|bigbasket|bbnow|dmart|d-mart|eatsure|box8|faasos|behrouz|oven\s*story|domino'?s|jubilant|mcdonald'?s|mcdelivery|kfc|burger\s*king|subway|magicpin|starbucks|third\s*wave|blue\s*tokai|chai\s*point|chaayos|netflix|spotify|amazon|amzn|flipkart|myntra|ajio|nykaa|meesho|zudio|westside|decathlon|lenskart|croma|jiohotstar|hotstar|jiocinema|jiosaavn|sonyliv|zee5|youtube\s*premium|apple\.com|icloud|google\s*one|chatgpt|openai|claude|anthropic|perplexity|cursor|github|canva|notion|figma|dropbox|grammarly|linkedin|cult\.?fit|cure\.?fit|fitpass|audible|adobe|microsoft\s*365|times\s*prime|et\s*prime|moneycontrol|truecaller|crunchyroll|kuku\s*fm|storytel|duolingo|discovery\+|lionsgate|sun\s*nxt|headspace|calm|nordvpn|1password|groww|zerodha|kuvera|paytm\s*money|et\s*money|upstox|angel\s*one|indmoney|smallcase|indian\s*clearing|iccl|nse\s*clearing|cams|kfintech|uber|ola|rapido|namma\s*yatri|blusmart|irctc|redbus|makemytrip|mmt|goibibo|indigo|interglobe|air\s*india|dmrc|delhi\s*metro|bmrcl|namma\s*metro|mmrc|mumbai\s*metro|pune\s*metro|fastag|jiofiber|airtel|act\s*fibernet|jio|vodafone|tata\s*play|bescom|mahadiscom|msedcl|tata\s*power|adani\s*elec|bses|nobroker|urban\s*company|urbanclap|country\s*delight|licious|1mg|pharmeasy|netmeds|apollo|medplus|practo|bookmyshow|pvr|inox|cred|policybazaar|acko|lic)\b/i;

const NON_PERSON_INCOME_PATTERN =
  /\b(salary|payroll|interest|dividend|bonus|stipend|pension|cashback|refund|reimbursement|neft\s*cr|rtgs\s*cr|ach\s*cr)\b/i;

export function isKnownMerchantTx(tx: CategorisedTransaction): boolean {
  if (tx.isSip || tx.isSubscription || tx.isFoodDelivery) return true;
  if (KNOWN_MERCHANT_BRAND_PATTERN.test(tx.merchant)) return true;
  if (KNOWN_MERCHANT_BRAND_PATTERN.test(tx.description)) return true;
  return false;
}

/**
 * Detects 1-to-1 person-to-person net-zero transfer pairs:
 * same normalized payee and exact equal amount sent and returned.
 * Never touches bank balance reconciliation.
 */
export function detectNetZeroTransfers(transactions: CategorisedTransaction[]): NetZeroPair[] {
  const creditsByKey = new Map<string, CategorisedTransaction[]>();
  for (const tx of transactions) {
    if (tx.creditPaise <= 0 || tx.debitPaise > 0) continue;
    if (tx.isSip) continue;
    if (NON_PERSON_INCOME_PATTERN.test(tx.description)) continue;
    const name = resolvePayeeName(tx);
    const key = normalizePayeeKey(name);
    if (!key || KNOWN_GENERIC_MERCHANTS.has(key)) continue;
    if (!isPersonLikePayeeName(name)) continue;
    const list = creditsByKey.get(key) ?? [];
    list.push(tx);
    creditsByKey.set(key, list);
  }

  const usedCredits = new Set<string>();
  const pairs: NetZeroPair[] = [];

  for (const tx of transactions) {
    if (tx.debitPaise <= 0 || tx.creditPaise > 0) continue;
    if (tx.isSip || tx.category !== 'other') continue;
    const name = resolvePayeeName(tx);
    const key = normalizePayeeKey(name);
    if (!key || KNOWN_GENERIC_MERCHANTS.has(key)) continue;
    if (!isPersonLikePayeeName(name)) continue;

    const candidates = creditsByKey.get(key);
    if (!candidates) continue;

    const match = candidates.find(
      (c) => !usedCredits.has(c.id) && c.creditPaise === tx.debitPaise
    );
    if (match) {
      usedCredits.add(match.id);
      pairs.push({
        payee: name,
        normalizedPayee: key,
        amount: fromPaise(tx.debitPaise),
        amountPaise: tx.debitPaise,
        debitTxId: tx.id,
        creditTxId: match.id,
        debitDate: tx.date,
        creditDate: match.date,
      });
    }
  }

  return pairs;
}

function getDistinctMonths(dates: string[]): number {
  const set = new Set<string>();
  for (const d of dates) {
    if (/^\d{4}-\d{2}/.test(d)) {
      set.add(d.slice(0, 7));
    }
  }
  return Math.max(1, set.size);
}

function isWeekendDate(dateStr: string): boolean {
  const m = dateStr.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return false;
  const dt = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
  const day = dt.getUTCDay();
  return day === 0 || day === 6;
}

/**
 * Suggests one category with a "likely" reason using purely deterministic
 * amount pattern, frequency, and weekday heuristics. Never claims certainty.
 */
export function suggestPayeeCategory(txs: CategorisedTransaction[]): {
  suggestedCategory: ReviewCategoryKey;
  suggestionReason: SuggestionReason;
} {
  const count = txs.length;
  const totalPaise = txs.reduce((sum, t) => sum + t.debitPaise, 0);
  const avg = fromPaise(totalPaise / Math.max(1, count));
  const dates = txs.map((t) => t.date);
  const monthsCount = getDistinctMonths(dates);
  const roundTo500 = txs.every((t) => t.debitPaise % 50000 === 0);
  const weekendRatio =
    txs.filter((t) => isWeekendDate(t.date)).length / Math.max(1, count);

  if (avg >= 4000 && roundTo500 && (count === 1 || monthsCount >= 2 || count <= 3)) {
    return { suggestedCategory: 'rent', suggestionReason: 'large_round_monthly' };
  }
  if (count >= 2 && avg <= 250) {
    return { suggestedCategory: 'small_daily', suggestionReason: 'repeated_small' };
  }
  if (avg >= 300 && weekendRatio >= 0.5) {
    return { suggestedCategory: 'friends_family', suggestionReason: 'weekend_social' };
  }
  if (count >= 2 && avg < 1000) {
    return { suggestedCategory: 'groceries', suggestionReason: 'mid_regular' };
  }
  return { suggestedCategory: 'friends_family', suggestionReason: 'single_person' };
}

export interface EnhancedSummaryOptions {
  payeeAssignments?: Record<string, ReviewCategoryKey>;
  skippedPayees?: readonly string[];
  rules?: PayeeRuleMap;
  cashExpenses?: readonly ManualCashExpense[];
}

function mapReviewKeyToBaseCategory(key: ReviewCategoryKey): CategoryId | null {
  switch (key) {
    case 'auto_travel':
      return 'transport';
    case 'snacks_chai':
      return 'dining';
    case 'groceries':
      return 'groceries';
    case 'rent':
      return 'housing';
    case 'shopping':
      return 'shopping';
    case 'small_daily':
    case 'friends_family':
    case 'other':
    default:
      return null;
  }
}

export function mapDisplayCategoryKey(key: ReviewCategoryKey): string {
  switch (key) {
    case 'auto_travel':
      return 'transport';
    case 'snacks_chai':
      return 'dining';
    case 'groceries':
      return 'groceries';
    case 'rent':
      return 'housing';
    case 'shopping':
      return 'shopping';
    case 'small_daily':
      return 'small_daily';
    case 'friends_family':
      return 'friends_family';
    case 'other':
      return 'other';
  }
}

/**
 * Pure deterministic overlay over `StatementAnalysis`:
 * - Auto-assigns UPI debits < ₹100 with no known merchant to "small_daily"
 * - Excludes net-zero P2P transfer pairs from both spending & income totals
 * - Groups UPI debits >= ₹100 to person-like payees for Top-5 review
 * - Applies session-only rules & manual cash expenses
 * - Leaves `analysis.reconciliation` (verified bank balance check) strictly untouched!
 */
export function buildEnhancedSummary(
  analysis: StatementAnalysis,
  options: EnhancedSummaryOptions = {}
): EnhancedSummary {
  const rules = options.rules ?? {};
  const assignments = options.payeeAssignments ?? {};
  const skippedSet = new Set(options.skippedPayees ?? []);
  const cashExpenses = options.cashExpenses ?? [];

  const netZeroPairs = detectNetZeroTransfers(analysis.transactions);
  const excludedTxIds = new Set<string>();
  let excludedDebitPaise = 0;
  let excludedCreditPaise = 0;
  for (const pair of netZeroPairs) {
    excludedTxIds.add(pair.debitTxId);
    excludedTxIds.add(pair.creditTxId);
    excludedDebitPaise += pair.amountPaise;
    excludedCreditPaise += pair.amountPaise;
  }

  const smallDailyTxIds: string[] = [];
  let smallDailyPaise = 0;

  const payeeGroups = new Map<string, { payeeName: string; txs: CategorisedTransaction[] }>();
  const txDisplayCategory: Record<string, string> = {};

  const categoryTotalsPaise = new Map<string, { paise: number; count: number; manualPaise: number }>();

  function addToCategory(key: string, paise: number, countInc: number, manualPaise = 0) {
    const cur = categoryTotalsPaise.get(key) ?? { paise: 0, count: 0, manualPaise: 0 };
    cur.paise += paise;
    cur.count += countInc;
    cur.manualPaise += manualPaise;
    categoryTotalsPaise.set(key, cur);
  }

  let pendingReviewCount = 0;
  let pendingReviewPaise = 0;

  for (const tx of analysis.transactions) {
    if (excludedTxIds.has(tx.id)) {
      txDisplayCategory[tx.id] = 'net_zero_transfer';
      continue;
    }

    if (tx.debitPaise <= 0 || tx.isSip) {
      txDisplayCategory[tx.id] = tx.category;
      continue;
    }

    // Automatic "Small daily spends" for UPI debits < ₹100 with no known merchant
    if (
      !isKnownMerchantTx(tx) &&
      isUpiTransaction(tx) &&
      tx.debitPaise < SMALL_DAILY_THRESHOLD_PAISE
    ) {
      smallDailyTxIds.push(tx.id);
      smallDailyPaise += tx.debitPaise;
      txDisplayCategory[tx.id] = 'small_daily';
      addToCategory('small_daily', tx.debitPaise, 1);
      continue;
    }

    // Person-like UPI debit >= ₹100 (not known merchant, not already categorized)
    if (
      tx.category === 'other' &&
      !isKnownMerchantTx(tx) &&
      isUpiTransaction(tx) &&
      tx.debitPaise >= SMALL_DAILY_THRESHOLD_PAISE
    ) {
      const payeeName = resolvePayeeName(tx);
      if (isPersonLikePayeeName(payeeName)) {
        const payeeKey = normalizePayeeKey(payeeName);
        const existingGroup = payeeGroups.get(payeeKey) ?? { payeeName, txs: [] };
        existingGroup.txs.push(tx);
        payeeGroups.set(payeeKey, existingGroup);

        const resolvedChoice = assignments[payeeKey] ?? rules[payeeKey];
        if (resolvedChoice) {
          const displayKey = mapDisplayCategoryKey(resolvedChoice);
          txDisplayCategory[tx.id] = displayKey;
          addToCategory(displayKey, tx.debitPaise, 1);
        } else {
          // Remains in friendly "Small & person payments" (no warning badge)
          txDisplayCategory[tx.id] = 'other';
          addToCategory('other', tx.debitPaise, 1);
          if (!skippedSet.has(payeeKey)) {
            pendingReviewCount += 1;
            pendingReviewPaise += tx.debitPaise;
          }
        }
        continue;
      }
    }

    txDisplayCategory[tx.id] = tx.category;
    addToCategory(tx.category, tx.debitPaise, 1);
  }

  // Build sorted Top Payees Review items
  const allPayeeReviewItems: PayeeReviewItem[] = [];
  for (const [payeeKey, group] of payeeGroups.entries()) {
    const totalPaise = group.txs.reduce((sum, t) => sum + t.debitPaise, 0);
    const dates = [...new Set(group.txs.map((t) => t.date))].sort();
    const { suggestedCategory, suggestionReason } = suggestPayeeCategory(group.txs);
    allPayeeReviewItems.push({
      payeeKey,
      payeeName: group.payeeName,
      txIds: group.txs.map((t) => t.id),
      count: group.txs.length,
      total: fromPaise(totalPaise),
      totalPaise,
      dates,
      suggestedCategory,
      suggestionReason,
      isRemembered: Boolean(rules[payeeKey]),
    });
  }
  allPayeeReviewItems.sort((a, b) => b.totalPaise - a.totalPaise);

  const pendingReviewItems = allPayeeReviewItems.filter(
    (item) => !assignments[item.payeeKey] && !rules[item.payeeKey] && !skippedSet.has(item.payeeKey)
  );

  // Add manual cash expenses (NEVER modifies bank balance check!)
  let manualCashPaise = 0;
  let manualCashCount = 0;
  for (const exp of cashExpenses) {
    const amtPaise = toPaise(exp.amount);
    if (amtPaise <= 0) continue;
    manualCashPaise += amtPaise;
    manualCashCount += 1;
    const displayKey = mapDisplayCategoryKey(exp.category);
    addToCategory(displayKey, amtPaise, 1, amtPaise);
  }

  const baseCreditsPaise = toPaise(analysis.totals.totalCredits);
  const baseSpendingPaise = toPaise(analysis.totals.totalSpending);
  const sipPaise = toPaise(analysis.totals.totalSipSavings);

  const adjustedCreditsPaise = Math.max(0, baseCreditsPaise - excludedCreditPaise);
  const adjustedSpendingPaise = Math.max(0, baseSpendingPaise - excludedDebitPaise + manualCashPaise);
  const adjustedSavedPaise = adjustedCreditsPaise - adjustedSpendingPaise;

  const months = Math.max(1, analysis.monthsCovered || 1);
  const adjustedMonthlyIncome = fromPaise(adjustedCreditsPaise / months);
  const adjustedMonthlySpending = fromPaise(adjustedSpendingPaise / months);
  const adjustedSavingsRatePct =
    adjustedCreditsPaise > 0
      ? Math.round((adjustedSavedPaise / adjustedCreditsPaise) * 1000) / 10
      : null;

  const displayCategories: DisplayCategoryRow[] = [];
  for (const [key, val] of categoryTotalsPaise.entries()) {
    if (val.paise <= 0) continue;
    const sharePct =
      adjustedSpendingPaise > 0
        ? Math.round((val.paise / adjustedSpendingPaise) * 1000) / 10
        : 0;
    const isSmallOrPerson = key === 'small_daily' || key === 'other';
    const filterCat: CategoryId | null =
      key === 'small_daily' || key === 'friends_family'
        ? null
        : (mapReviewKeyToBaseCategory(key as ReviewCategoryKey) ?? (key as CategoryId));

    displayCategories.push({
      key,
      total: fromPaise(val.paise),
      totalPaise: val.paise,
      count: val.count,
      sharePct,
      isSmallOrPerson,
      isManualIncluded: val.manualPaise > 0,
      manualTotal: fromPaise(val.manualPaise),
      filterCategoryId: filterCat,
    });
  }
  displayCategories.sort((a, b) => b.totalPaise - a.totalPaise);

  // Friendly combined count/total of small daily spends + unassigned person payments
  const otherEntry = categoryTotalsPaise.get('other');
  const otherPaise = otherEntry ? otherEntry.paise : 0;
  const otherCount = otherEntry ? otherEntry.count : 0;
  const smallAndPersonPaise = smallDailyPaise + otherPaise;
  const smallAndPersonCount = smallDailyTxIds.length + otherCount;

  // Build privacy-safe data limitations (NO raw payee names!)
  const dataLimitations: string[] = [];
  if (smallAndPersonPaise > 0) {
    dataLimitations.push(
      `${formatINR(fromPaise(smallAndPersonPaise), 'whole')} went to small or person-to-person payments, so I can't say what they were for.`
    );
  }
  if (analysis.spanDays > 0 && analysis.spanDays < 25) {
    dataLimitations.push(
      `This statement covers only ${analysis.spanDays} days (partial month).`
    );
  }
  if (analysis.reconciliation.status === 'mismatch') {
    dataLimitations.push(
      `Closing balance check differs by ${formatINR(Math.abs(analysis.reconciliation.difference ?? 0), 'exact')}.`
    );
  } else if (analysis.reconciliation.status === 'unavailable') {
    dataLimitations.push(
      'Opening or closing balance was not printed on the statement, so the balance check could not be run.'
    );
  }
  if (manualCashCount > 0) {
    dataLimitations.push(
      `${manualCashCount} manual cash expense(s) totaling ${formatINR(fromPaise(manualCashPaise), 'whole')} are included in totals and kept separate from the bank balance check.`
    );
  }

  // Note: ignore sipPaise warning; keep unused variable clean
  void sipPaise;

  return {
    netZeroPairs,
    excludedTxIds,
    excludedDebitPaise,
    excludedCreditPaise,
    smallDailyTxIds,
    smallDailyPaise,
    smallDailyTotal: fromPaise(smallDailyPaise),
    smallDailyCount: smallDailyTxIds.length,
    allPayeeReviewItems,
    pendingReviewItems,
    pendingReviewCount,
    pendingReviewTotal: fromPaise(pendingReviewPaise),
    smallAndPersonCount,
    smallAndPersonTotal: fromPaise(smallAndPersonPaise),
    manualCashTotal: fromPaise(manualCashPaise),
    manualCashPaise,
    manualCashCount,
    adjustedTotalCredits: fromPaise(adjustedCreditsPaise),
    adjustedTotalSpending: fromPaise(adjustedSpendingPaise),
    adjustedTotalSaved: fromPaise(adjustedSavedPaise),
    adjustedMonthlyIncome,
    adjustedMonthlySpending,
    adjustedSavingsRatePct,
    displayCategories,
    verifiedReconciliation: { ...analysis.reconciliation },
    txDisplayCategory,
    dataLimitations,
  };
}

/**
 * Produces an anonymised Coach summary context:
 * - Zero raw payee names or personal transfer identifiers
 * - Updated category totals reflecting net-zero exclusions, small daily spends, rules, and manual cash
 * - Includes dataLimitations array and small/person payment count & total
 */
export function buildAnonymisedCoachSummary(
  baseSummary: CoachSummaryContext,
  enhanced: EnhancedSummary
): CoachSummaryContext {
  const safeCategories = enhanced.displayCategories.map((row) => ({
    id: (row.filterCategoryId ?? 'other') as CategoryId,
    total: row.total,
    monthlyAvg: Math.round((row.total / Math.max(1, baseSummary.monthsCovered)) * 100) / 100,
    sharePct: row.sharePct,
    count: row.count,
  }));

  return {
    ...baseSummary,
    totals: {
      ...baseSummary.totals,
      totalCredits: enhanced.adjustedTotalCredits,
      totalSpending: enhanced.adjustedTotalSpending,
      totalSaved: enhanced.adjustedTotalSaved,
      monthlyIncome: enhanced.adjustedMonthlyIncome,
      monthlySpending: enhanced.adjustedMonthlySpending,
      savingsRatePct: enhanced.adjustedSavingsRatePct,
    },
    reconciliation: enhanced.verifiedReconciliation,
    categories: safeCategories,
    smallAndPersonSummary: {
      count: enhanced.smallAndPersonCount,
      total: enhanced.smallAndPersonTotal,
    },
    manualCashSummary: {
      count: enhanced.manualCashCount,
      total: enhanced.manualCashTotal,
    },
    dataLimitations: enhanced.dataLimitations,
  };
}

export function exportRulesJson(rules: PayeeRuleMap): string {
  return JSON.stringify(
    {
      version: 1,
      rules,
    },
    null,
    2
  );
}

export function parseRulesJson(raw: string): { ok: true; rules: PayeeRuleMap } | { ok: false; error: string } {
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
      return { ok: false, error: 'Invalid rules JSON format.' };
    }
    const obj = parsed as Record<string, unknown>;
    const rawRules =
      typeof obj.rules === 'object' && obj.rules !== null && !Array.isArray(obj.rules)
        ? (obj.rules as Record<string, unknown>)
        : obj;

    const clean: PayeeRuleMap = {};
    let count = 0;
    for (const [k, v] of Object.entries(rawRules)) {
      if (count >= 500) break;
      const key = normalizePayeeKey(k);
      if (!key) continue;
      if (typeof v === 'string' && VALID_REVIEW_CATEGORIES.has(v)) {
        clean[key] = v as ReviewCategoryKey;
        count += 1;
      }
    }
    return { ok: true, rules: clean };
  } catch {
    return { ok: false, error: 'Could not parse rules JSON file.' };
  }
}
