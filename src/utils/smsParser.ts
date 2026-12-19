import type { RawExtractedTransaction } from '../types/statement.js';
import {
  extractTimeHHmm,
  extractUpiRrn,
  extractUpiVpa,
  maskStatementPii,
} from './statementParser.js';

export interface SmsParseResult {
  transactions: RawExtractedTransaction[];
  parsedCount: number;
  skippedCount: number;
}

const AMOUNT_REGEX =
  /(?:rs\.?|inr|₹)\s*([0-9][0-9,]*(?:\.[0-9]{1,2})?)/i;

const DEBIT_HINT_REGEX =
  /\b(debited|spent|paid|sent|withdrawn|purchase|txn\s+of|dr\b|charged)\b/i;

const CREDIT_HINT_REGEX =
  /\b(credited|received|deposited|refund|salary|cashback|reversed|cr\b)\b/i;

const DATE_SHORT_REGEX =
  /\b(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})\b/;

const DATE_MON_REGEX =
  /\b(\d{1,2})[\s/-](jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*[\s/-](\d{2,4})\b/i;

const BALANCE_REGEX =
  /\b(?:avl\s*bal|avbl\s*bal|avail(?:able)?\s*bal(?:ance)?|bal(?:ance)?)\s*[:-]?\s*(?:rs\.?|inr|₹)?\s*([0-9][0-9,]*(?:\.[0-9]{1,2})?)/i;

const PAYEE_TO_REGEX =
  /\b(?:to\s+vpa|paid\s+to|sent\s+to|transferred\s+to|info\s*[:-]|at|to)\s+([A-Za-z0-9][A-Za-z0-9 .@&'_-]{1,42}?)(?=\s+(?:on|via|ref|upi|utr|avl|bal|not\s+you|if\s+not|from|for|through|call|\(|$)|\.\s|$)/i;

const PAYEE_FROM_REGEX =
  /\b(?:from\s+vpa|received\s+from|from)\s+([A-Za-z0-9][A-Za-z0-9 .@&'_-]{1,42}?)(?=\s+(?:on|via|ref|upi|utr|avl|bal|not\s+you|if\s+not|to|for|through|\(|$)|\.\s|$)/i;

const MONTH_NUM: Record<string, string> = {
  jan: '01',
  feb: '02',
  mar: '03',
  apr: '04',
  may: '05',
  jun: '06',
  jul: '07',
  aug: '08',
  sep: '09',
  sept: '09',
  oct: '10',
  nov: '11',
  dec: '12',
};

function parseAmount(raw: string): number | null {
  const num = Number(raw.replace(/,/g, ''));
  if (!Number.isFinite(num) || num <= 0) return null;
  return Math.round(num * 100) / 100;
}

function parseSmsDate(line: string, fallbackIsoDate: string): string {
  const shortMatch = line.match(DATE_SHORT_REGEX);
  if (shortMatch) {
    const day = Number(shortMatch[1]);
    const month = Number(shortMatch[2]);
    let year = Number(shortMatch[3]);
    if (year < 100) year += 2000;
    if (month >= 1 && month <= 12 && day >= 1 && day <= 31 && year >= 2000 && year <= 2100) {
      return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    }
  }

  const monMatch = line.match(DATE_MON_REGEX);
  if (monMatch) {
    const day = Number(monMatch[1]);
    const monthKey = monMatch[2]!.toLowerCase().slice(0, 4);
    const monthStr = MONTH_NUM[monthKey] ?? MONTH_NUM[monthKey.slice(0, 3)];
    let year = Number(monMatch[3]);
    if (year < 100) year += 2000;
    if (monthStr && day >= 1 && day <= 31 && year >= 2000 && year <= 2100) {
      return `${year}-${monthStr}-${String(day).padStart(2, '0')}`;
    }
  }

  return fallbackIsoDate;
}

function cleanPayeeCandidate(raw: string | undefined, vpa: string | undefined): string {
  if (raw) {
    const cleaned = raw
      .replace(/\b(?:a\/c|acct|account|xx+\d*|\*+\d*|vpa)\b/gi, '')
      .replace(/\s+/g, ' ')
      .trim();
    if (cleaned.length >= 2 && !/^(?:your|bank|upi|card)$/i.test(cleaned)) {
      return maskStatementPii(cleaned).slice(0, 48);
    }
  }
  if (vpa) {
    const localPart = vpa.split('@')[0] ?? vpa;
    return localPart.replace(/[._-]+/g, ' ').trim().slice(0, 40) || vpa;
  }
  return 'UPI / Bank Alert';
}

/**
 * Deterministically parses pasted Indian bank SMS alerts and UPI notification lines
 * into enriched `RawExtractedTransaction[]` with PII masked and 12-digit RRNs extracted.
 */
export function parseSmsAlertsText(
  rawText: string,
  options?: { fallbackDate?: string }
): SmsParseResult {
  const fallbackIsoDate =
    options?.fallbackDate ?? new Date().toISOString().slice(0, 10);

  const lines = rawText
    .split(/\r?\n+/)
    .map((l) => l.replace(/\s+/g, ' ').trim())
    .filter((l) => l.length > 0);

  const transactions: RawExtractedTransaction[] = [];
  let skippedCount = 0;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]!;
    const amtMatch = line.match(AMOUNT_REGEX);
    if (!amtMatch || !amtMatch[1]) {
      skippedCount += 1;
      continue;
    }

    const amount = parseAmount(amtMatch[1]);
    if (amount === null) {
      skippedCount += 1;
      continue;
    }

    const hasCredit = CREDIT_HINT_REGEX.test(line);
    const hasDebit = DEBIT_HINT_REGEX.test(line);
    if (!hasCredit && !hasDebit) {
      skippedCount += 1;
      continue;
    }

    const direction: 'debit' | 'credit' =
      hasCredit && !hasDebit
        ? 'credit'
        : hasDebit && !hasCredit
          ? 'debit'
          : line.search(CREDIT_HINT_REGEX) < line.search(DEBIT_HINT_REGEX)
            ? 'credit'
            : 'debit';

    const date = parseSmsDate(line, fallbackIsoDate);
    const time = extractTimeHHmm(line);
    const upiRrn = extractUpiRrn(line);
    const upiId = extractUpiVpa(line);

    const payeeMatch =
      direction === 'credit'
        ? line.match(PAYEE_FROM_REGEX) ?? line.match(PAYEE_TO_REGEX)
        : line.match(PAYEE_TO_REGEX) ?? line.match(PAYEE_FROM_REGEX);

    const payeeName = cleanPayeeCandidate(payeeMatch?.[1], upiId);
    const balMatch = line.match(BALANCE_REGEX);
    const runningBalance = balMatch?.[1] ? parseAmount(balMatch[1]) ?? undefined : undefined;
    const maskedNarration = maskStatementPii(line);

    const tx: RawExtractedTransaction = {
      id: `sms-${date}-${i}-${upiRrn ? upiRrn.slice(-4) : Math.round(amount * 100)}`,
      date,
      rawNarration: maskedNarration,
      payeeName,
      amount,
      direction,
      sourceType: upiId || upiRrn ? 'upi_app_pdf' : 'bank_pdf',
    };
    if (time) tx.time = time;
    if (upiId) tx.upiId = upiId;
    if (upiRrn) tx.upiRrn = upiRrn;
    if (runningBalance !== undefined) tx.runningBalance = runningBalance;

    transactions.push(tx);
  }

  return {
    transactions,
    parsedCount: transactions.length,
    skippedCount,
  };
}

export const SAMPLE_SMS_ALERTS = [
  'Rs.45.00 debited from A/c XX1234 on 19-12-26 at 08:42 AM to VPA paytmqr2810@paytm (UPI Ref 609812345678). Avl Bal: Rs.24,120.50',
  'INR 60.00 paid to ramesh.auto@oksbi via UPI on 19-12-26 09:15 AM. Ref No 609812345679. Not you? Call bank.',
  'Rs.320.00 spent at Swiggy on 19-12-26 13:20 via UPI Ref 609812345680. Avl Bal Rs.23,740.50',
  'Rs.2,500.00 credited to A/c XX1234 from freelance.client@okaxis on 18-12-26 UPI Ref 609812345681.',
].join('\n');
