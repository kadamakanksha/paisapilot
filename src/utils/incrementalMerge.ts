import type {
  DeduplicationStats,
  RawExtractedTransaction,
  StatementFormat,
} from '../types/statement.js';
import { mergeAndDeduplicateTransactions } from './statementParser.js';

export interface IncrementalMergeResult {
  transactions: RawExtractedTransaction[];
  addedCount: number;
  duplicatesSkipped: number;
  mergedByRrn: number;
  mergedByComposite: number;
  stats: DeduplicationStats;
  formats: StatementFormat[];
}

function normalizePayeeKey(payee: string): string {
  return payee
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 32);
}

function compositeKey(tx: RawExtractedTransaction): string {
  const amtPaise = Math.round(tx.amount * 100);
  return `${tx.date}|${tx.direction}|${amtPaise}|${normalizePayeeKey(tx.payeeName)}`;
}

function dateAmountDirectionKey(tx: RawExtractedTransaction): string {
  const amtPaise = Math.round(tx.amount * 100);
  return `${tx.date}|${tx.direction}|${amtPaise}`;
}

/**
 * Incrementally merges incoming transactions (from Account Aggregator,
 * Gmail Bank Alerts, Email Webhook, or Quick SMS Paste) into existing app state
 * WITHOUT wiping prior months' history.
 *
 * Deduplicates strictly using:
 * 1. Exact 12-digit `upiRrn` (NPCI reference ID) — enriching AA rows with Gmail time/VPA
 *    while preserving AA verified `runningBalance`, OR
 * 2. Exact composite `(date + exact amount + direction + normalized payee)`, OR
 * 3. Cross-source `(date + exact amount + direction)` when at least one side lacks an RRN
 *    (so two legitimate same-day chai payments from the same source are never collapsed).
 */
export function mergeTransactionsIncremental(params: {
  existing: RawExtractedTransaction[];
  existingFormats: StatementFormat[];
  incoming: RawExtractedTransaction[];
  incomingFormat: StatementFormat;
}): IncrementalMergeResult {
  const { existing, existingFormats, incoming, incomingFormat } = params;

  const existingRrns = new Set<string>();
  const existingComposites = new Set<string>();
  const existingCrossSourceByAmount = new Map<string, { sourceType: string; hasRrn: boolean }>();

  for (const tx of existing) {
    const hasValidRrn = Boolean(tx.upiRrn && /^\d{12}$/.test(tx.upiRrn));
    if (hasValidRrn && tx.upiRrn) {
      existingRrns.add(tx.upiRrn);
    }
    existingComposites.add(compositeKey(tx));
    const amtKey = dateAmountDirectionKey(tx);
    if (!existingCrossSourceByAmount.has(amtKey)) {
      existingCrossSourceByAmount.set(amtKey, { sourceType: tx.sourceType, hasRrn: hasValidRrn });
    }
  }

  let duplicatesSkipped = 0;
  let mergedByRrn = 0;
  let mergedByComposite = 0;
  const freshToMerge: RawExtractedTransaction[] = [];

  for (const tx of incoming) {
    const rrn = tx.upiRrn?.trim();
    const hasValidRrn = Boolean(rrn && /^\d{12}$/.test(rrn));
    const cKey = compositeKey(tx);
    const amtKey = dateAmountDirectionKey(tx);

    if (hasValidRrn && rrn && existingRrns.has(rrn)) {
      duplicatesSkipped += 1;
      mergedByRrn += 1;
      // Still pass through mergeAndDeduplicateTransactions so richer fields (time, VPA) enrich AA rows
      freshToMerge.push(tx);
      continue;
    }

    if (existingComposites.has(cKey)) {
      // Exact same date + amount + direction + payee already present
      const existingHasDifferentRrn = hasValidRrn && !existingRrns.has(rrn!);
      if (!existingHasDifferentRrn) {
        duplicatesSkipped += 1;
        mergedByComposite += 1;
        continue;
      }
    }

    // Cross-source (AA vs Gmail alert) exact date + exact amount + direction fallback when one lacks RRN
    const crossCandidate = existingCrossSourceByAmount.get(amtKey);
    if (
      crossCandidate &&
      crossCandidate.sourceType !== tx.sourceType &&
      (!crossCandidate.hasRrn || !hasValidRrn)
    ) {
      duplicatesSkipped += 1;
      mergedByComposite += 1;
      // Skip duplicate addition so totals never double-count; keep original authoritative row
      continue;
    }

    if (hasValidRrn && rrn) {
      existingRrns.add(rrn);
    }
    existingComposites.add(cKey);
    if (!existingCrossSourceByAmount.has(amtKey)) {
      existingCrossSourceByAmount.set(amtKey, { sourceType: tx.sourceType, hasRrn: hasValidRrn });
    }
    freshToMerge.push(tx);
  }

  const combined = mergeAndDeduplicateTransactions([
    {
      format: existingFormats[0] ?? 'bank_pdf',
      transactions: existing,
    },
    {
      format: incomingFormat,
      transactions: freshToMerge,
    },
  ]);

  const formats = [...new Set([...existingFormats, incomingFormat])];
  const addedCount = Math.max(0, combined.transactions.length - existing.length);

  return {
    transactions: combined.transactions,
    addedCount,
    duplicatesSkipped,
    mergedByRrn,
    mergedByComposite,
    stats: {
      ...combined.stats,
      duplicatesRemoved: duplicatesSkipped,
      mergedByRrn,
      mergedByHeuristic: mergedByComposite,
    },
    formats,
  };
}
