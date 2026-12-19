import type { StatementAnalysis, ExtractedStatement } from '@shared/types';

export type StatementFormat = 'bank_pdf' | 'gpay_pdf' | 'phonepe_pdf' | 'paytm_pdf';

export type StatementSourceType = 'bank_pdf' | 'upi_app_pdf';

export interface RawExtractedTransaction {
  id: string;
  date: string;           // ISO YYYY-MM-DD
  time?: string;          // HH:mm (present in GPay/PhonePe/Paytm PDFs)
  rawNarration: string;
  payeeName: string;
  upiId?: string;         // e.g. paytmqr281...@paytm, q8291...@ybl, name@oksbi
  upiRrn?: string;        // 12-digit UPI reference ID for deduplication
  userNote?: string;      // UPI remark if present
  amount: number;
  direction: 'debit' | 'credit';
  runningBalance?: number;
  sourceType: StatementSourceType;
}

export interface StatementFormatMetadata {
  format: StatementFormat;
  sourceType: StatementSourceType;
  institutionName: string;
  statementPeriod: string;
  openingBalance: number | null;
  closingBalance: number | null;
  transactionCount: number;
  rrnExtractedCount: number;
  vpaExtractedCount: number;
  timeExtractedCount: number;
  detectedFrom: 'content_hints' | 'model' | 'default';
}

export interface StatementAnalyzeResponse {
  metadata: StatementFormatMetadata;
  rawTransactions: RawExtractedTransaction[];
  extracted: ExtractedStatement;
  analysis: StatementAnalysis;
}

export interface DeduplicationStats {
  totalInput: number;
  uniqueCount: number;
  duplicatesRemoved: number;
  mergedByRrn: number;
  mergedByHeuristic: number;
  bankSourceCount: number;
  upiAppSourceCount: number;
}

export interface MergedStatementDataset {
  transactions: RawExtractedTransaction[];
  stats: DeduplicationStats;
  formats: StatementFormat[];
}
