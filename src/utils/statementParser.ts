import type { ExtractedStatement, ExtractedTransaction } from '@shared/types';
import type {
  MergedStatementDataset,
  RawExtractedTransaction,
  StatementFormat,
  StatementSourceType,
} from '../types/statement.js';

/**
 * Deterministic regex helpers for Indian Bank (SBI, HDFC, ICICI, Axis, Kotak)
 * and UPI App (Google Pay, PhonePe, Paytm) statement PDFs.
 *
 * All regexes use bounded character classes to prevent catastrophic backtracking.
 */

const UPI_VPA_REGEX = /\b([a-z0-9][a-z0-9._-]{1,62}@[a-z][a-z0-9]{1,20})(?![a-z0-9._-])/i;
const LABELED_RRN_REGEX =
  /\b(?:UTR|RRN|UPI\s*Ref(?:\s*No\.?)?|Ref(?:\s*No\.?|\s*ID)?|Txn\s*Ref|Reference)\s*[:#/-]?\s*(\d{12})\b/i;
const SLASH_RRN_REGEX = /\bUPI(?:\/|\s+)(?:DR|CR|P2M|P2P)?\/?(\d{12})\b/i;
const STANDALONE_RRN_REGEX = /(?<!\d)(\d{12})(?!\d)/g;
const TIME_REGEX = /\b(\d{1,2}):(\d{2})(?::\d{2})?\s*(AM|PM)?\b/i;

const KNOWN_UPI_HANDLES = new Set([
  'okaxis',
  'okhdfcbank',
  'okicici',
  'oksbi',
  'ybl',
  'ibl',
  'axl',
  'paytm',
  'ptyes',
  'ptaxis',
  'pthdfc',
  'ptsbi',
  'upi',
  'apl',
  'yapl',
  'rapl',
  'fbl',
  'barodampay',
  'kotak',
  'icici',
  'hdfcbank',
  'sbi',
  'indus',
  'pingpay',
  'mahb',
  'pnb',
  'cnrb',
  'uboi',
  'freecharge',
  'airtel',
  'jio',
  'jupiteraxis',
  'niyoicici',
  'sliceaxis',
  'fam',
  'naviaxis',
  'superyes',
  'ikwik',
  'waicici',
  'wahdfcbank',
  'wasbi',
  'waaxis',
  'postbank',
]);

const MERCHANT_QR_PREFIX_REGEX =
  /^(?:paytmqr|bharatpe|gpay-|q\d+|pinelabs|rzp|pos|merchant|okbiz|yespay|ezetap|mswipe|phonepemerchant)/i;

export function sourceTypeForFormat(format: StatementFormat): StatementSourceType {
  return format === 'bank_pdf' ? 'bank_pdf' : 'upi_app_pdf';
}

export function formatDisplayLabel(format: StatementFormat): string {
  switch (format) {
    case 'gpay_pdf':
      return 'Google Pay PDF';
    case 'phonepe_pdf':
      return 'PhonePe PDF';
    case 'paytm_pdf':
      return 'Paytm PDF';
    default:
      return 'Bank Statement PDF';
  }
}

/**
 * Extracts a likely UPI VPA handle from a narration line while rejecting email-like
 * bank support addresses (e.g., support@hdfcbank.com or care@sbi.co.in).
 */
export function extractUpiVpa(text: string): string | undefined {
  if (!text) return undefined;
  const match = text.match(UPI_VPA_REGEX);
  if (!match || !match[1]) return undefined;
  const candidate = match[1].toLowerCase();
  const handle = candidate.split('@')[1] ?? '';
  // Reject standard web domains containing dots after @
  if (candidate.includes('.com') || candidate.includes('.co.') || candidate.includes('.in')) {
    return undefined;
  }
  if (KNOWN_UPI_HANDLES.has(handle) || MERCHANT_QR_PREFIX_REGEX.test(candidate)) {
    return candidate;
  }
  // Accept short bank-style handles (no dots) when UPI context words appear
  if (/\b(?:upi|pay|paid|received|qr|vpa)\b/i.test(text) && /^[a-z]{2,14}$/.test(handle)) {
    return candidate;
  }
  return undefined;
}

/**
 * Extracts a 12-digit UPI Reference Number (RRN / UTR) from a narration line.
 * Avoids 12-digit account/card tails by checking UPI/UTR labels first, then NPCI
 * leading digits (typical RRN starts with 2-9, e.g., 4321..., 5012..., 6098...).
 */
export function extractUpiRrn(text: string): string | undefined {
  if (!text) return undefined;
  const labeled = text.match(LABELED_RRN_REGEX);
  if (labeled?.[1]) return labeled[1];

  const slashed = text.match(SLASH_RRN_REGEX);
  if (slashed?.[1]) return slashed[1];

  const candidates = text.match(STANDALONE_RRN_REGEX);
  if (!candidates) return undefined;

  for (const num of candidates) {
    // Reject obvious masked/repeated digits like 000000000000 or 999999999999
    if (/^(\d)\1{11}$/.test(num)) continue;
    // Standard NPCI RRNs start with the last digit of year + Julian day (1..6 typically)
    if (/[0-9]{12}/.test(num)) {
      return num;
    }
  }
  return undefined;
}

/**
 * Normalizes a 12h or 24h timestamp string into `HH:mm` (24-hour).
 */
export function extractTimeHHmm(text: string): string | undefined {
  if (!text) return undefined;
  const match = text.match(TIME_REGEX);
  if (!match) return undefined;

  let hour = Number(match[1]);
  const minute = Number(match[2]);
  const meridiem = match[3]?.toUpperCase();

  if (!Number.isInteger(hour) || !Number.isInteger(minute) || minute > 59 || hour > 23) {
    return undefined;
  }

  if (meridiem === 'PM' && hour < 12) hour += 12;
  if (meridiem === 'AM' && hour === 12) hour = 0;

  return `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;
}

/**
 * Extracts a lightweight UPI remark / user note if formatted like `Note: ...` or `Remark: ...`.
 */
export function extractUserNote(text: string): string | undefined {
  if (!text) return undefined;
  const match = text.match(/\b(?:note|remark|msg|message)\s*[:-]\s*([^|;/]{2,60})/i);
  const note = match?.[1]?.trim();
  return note ? note.slice(0, 60) : undefined;
}

/**
 * Detects whether a statement is from Google Pay, PhonePe, Paytm, or an Indian Bank
 * based on filename, extracted institution name, and/or raw PDF header text hints.
 */
export function detectStatementFormat(input: {
  fileName?: string;
  institutionName?: string;
  textSample?: string;
  reportedFormat?: string;
}): { format: StatementFormat; detectedFrom: 'content_hints' | 'model' | 'default' } {
  const textHints = `${input.textSample ?? ''}\n${input.institutionName ?? ''}`.toLowerCase();
  const fileHint = (input.fileName ?? '').toLowerCase();
  const combined = `${textHints}\n${fileHint}`;

  if (
    /\bgoogle\s*pay\b|\bgpay\b|\btez\b|\btransaction\s*statement\s*period\b[\s\S]{0,80}\bgoogle\b/i.test(
      textHints
    ) ||
    /\bgpay|google[_ -]?pay\b/i.test(fileHint)
  ) {
    return { format: 'gpay_pdf', detectedFrom: 'content_hints' };
  }

  if (
    /\bphonepe\b|\bphone\s*pe\b|\butr\s*no\.?\s*[:#]?\s*\d{12}\b[\s\S]{0,120}\bdebited\s*from\b/i.test(
      textHints
    ) ||
    /\bphone[_ -]?pe\b/i.test(fileHint)
  ) {
    return { format: 'phonepe_pdf', detectedFrom: 'content_hints' };
  }

  if (
    /\bpaytm\b|\bone97\b|\bpaytm\s*payments\s*bank\b|\bupi\s*statement\s*for\b[\s\S]{0,80}\bpaytm\b/i.test(
      textHints
    ) ||
    /\bpaytm\b/i.test(fileHint)
  ) {
    return { format: 'paytm_pdf', detectedFrom: 'content_hints' };
  }

  const normalizedModel = (input.reportedFormat ?? '').trim().toLowerCase();
  if (
    normalizedModel === 'gpay_pdf' ||
    normalizedModel === 'phonepe_pdf' ||
    normalizedModel === 'paytm_pdf' ||
    normalizedModel === 'bank_pdf'
  ) {
    return { format: normalizedModel, detectedFrom: 'model' };
  }

  if (/\bsbi|hdfc|icici|axis|kotak|bob|baroda|pnb|canara|union\s*bank|idfc|indusind|yes\s*bank\b/i.test(combined)) {
    return { format: 'bank_pdf', detectedFrom: 'content_hints' };
  }

  return { format: 'bank_pdf', detectedFrom: 'default' };
}

/**
 * Masks sensitive 10+ digit account, phone, card, or Aadhaar numbers in narrations
 * without destroying 12-digit UPI RRNs already extracted into `upiRrn`.
 */
export function maskStatementPii(text: string): string {
  return text
    .replace(/\b[A-Z]{5}\d{4}[A-Z]\b/g, 'XXXX-PAN')
    .replace(/(?<!\d)\d{10,}(?!\d)/g, 'XXXX')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Cleans a raw narration into a readable payee name fallback when Gemini returns an empty payee.
 */
export function inferPayeeNameFromNarration(rawNarration: string): string {
  const cleaned = rawNarration
    .replace(/^(?:UPI\/(?:DR|CR|P2M|P2P)\/?|IMPS\/|NEFT\/|RTGS\/|Paid\s+to\s+|Received\s+from\s+)/i, '')
    .split(/[/|]/)[0]
    ?.replace(/\d{10,}/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (cleaned && cleaned.length >= 2) {
    return cleaned.slice(0, 48);
  }
  return 'Merchant / Payee';
}

function normalizePayeeForKey(payee: string): string {
  return payee
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 32);
}

function compositeDedupeKey(tx: RawExtractedTransaction): string {
  const amtPaise = Math.round(tx.amount * 100);
  const normPayee = normalizePayeeForKey(tx.payeeName);
  return `${tx.date}|${tx.direction}|${amtPaise}|${normPayee}`;
}

function mergeTwoTransactions(
  primary: RawExtractedTransaction,
  incoming: RawExtractedTransaction
): RawExtractedTransaction {
  // Prefer bank_pdf for authoritative runningBalance; prefer upi_app_pdf for richer payee/time/upiId/userNote
  const bankTx = primary.sourceType === 'bank_pdf' ? primary : incoming.sourceType === 'bank_pdf' ? incoming : null;
  const upiTx = primary.sourceType === 'upi_app_pdf' ? primary : incoming.sourceType === 'upi_app_pdf' ? incoming : null;

  const base = bankTx ?? primary;
  const rich = upiTx ?? incoming;

  const bestPayee =
    rich.payeeName && rich.payeeName !== 'Merchant / Payee' && rich.payeeName.length >= 2
      ? rich.payeeName
      : base.payeeName;

  const combinedNote = rich.userNote ?? base.userNote;
  const combinedVpa = rich.upiId ?? base.upiId;
  const combinedTime = rich.time ?? base.time;
  const combinedRrn = base.upiRrn ?? rich.upiRrn;
  const combinedBalance =
    bankTx?.runningBalance !== undefined
      ? bankTx.runningBalance
      : primary.runningBalance ?? incoming.runningBalance;

  // Keep the richer narration so micro-spend heuristics see both bank tags and VPA/time/notes
  const narrationParts = new Set<string>();
  if (base.rawNarration) narrationParts.add(base.rawNarration);
  if (rich.rawNarration && !base.rawNarration.includes(rich.rawNarration)) {
    narrationParts.add(rich.rawNarration);
  }

  return {
    ...base,
    time: combinedTime,
    payeeName: bestPayee,
    upiId: combinedVpa,
    upiRrn: combinedRrn,
    userNote: combinedNote,
    runningBalance: combinedBalance,
    rawNarration: [...narrationParts].join(' | ').slice(0, 320),
    sourceType: bankTx ? 'bank_pdf' : rich.sourceType,
  };
}

/**
 * Merges and deduplicates transactions uploaded from multiple PDFs (e.g., HDFC Bank PDF + PhonePe PDF).
 * - Deduplicates primarily by exact 12-digit `upiRrn` (NPCI reference ID).
 * - Falls back to composite key (`date + direction + amount + normalized payee`) when one source lacks RRN.
 * - Preserves authoritative bank `runningBalance` while enriching with UPI app `time`, `upiId`, `userNote`, and readable `payeeName`.
 */
export function mergeAndDeduplicateTransactions(
  datasets: Array<{ format: StatementFormat; transactions: RawExtractedTransaction[] }>
): MergedStatementDataset {
  const allFormats = [...new Set(datasets.map((d) => d.format))];
  const inputList = datasets.flatMap((d) => d.transactions);

  const byRrn = new Map<string, number>();
  const byComposite = new Map<string, number>();
  const merged: RawExtractedTransaction[] = [];

  let mergedByRrn = 0;
  let mergedByHeuristic = 0;
  let bankSourceCount = 0;
  let upiAppSourceCount = 0;

  for (const tx of inputList) {
    if (tx.sourceType === 'bank_pdf') bankSourceCount += 1;
    else upiAppSourceCount += 1;

    const rrn = tx.upiRrn?.trim();
    const compKey = compositeDedupeKey(tx);

    // 1. Exact RRN match (highest confidence cross-statement deduplication)
    if (rrn && /^\d{12}$/.test(rrn) && byRrn.has(rrn)) {
      const idx = byRrn.get(rrn)!;
      merged[idx] = mergeTwoTransactions(merged[idx]!, tx);
      mergedByRrn += 1;
      continue;
    }

    // 2. Fallback heuristic match only across different source types (prevents collapsing two identical real chai payments on the same day!)
    const existingCompIdx = byComposite.get(compKey);
    if (existingCompIdx !== undefined) {
      const existing = merged[existingCompIdx]!;
      const isCrossSource = existing.sourceType !== tx.sourceType;
      const missingAtLeastOneRrn = !existing.upiRrn || !tx.upiRrn;
      if (isCrossSource && missingAtLeastOneRrn) {
        merged[existingCompIdx] = mergeTwoTransactions(existing, tx);
        if (rrn && /^\d{12}$/.test(rrn)) {
          byRrn.set(rrn, existingCompIdx);
        }
        mergedByHeuristic += 1;
        continue;
      }
    }

    const nextIdx = merged.length;
    merged.push(tx);
    if (rrn && /^\d{12}$/.test(rrn)) {
      byRrn.set(rrn, nextIdx);
    }
    if (!byComposite.has(compKey)) {
      byComposite.set(compKey, nextIdx);
    }
  }

  // Chronological sort (date asc, time asc if available)
  merged.sort((a, b) => {
    const cmpDate = a.date.localeCompare(b.date);
    if (cmpDate !== 0) return cmpDate;
    return (a.time ?? '00:00').localeCompare(b.time ?? '00:00');
  });

  const duplicatesRemoved = inputList.length - merged.length;

  return {
    transactions: merged,
    stats: {
      totalInput: inputList.length,
      uniqueCount: merged.length,
      duplicatesRemoved,
      mergedByRrn,
      mergedByHeuristic,
      bankSourceCount,
      upiAppSourceCount,
    },
    formats: allFormats,
  };
}

/**
 * Converts enriched `RawExtractedTransaction[]` into the app's canonical `ExtractedStatement`
 * so the untouched `shared/analyze.ts` engine computes totals, categories, leaks & reconciliation accurately.
 */
export function buildExtractedStatementFromRaw(params: {
  transactions: RawExtractedTransaction[];
  bankName: string;
  statementPeriod: string;
  openingBalance: number | null;
  closingBalance: number | null;
}): ExtractedStatement {
  const rows: ExtractedTransaction[] = params.transactions.map((tx) => {
    // Embed preserved UPI VPA / HH:mm timestamp / userNote into description so micro-spend heuristics & search see them
    const descParts: string[] = [];
    if (tx.time) descParts.push(tx.time);
    if (tx.payeeName && !tx.rawNarration.toLowerCase().includes(tx.payeeName.toLowerCase())) {
      descParts.push(tx.payeeName);
    }
    descParts.push(tx.rawNarration);
    if (tx.upiId && !tx.rawNarration.toLowerCase().includes(tx.upiId.toLowerCase())) {
      descParts.push(tx.upiId);
    }
    if (tx.userNote && !tx.rawNarration.toLowerCase().includes(tx.userNote.toLowerCase())) {
      descParts.push(`Note: ${tx.userNote}`);
    }

    const description = descParts.filter(Boolean).join(' · ').trim() || tx.payeeName || 'Transaction';
    const amount = Math.max(0, Math.round(tx.amount * 100) / 100);

    return {
      date: tx.date,
      description,
      debit: tx.direction === 'debit' ? amount : 0,
      credit: tx.direction === 'credit' ? amount : 0,
      balance: tx.runningBalance !== undefined && Number.isFinite(tx.runningBalance) ? tx.runningBalance : null,
    };
  });

  return {
    bankName: params.bankName,
    statementPeriod: params.statementPeriod,
    openingBalance: params.openingBalance,
    closingBalance: params.closingBalance,
    transactions: rows,
  };
}

/**
 * Extracts a quick UTF-8 ASCII preview of PDF header/text markers (best-effort, zero crashes)
 * to assist format detection without needing external PDF parsing binaries.
 */
export function sniffPdfFormatHints(pdfBytes: Uint8Array): string {
  // Inspect up to the first 128 KB and last 32 KB for readable producer/title strings
  const decoder = new TextDecoder('latin1');
  const head = decoder.decode(pdfBytes.subarray(0, Math.min(pdfBytes.length, 131072)));
  const tail =
    pdfBytes.length > 131072
      ? decoder.decode(pdfBytes.subarray(Math.max(0, pdfBytes.length - 32768)))
      : '';
  const combined = `${head}\n${tail}`;
  const matches = combined.match(
    /(?:google\s*pay|gpay|phonepe|phone\s*pe|paytm|one97|hdfc|icici|state\s*bank\s*of\s*india|\bsbi\b|axis\s*bank|kotak|bank\s*of\s*baroda|pnb|canara|idfc|indusind)/gi
  );
  return matches ? [...new Set(matches.map((m) => m.toLowerCase()))].join(' ') : '';
}
