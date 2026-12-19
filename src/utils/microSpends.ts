import {
  isPersonLikePayeeName,
  isUpiTransaction,
  normalizePayeeKey,
  resolvePayeeName,
  type PayeeRuleMap,
  type ReviewCategoryKey,
} from '@shared/smart-categories';
import type { CategorisedTransaction, StatementAnalysis } from '@shared/types';

export const MICRO_SPEND_MAX_AMOUNT = 200;
export const MICRO_SPEND_MAX_PAISE = MICRO_SPEND_MAX_AMOUNT * 100;

export type MicroSpendConfidence = 'high' | 'medium' | 'needs_review';

export type MicroSpendBucket =
  | 'auto_commute'
  | 'breakfast_chai'
  | 'groceries'
  | 'impulse_misc'
  | 'wallet_cash_bucket';

export type UpiHandleType = 'merchant_qr' | 'p2p' | 'wallet_or_atm' | 'unknown';

export interface UpiSignalInfo {
  isUpi: boolean;
  handleType: UpiHandleType;
  vpa: string | null;
  timestamp: string | null;
  hour: number | null;
  isMorningWindow: boolean;
  isCommuteHour: boolean;
  isWeekday: boolean;
}

export interface MicroSpendTag {
  txId: string;
  date: string;
  amount: number;
  amountPaise: number;
  payeeName: string;
  payeeKey: string;
  merchant: string;
  description: string;
  bucket: MicroSpendBucket;
  confidence: MicroSpendConfidence;
  reason:
    | 'user_memory'
    | 'tea_breakfast_keyword'
    | 'morning_window'
    | 'recurring_small'
    | 'commute_keyword'
    | 'commute_pattern'
    | 'grocery_keyword'
    | 'wallet_or_atm_load'
    | 'impulse_misc';
  signals: UpiSignalInfo;
  isUserConfirmed: boolean;
}

export interface RecurringPayeeCluster {
  id: string;
  payeeKey: string;
  payeeName: string;
  vpa: string | null;
  txIds: string[];
  count: number;
  total: number;
  avg: number;
  suggestedBucket: 'breakfast_chai' | 'auto_commute' | 'groceries' | 'impulse_misc';
  reason: string;
}

export interface AutoCommuteCluster {
  id: string;
  txIds: string[];
  uniquePayees: number;
  count: number;
  total: number;
  avg: number;
  payees: string[];
}

export type WalletCashKind = 'upi_lite' | 'paytm_wallet' | 'atm_cash';

export interface WalletCashSplit {
  auto_commute: number;
  breakfast_chai: number;
  impulse_misc: number;
}

export interface WalletCashBucketItem {
  txId: string;
  date: string;
  description: string;
  merchant: string;
  amount: number;
  kind: WalletCashKind;
  split: WalletCashSplit | null;
}

export interface MicroSpendBreakdown {
  auto_commute: number;
  breakfast_chai: number;
  impulse_misc: number;
}

export interface MicroSpendSummary {
  totalMicroSpent: number;
  txCount: number;
  spanDays: number;
  dailyAvg: number;
  annualizedPace: number;
  breakdown: MicroSpendBreakdown;
  breakdownPct: MicroSpendBreakdown;
  walletCashTotal: number;
  walletCashAllocated: number;
  walletCashItems: WalletCashBucketItem[];
  recurringPayeeClusters: RecurringPayeeCluster[];
  suspectedAutoCluster: AutoCommuteCluster | null;
  needsReviewCount: number;
  tagsByTxId: Record<string, MicroSpendTag>;
}

const MERCHANT_QR_VPA_PATTERN =
  /^(paytmqr|bharatpe|gpay-|q\d+@|pinelabs|rzp|pos|merchant|okbiz|yespay|ezetap|mswipe|airtelpayments|phonepemerchant)/i;

const MERCHANT_QR_KEYWORD_PATTERN =
  /\b(paytmqr|bharatpe|gpay-\w+|p2m|merchant\s*qr|pos\s*txn|q\d{4,})\b/i;

const TEA_BREAKFAST_PATTERN =
  /\b(chai|tea|tapri|amrutulya|amritulya|snacks?|nashta|nasta|breakfast|cafe|tiffin|bakers?|bakery|dairy|milk|hotel|sweets?|mithai|idli|dosa|poha|vada|misal|samosa|juice|paratha|udupi|canteen|mess|chai\s*point|chaayos)\b/i;

const COMMUTE_KEYWORD_PATTERN =
  /\b(auto|rickshaw|riksha|ola|uber|rapido|namma\s*yatri|blusmart|metro|pmpml|bmtc|dtc|best\s*bus|cab|taxi|parking|toll|fastag|local\s*train|suburban)\b/i;

const GROCERY_KEYWORD_PATTERN =
  /\b(kirana|supermarket|mart|store|stores|veg|vegetable|fruits?|sabzi|zepto|blinkit|instamart|bigbasket|bbnow|dmart|d-mart|provision|general\s*store|grocer)\b/i;

const UPI_LITE_PATTERN = /\b(upi\s*lite|upilite)\b/i;
const WALLET_LOAD_PATTERN =
  /\b(paytm\s*wallet|wallet\s*(?:top\s*-?\s*up|load|add|recharge)|add\s*money\s*to\s*wallet|amazon\s*pay\s*balance|phonepe\s*wallet|mobikwik\s*wallet)\b/i;
const ATM_CASH_PATTERN = /\b(atm\s*(?:wdl|cash|withdrawal)|cash\s*wdl|cash\s*withdrawal|atm-\w+)\b/i;

const VPA_EXTRACT_PATTERN = /([a-z0-9._-]{2,}@[a-z0-9]{2,})/i;
const TIME_24_OR_12_PATTERN = /\b(\d{1,2}):(\d{2})(?::\d{2})?\s*(am|pm)?\b/i;

function roundINR(val: number): number {
  return Math.round(val);
}

function isWeekdayDate(dateStr: string): boolean {
  const m = dateStr.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return true;
  const dt = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
  const day = dt.getUTCDay();
  return day >= 1 && day <= 5;
}

function getMonthKey(dateStr: string): string {
  return /^\d{4}-\d{2}/.test(dateStr) ? dateStr.slice(0, 7) : 'unknown';
}

function parseTimestamp(description: string): { timestamp: string | null; hour: number | null; minute: number | null } {
  const match = description.match(TIME_24_OR_12_PATTERN);
  if (!match) return { timestamp: null, hour: null, minute: null };

  let hour = Number(match[1]);
  const minute = Number(match[2]);
  const meridiem = match[3]?.toLowerCase();

  if (!Number.isInteger(hour) || !Number.isInteger(minute) || minute > 59 || hour > 23) {
    return { timestamp: null, hour: null, minute: null };
  }

  if (meridiem === 'pm' && hour < 12) hour += 12;
  if (meridiem === 'am' && hour === 12) hour = 0;

  const hh = String(hour).padStart(2, '0');
  const mm = String(minute).padStart(2, '0');
  return { timestamp: `${hh}:${mm}`, hour, minute };
}

export function detectWalletCashKind(description: string): WalletCashKind | null {
  if (UPI_LITE_PATTERN.test(description)) return 'upi_lite';
  if (WALLET_LOAD_PATTERN.test(description)) return 'paytm_wallet';
  if (ATM_CASH_PATTERN.test(description)) return 'atm_cash';
  return null;
}

export function extractUpiSignals(tx: Pick<CategorisedTransaction, 'date' | 'description' | 'merchant'>): UpiSignalInfo {
  const desc = tx.description || '';
  const isUpi = isUpiTransaction({ description: desc }) || VPA_EXTRACT_PATTERN.test(desc);
  const vpaMatch = desc.match(VPA_EXTRACT_PATTERN);
  const vpa = vpaMatch ? vpaMatch[1]!.toLowerCase() : null;

  const walletOrAtm = detectWalletCashKind(desc) !== null;
  let handleType: UpiHandleType = 'unknown';

  if (walletOrAtm) {
    handleType = 'wallet_or_atm';
  } else if (
    (vpa && MERCHANT_QR_VPA_PATTERN.test(vpa)) ||
    MERCHANT_QR_KEYWORD_PATTERN.test(desc) ||
    TEA_BREAKFAST_PATTERN.test(desc) ||
    GROCERY_KEYWORD_PATTERN.test(desc) ||
    COMMUTE_KEYWORD_PATTERN.test(desc)
  ) {
    handleType = 'merchant_qr';
  } else if (isUpi) {
    const payeeGuess = tx.merchant || '';
    if (isPersonLikePayeeName(payeeGuess) || (vpa && /@(ok|ybl|ibl|axl|upi)/i.test(vpa))) {
      handleType = 'p2p';
    }
  }

  const { timestamp, hour, minute } = parseTimestamp(desc);
  const minutesOfDay = hour !== null && minute !== null ? hour * 60 + minute : null;
  const isMorningWindow =
    minutesOfDay !== null && minutesOfDay >= 6 * 60 + 30 && minutesOfDay <= 11 * 60;
  const isCommuteHour =
    minutesOfDay !== null &&
    ((minutesOfDay >= 7 * 60 + 30 && minutesOfDay <= 11 * 60) ||
      (minutesOfDay >= 17 * 60 && minutesOfDay <= 21 * 60 + 30));

  return {
    isUpi,
    handleType,
    vpa,
    timestamp,
    hour,
    isMorningWindow,
    isCommuteHour,
    isWeekday: isWeekdayDate(tx.date),
  };
}

function mapReviewCategoryToBucket(cat: ReviewCategoryKey): MicroSpendBucket {
  if (cat === 'auto_travel') return 'auto_commute';
  if (cat === 'snacks_chai') return 'breakfast_chai';
  if (cat === 'groceries') return 'groceries';
  return 'impulse_misc';
}

export function mapBucketToReviewCategory(
  bucket: 'breakfast_chai' | 'auto_commute' | 'groceries' | 'impulse_misc'
): ReviewCategoryKey {
  if (bucket === 'breakfast_chai') return 'snacks_chai';
  if (bucket === 'auto_commute') return 'auto_travel';
  if (bucket === 'groceries') return 'groceries';
  return 'other';
}

export interface MicroSpendOptions {
  payeeRules?: PayeeRuleMap;
  excludedTxIds?: ReadonlySet<string>;
  confirmedAutoTxIds?: ReadonlySet<string>;
  walletSplits?: Record<string, WalletCashSplit>;
}

/**
 * Deterministic detection & clustering engine for daily Indian UPI & cash micro-spends
 * (₹10–₹200 transactions plus hidden UPI Lite / Wallet / ATM Cash top-up buckets).
 */
export function analyzeMicroSpends(
  analysis: StatementAnalysis,
  options: MicroSpendOptions = {}
): MicroSpendSummary {
  const rules = options.payeeRules ?? {};
  const excludedTxIds = options.excludedTxIds ?? new Set<string>();
  const confirmedAutoTxIds = options.confirmedAutoTxIds ?? new Set<string>();
  const walletSplits = options.walletSplits ?? {};

  const tagsByTxId: Record<string, MicroSpendTag> = {};
  const walletCashItems: WalletCashBucketItem[] = [];

  // Pre-collect eligible micro-spends (₹1–₹200 debits excluding SIPs, subscriptions, net-zero pairs)
  const microTxs: Array<{
    tx: CategorisedTransaction;
    payeeName: string;
    payeeKey: string;
    signals: UpiSignalInfo;
  }> = [];

  // Track monthly payee counts for recurring small ticket heuristic
  const monthlyPayeeCounts = new Map<string, number>();

  for (const tx of analysis.transactions) {
    if (excludedTxIds.has(tx.id)) continue;
    if (tx.debitPaise <= 0 || tx.isSip) continue;

    // Detect UPI Lite / Wallet / ATM Cash top-ups regardless of size (typically ₹500–₹2,000+)
    const walletKind = detectWalletCashKind(tx.description);
    if (walletKind && tx.debit >= 200) {
      walletCashItems.push({
        txId: tx.id,
        date: tx.date,
        description: tx.description,
        merchant: tx.merchant,
        amount: tx.debit,
        kind: walletKind,
        split: walletSplits[tx.id] ?? null,
      });
      continue;
    }

    if (tx.debitPaise > MICRO_SPEND_MAX_PAISE) continue;
    if (tx.isSubscription) continue;

    const payeeName = resolvePayeeName(tx);
    const payeeKey = normalizePayeeKey(payeeName) || `tx_${tx.id}`;
    const signals = extractUpiSignals(tx);

    const monthPayeeKey = `${getMonthKey(tx.date)}|${payeeKey}`;
    monthlyPayeeCounts.set(monthPayeeKey, (monthlyPayeeCounts.get(monthPayeeKey) ?? 0) + 1);

    microTxs.push({ tx, payeeName, payeeKey, signals });
  }

  // Group by payeeKey for Recurring Payee Clusters
  const byPayee = new Map<string, typeof microTxs>();
  for (const entry of microTxs) {
    const list = byPayee.get(entry.payeeKey) ?? [];
    list.push(entry);
    byPayee.set(entry.payeeKey, list);
  }

  // Detect one-off P2P commute pattern: >= 5 payments/month in ₹30–₹180 to unique individuals
  const oneOffP2PCandidatesByMonth = new Map<string, typeof microTxs>();
  for (const entry of microTxs) {
    const group = byPayee.get(entry.payeeKey) ?? [];
    const rule = rules[entry.payeeKey] ?? (entry.signals.vpa ? rules[normalizePayeeKey(entry.signals.vpa)] : undefined);
    if (rule) continue;
    if (confirmedAutoTxIds.has(entry.tx.id)) continue;

    const combinedText = `${entry.tx.merchant} ${entry.tx.description}`;
    if (
      TEA_BREAKFAST_PATTERN.test(combinedText) ||
      COMMUTE_KEYWORD_PATTERN.test(combinedText) ||
      GROCERY_KEYWORD_PATTERN.test(combinedText)
    ) {
      continue;
    }

    const inAutoAmountBand = entry.tx.debit >= 30 && entry.tx.debit <= 180;
    const isOneOffOrRare = group.length <= 2;
    const isP2POrPerson =
      entry.signals.handleType === 'p2p' || isPersonLikePayeeName(entry.payeeName);

    if (inAutoAmountBand && isOneOffOrRare && isP2POrPerson && entry.signals.isWeekday) {
      const mKey = getMonthKey(entry.tx.date);
      const list = oneOffP2PCandidatesByMonth.get(mKey) ?? [];
      list.push(entry);
      oneOffP2PCandidatesByMonth.set(mKey, list);
    }
  }

  const suspectedAutoTxIds = new Set<string>();
  const suspectedAutoEntries: typeof microTxs = [];
  const suspectedAutoUniqueNames = new Set<string>();

  for (const [, list] of oneOffP2PCandidatesByMonth.entries()) {
    const uniquePayees = new Set(list.map((e) => e.payeeKey));
    if (uniquePayees.size >= 5) {
      for (const item of list) {
        suspectedAutoTxIds.add(item.tx.id);
        suspectedAutoEntries.push(item);
        suspectedAutoUniqueNames.add(item.payeeName);
      }
    }
  }

  // Classify every micro-spend transaction with confidence
  let totalMicroPaise = 0;
  let autoPaise = 0;
  let breakfastPaise = 0;
  let miscPaise = 0;

  const recurringPayeeClusters: RecurringPayeeCluster[] = [];
  const seenRecurringPayees = new Set<string>();

  for (const entry of microTxs) {
    const { tx, payeeName, payeeKey, signals } = entry;
    const combinedText = `${tx.merchant} ${tx.description}`;
    const vpaRuleKey = signals.vpa ? normalizePayeeKey(signals.vpa) : '';
    const savedRule = rules[payeeKey] ?? (vpaRuleKey ? rules[vpaRuleKey] : undefined);
    const monthCount = monthlyPayeeCounts.get(`${getMonthKey(tx.date)}|${payeeKey}`) ?? 1;

    let bucket: MicroSpendBucket = 'impulse_misc';
    let confidence: MicroSpendConfidence = 'medium';
    let reason: MicroSpendTag['reason'] = 'impulse_misc';
    let isUserConfirmed = false;

    if (savedRule) {
      bucket = mapReviewCategoryToBucket(savedRule);
      confidence = 'high';
      reason = 'user_memory';
      isUserConfirmed = true;
    } else if (confirmedAutoTxIds.has(tx.id)) {
      bucket = 'auto_commute';
      confidence = 'high';
      reason = 'user_memory';
      isUserConfirmed = true;
    } else if (COMMUTE_KEYWORD_PATTERN.test(combinedText)) {
      bucket = 'auto_commute';
      confidence = 'high';
      reason = 'commute_keyword';
    } else if (TEA_BREAKFAST_PATTERN.test(combinedText)) {
      bucket = 'breakfast_chai';
      confidence = 'high';
      reason = 'tea_breakfast_keyword';
    } else if (GROCERY_KEYWORD_PATTERN.test(combinedText)) {
      bucket = 'groceries';
      confidence = 'high';
      reason = 'grocery_keyword';
    } else if (suspectedAutoTxIds.has(tx.id)) {
      bucket = 'auto_commute';
      confidence = 'needs_review';
      reason = 'commute_pattern';
    } else if (tx.debit <= 100 && monthCount >= 3) {
      bucket = 'breakfast_chai';
      confidence = signals.isMorningWindow ? 'high' : 'needs_review';
      reason = 'recurring_small';
    } else if (signals.isMorningWindow && tx.debit <= 150) {
      bucket = 'breakfast_chai';
      confidence = 'medium';
      reason = 'morning_window';
    } else if (tx.debit <= 100 && signals.handleType === 'merchant_qr') {
      bucket = 'breakfast_chai';
      confidence = 'medium';
      reason = 'impulse_misc';
    } else {
      bucket = 'impulse_misc';
      confidence = 'medium';
      reason = 'impulse_misc';
    }

    tagsByTxId[tx.id] = {
      txId: tx.id,
      date: tx.date,
      amount: tx.debit,
      amountPaise: tx.debitPaise,
      payeeName,
      payeeKey,
      merchant: tx.merchant,
      description: tx.description,
      bucket,
      confidence,
      reason,
      signals,
      isUserConfirmed,
    };

    // Build Recurring Payee Clusters for >= 3 payments to the same unconfirmed payee
    const group = byPayee.get(payeeKey) ?? [];
    if (
      !savedRule &&
      !seenRecurringPayees.has(payeeKey) &&
      group.length >= 3 &&
      !COMMUTE_KEYWORD_PATTERN.test(combinedText) &&
      !TEA_BREAKFAST_PATTERN.test(combinedText) &&
      !GROCERY_KEYWORD_PATTERN.test(combinedText)
    ) {
      seenRecurringPayees.add(payeeKey);
      const sumPaise = group.reduce((s, g) => s + g.tx.debitPaise, 0);
      const total = Math.round(sumPaise) / 100;
      const avg = roundINR(total / group.length);
      const hasMorning = group.some((g) => g.signals.isMorningWindow);

      recurringPayeeClusters.push({
        id: `cluster-payee-${payeeKey}`,
        payeeKey,
        payeeName,
        vpa: signals.vpa,
        txIds: group.map((g) => g.tx.id),
        count: group.length,
        total: roundINR(total),
        avg,
        suggestedBucket: avg <= 100 || hasMorning ? 'breakfast_chai' : 'groceries',
        reason: hasMorning ? 'Morning window repeat' : 'Recurring small ticket',
      });
    }

    totalMicroPaise += tx.debitPaise;
    if (bucket === 'auto_commute') {
      autoPaise += tx.debitPaise;
    } else if (bucket === 'breakfast_chai') {
      breakfastPaise += tx.debitPaise;
    } else {
      miscPaise += tx.debitPaise;
    }
  }

  // Incorporate user-split UPI Lite / Wallet / ATM Cash top-ups into the breakdown
  let walletCashTotal = 0;
  let walletCashAllocated = 0;
  for (const item of walletCashItems) {
    if (item.split) {
      autoPaise += Math.round(item.split.auto_commute * 100);
      breakfastPaise += Math.round(item.split.breakfast_chai * 100);
      miscPaise += Math.round(item.split.impulse_misc * 100);
      const splitSum =
        item.split.auto_commute + item.split.breakfast_chai + item.split.impulse_misc;
      totalMicroPaise += Math.round(splitSum * 100);
      walletCashAllocated += splitSum;
    } else {
      walletCashTotal += item.amount;
    }
  }

  recurringPayeeClusters.sort((a, b) => b.total - a.total);

  const suspectedAutoCluster: AutoCommuteCluster | null =
    suspectedAutoEntries.length >= 5
      ? {
          id: 'cluster-suspected-auto',
          txIds: suspectedAutoEntries.map((e) => e.tx.id),
          uniquePayees: suspectedAutoUniqueNames.size,
          count: suspectedAutoEntries.length,
          total: roundINR(
            suspectedAutoEntries.reduce((sum, e) => sum + e.tx.debitPaise, 0) / 100
          ),
          avg: roundINR(
            suspectedAutoEntries.reduce((sum, e) => sum + e.tx.debitPaise, 0) /
              100 /
              suspectedAutoEntries.length
          ),
          payees: [...suspectedAutoUniqueNames].slice(0, 8),
        }
      : null;

  const autoAmount = roundINR(autoPaise / 100);
  const breakfastAmount = roundINR(breakfastPaise / 100);
  const miscAmount = roundINR(miscPaise / 100);
  const totalMicroSpent = roundINR(totalMicroPaise / 100);

  const spanDays = Math.max(1, analysis.spanDays || analysis.monthsCovered * 30 || 30);
  const dailyAvg = Math.round(totalMicroSpent / spanDays);
  const annualizedPace = Math.round((totalMicroSpent / spanDays) * 365);

  const denom = Math.max(1, autoAmount + breakfastAmount + miscAmount);
  const breakdownPct: MicroSpendBreakdown = {
    auto_commute: totalMicroSpent > 0 ? Math.round((autoAmount / denom) * 100) : 0,
    breakfast_chai: totalMicroSpent > 0 ? Math.round((breakfastAmount / denom) * 100) : 0,
    impulse_misc: totalMicroSpent > 0 ? Math.round((miscAmount / denom) * 100) : 0,
  };

  const unsplitWalletCount = walletCashItems.filter((w) => !w.split).length;
  const needsReviewCount =
    recurringPayeeClusters.length + (suspectedAutoCluster ? 1 : 0) + unsplitWalletCount;

  return {
    totalMicroSpent,
    txCount: microTxs.length,
    spanDays,
    dailyAvg,
    annualizedPace,
    breakdown: {
      auto_commute: autoAmount,
      breakfast_chai: breakfastAmount,
      impulse_misc: miscAmount,
    },
    breakdownPct,
    walletCashTotal: roundINR(walletCashTotal),
    walletCashAllocated: roundINR(walletCashAllocated),
    walletCashItems,
    recurringPayeeClusters,
    suspectedAutoCluster,
    needsReviewCount,
    tagsByTxId,
  };
}
