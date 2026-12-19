import crypto from 'node:crypto';
import { GoogleGenAI } from '@google/genai';
import { analyzeStatement } from '../shared/analyze.js';
import type {
  RawExtractedTransaction,
  StatementAnalyzeResponse,
  StatementFormatMetadata,
} from '../src/types/statement.js';
import {
  buildExtractedStatementFromRaw,
  detectStatementFormat,
  extractTimeHHmm,
  extractUpiRrn,
  extractUpiVpa,
  extractUserNote,
  inferPayeeNameFromNarration,
  maskStatementPii,
  sourceTypeForFormat,
} from '../src/utils/statementParser.js';
import { FREE_TIER_FLASH_LITE_MODEL, FREE_TIER_FLASH_MODEL } from './config.js';
import {
  GeminiServiceError,
  callFreeTierWithRetry,
  mapGeminiError,
  type RetryStep,
} from './gemini.js';

const DUAL_FORMAT_RETRY_PLAN: readonly RetryStep[] = [
  { model: FREE_TIER_FLASH_LITE_MODEL, timeoutMs: 25000 },
  { model: FREE_TIER_FLASH_MODEL, timeoutMs: 20000 },
  { model: FREE_TIER_FLASH_LITE_MODEL, timeoutMs: 25000 },
  { model: FREE_TIER_FLASH_MODEL, timeoutMs: 20000 },
];

const DUAL_FORMAT_SCHEMA = {
  type: 'object',
  properties: {
    statement_format: {
      type: 'string',
      enum: ['bank_pdf', 'gpay_pdf', 'phonepe_pdf', 'paytm_pdf'],
      description:
        'Detected format: gpay_pdf (Google Pay), phonepe_pdf (PhonePe), paytm_pdf (Paytm), or bank_pdf (SBI, HDFC, ICICI, Axis, Kotak, etc.).',
    },
    institution_name: {
      type: 'string',
      description:
        'Name of the bank or UPI app printed on the PDF (e.g. HDFC Bank, State Bank of India, Google Pay, PhonePe, Paytm).',
    },
    statement_period: {
      type: 'string',
      description: 'Statement date range as printed, else empty string.',
    },
    opening_balance: {
      type: 'number',
      description: 'Opening balance in INR if explicitly printed. Omit if not printed.',
    },
    closing_balance: {
      type: 'number',
      description: 'Closing balance in INR if explicitly printed. Omit if not printed.',
    },
    transactions: {
      type: 'array',
      description: 'Every single transaction row across all pages, in chronological or printed order.',
      items: {
        type: 'object',
        properties: {
          date: {
            type: 'string',
            description: 'Transaction date in ISO YYYY-MM-DD format.',
          },
          time: {
            type: 'string',
            description: '24-hour HH:mm time if printed (common in GPay/PhonePe/Paytm PDFs). Omit if absent.',
          },
          raw_narration: {
            type: 'string',
            description:
              'Full transaction narration preserving UPI VPA/QR handles (paytmqr*, bharatpe*, gpay-*, q*@*, name@oksbi), UPI LITE/wallet/ATM labels, and 12-digit UPI RRN/UTR if shown. Mask 10+ digit account/phone/card numbers that are NOT a 12-digit UPI RRN.',
          },
          payee_name: {
            type: 'string',
            description: 'Clean human-readable merchant or recipient name.',
          },
          upi_id: {
            type: 'string',
            description: 'UPI VPA handle if visible (e.g. paytmqr281@paytm, q8291@ybl, name@oksbi).',
          },
          upi_rrn: {
            type: 'string',
            description: '12-digit UPI RRN / UTR reference ID if visible.',
          },
          user_note: {
            type: 'string',
            description: 'User-entered UPI remark/note if printed (common in GPay/PhonePe/Paytm).',
          },
          amount: {
            type: 'number',
            description: 'Positive transaction amount in INR (no currency symbol or commas).',
          },
          direction: {
            type: 'string',
            enum: ['debit', 'credit'],
            description: 'debit for money sent/paid/withdrawn, credit for money received/deposited/refunded.',
          },
          running_balance: {
            type: 'number',
            description: 'Running account balance after this transaction if printed. Omit if absent.',
          },
        },
        required: ['date', 'raw_narration', 'payee_name', 'amount', 'direction'],
      },
    },
  },
  required: ['statement_format', 'transactions'],
};

const DUAL_FORMAT_SYSTEM_INSTRUCTION = `You extract structured transaction rows from BOTH Indian Bank Statement PDFs (SBI, HDFC, ICICI, Axis, Kotak, etc.) AND UPI App Statement PDFs (Google Pay, PhonePe, Paytm) into strict JSON.

Rules:
1. Identify statement_format accurately: "gpay_pdf", "phonepe_pdf", "paytm_pdf", or "bank_pdf".
2. Extract EVERY single transaction across all pages — including tiny ₹10–₹200 payments (auto, chai, nashta, snacks), UPI LITE top-ups, wallet loads, ATM withdrawals, bank charges, and rows near page breaks.
3. Convert dates to ISO YYYY-MM-DD (Indian statements commonly use DD/MM/YYYY, DD-MM-YY, or "12 Nov, 2025").
4. Extract 24-hour "time" (HH:mm) whenever visible (Google Pay, PhonePe, and Paytm PDFs usually print timestamps).
5. Preserve UPI VPA handles (paytmqr*, bharatpe*, gpay-*, q*@*, name@oksbi, @ybl, @ibl, @axl), UPI remarks/notes, and 12-digit UPI RRN/UTR reference IDs in their dedicated fields ("upi_id", "user_note", "upi_rrn").
6. Set "amount" as a strictly positive number and "direction" as "debit" (paid/sent/DR/withdrawn) or "credit" (received/CR/refund/salary).
7. Include "running_balance", "opening_balance", and "closing_balance" ONLY when explicitly printed on the PDF. Never compute or guess them.
8. Skip "Opening Balance", "Closing Balance", "Brought Forward", "Carried Forward", and "Page Total" summary lines.
9. Mask bank account numbers, card numbers, PAN, Aadhaar, and mobile numbers in "raw_narration" with XXXX.
10. Return ONLY valid JSON matching the schema.`;

const MONTH_MAP: Record<string, string> = {
  jan: '01',
  january: '01',
  feb: '02',
  february: '02',
  mar: '03',
  march: '03',
  apr: '04',
  april: '04',
  may: '05',
  jun: '06',
  june: '06',
  jul: '07',
  july: '07',
  aug: '08',
  august: '08',
  sep: '09',
  sept: '09',
  september: '09',
  oct: '10',
  october: '10',
  nov: '11',
  november: '11',
  dec: '12',
  december: '12',
};

function normalizeDateIso(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  const s = raw.replace(/,/g, ' ').trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;

  const dmy = s.match(/^(\d{1,2})[/.\-\s](\d{1,2})[/.\-\s](\d{2,4})$/);
  if (dmy) {
    const day = dmy[1]!.padStart(2, '0');
    const month = dmy[2]!.padStart(2, '0');
    const yr = dmy[3]!.length === 2 ? `20${dmy[3]}` : dmy[3]!;
    return `${yr}-${month}-${day}`;
  }

  const dMonY = s.match(/^(\d{1,2})[\s/-]([A-Za-z]+)[\s/-](\d{2,4})$/);
  if (dMonY) {
    const day = dMonY[1]!.padStart(2, '0');
    const month = MONTH_MAP[dMonY[2]!.toLowerCase()];
    const yr = dMonY[3]!.length === 2 ? `20${dMonY[3]}` : dMonY[3]!;
    if (month) return `${yr}-${month}-${day}`;
  }

  const monDY = s.match(/^([A-Za-z]+)\s+(\d{1,2})\s+(\d{4})$/);
  if (monDY) {
    const month = MONTH_MAP[monDY[1]!.toLowerCase()];
    const day = monDY[2]!.padStart(2, '0');
    if (month) return `${monDY[3]}-${month}-${day}`;
  }

  return s.slice(0, 20);
}

function parseOptionalNumber(raw: unknown): number | null {
  if (typeof raw === 'number' && Number.isFinite(raw)) {
    return Math.round(raw * 100) / 100;
  }
  if (typeof raw === 'string') {
    const cleaned = raw.replace(/[₹,\s]/g, '').trim();
    if (!cleaned) return null;
    const num = Number(cleaned);
    if (Number.isFinite(num)) return Math.round(num * 100) / 100;
  }
  return null;
}

function parseJsonObjectSafely(rawText: string): Record<string, unknown> {
  let cleaned = rawText.trim();
  if (cleaned.startsWith('```')) {
    cleaned = cleaned.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '');
  }
  try {
    const parsed = JSON.parse(cleaned) as unknown;
    if (typeof parsed === 'object' && parsed !== null && !Array.isArray(parsed)) {
      return parsed as Record<string, unknown>;
    }
  } catch {
    const start = cleaned.indexOf('{');
    const end = cleaned.lastIndexOf('}');
    if (start !== -1 && end > start) {
      try {
        const parsed = JSON.parse(cleaned.slice(start, end + 1)) as unknown;
        if (typeof parsed === 'object' && parsed !== null && !Array.isArray(parsed)) {
          return parsed as Record<string, unknown>;
        }
      } catch {
        // Fall through to structured error
      }
    }
  }
  throw new GeminiServiceError(
    'We could not read a clear transaction table from this PDF. Please check that it is an unlocked bank or UPI statement.',
    422,
    'pdf_unreadable'
  );
}

/**
 * Extracts a single PDF file part from an in-memory multipart/form-data body.
 * Never touches disk; rejects missing boundaries or non-PDF parts safely.
 */
export function extractPdfFromMultipart(
  body: Buffer,
  contentTypeHeader: string
): { pdfBuffer: Buffer; fileName: string } | null {
  const boundaryMatch = contentTypeHeader.match(/boundary=(?:"([^"]+)"|([^;\s]+))/i);
  const boundary = boundaryMatch?.[1] ?? boundaryMatch?.[2];
  if (!boundary) return null;

  const boundaryBuf = Buffer.from(`--${boundary}`, 'latin1');
  const headerEndMarker = Buffer.from('\r\n\r\n', 'latin1');

  let cursor = body.indexOf(boundaryBuf);
  while (cursor !== -1) {
    const partStart = cursor + boundaryBuf.length;
    if (body.subarray(partStart, partStart + 2).toString('latin1') === '--') {
      break;
    }
    const nextBoundary = body.indexOf(boundaryBuf, partStart);
    if (nextBoundary === -1) break;

    const part = body.subarray(partStart, nextBoundary);
    const headerEnd = part.indexOf(headerEndMarker);
    if (headerEnd !== -1) {
      const headerText = part.subarray(0, headerEnd).toString('utf8');
      if (/content-disposition:[^\r\n]*filename=/i.test(headerText)) {
        const nameMatch = headerText.match(/filename="([^"]*)"/i);
        const fileName = nameMatch?.[1]?.trim() ?? 'statement.pdf';
        // Strip leading CRLF if present and trailing CRLF before next boundary
        let fileData = part.subarray(headerEnd + 4);
        if (
          fileData.length >= 2 &&
          fileData[fileData.length - 2] === 0x0d &&
          fileData[fileData.length - 1] === 0x0a
        ) {
          fileData = fileData.subarray(0, fileData.length - 2);
        }
        return { pdfBuffer: Buffer.from(fileData), fileName };
      }
    }
    cursor = nextBoundary;
  }

  return null;
}

/**
 * Dual-format Indian Bank & UPI App PDF extraction using Gemini Interactions API
 * (`store: false`) combined with deterministic regex pre-parsing for 12-digit UPI RRNs,
 * VPAs, HH:mm timestamps, and user remarks.
 */
export async function analyzeDualFormatStatementPdf(params: {
  pdfBase64: string;
  apiKey: string;
  requestId?: string;
  fileName?: string;
  formatHints?: string;
}): Promise<StatementAnalyzeResponse> {
  const { pdfBase64, apiKey, requestId, fileName, formatHints } = params;

  if (!apiKey) {
    throw new GeminiServiceError(
      'No Gemini API key is configured on the server. Please add one in Settings > Secrets.',
      503,
      'api_key_missing'
    );
  }

  const ai = new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });

  try {
    const { result: interaction } = await callFreeTierWithRetry(
      DUAL_FORMAT_RETRY_PLAN,
      (model, signal) =>
        ai.interactions.create(
          {
            model,
            store: false,
            system_instruction: DUAL_FORMAT_SYSTEM_INSTRUCTION,
            ...(model === FREE_TIER_FLASH_MODEL
              ? { generation_config: { thinking_level: 'low' as const } }
              : {}),
            response_format: {
              type: 'text',
              mime_type: 'application/json',
              schema: DUAL_FORMAT_SCHEMA,
            },
            input: [
              {
                type: 'document',
                mime_type: 'application/pdf',
                data: pdfBase64,
              },
              {
                type: 'text',
                text: 'Detect the statement format (bank_pdf, gpay_pdf, phonepe_pdf, or paytm_pdf) and extract every transaction row including date, time (HH:mm if shown), raw_narration, payee_name, upi_id, upi_rrn (12-digit), user_note, amount, direction (debit/credit), and running_balance (if shown). Also extract institution_name, statement_period, opening_balance, and closing_balance if printed.',
              },
            ],
          },
          { signal, maxRetries: 0 }
        ),
      {
        route: '/api/statement/analyze',
        requestId,
        baseBackoffMs: 1200,
        maxBackoffMs: 7000,
        perModelRetryAfter: true,
        switchDelayMs: 250,
      }
    );

    const rawText = interaction.output_text?.trim() ?? '';
    if (!rawText) {
      throw new GeminiServiceError(
        'We could not find any readable text in this PDF. Please check that it is not password-protected or blank.',
        422,
        'pdf_empty_text'
      );
    }

    const parsed = parseJsonObjectSafely(rawText);
    const institutionName =
      typeof parsed.institution_name === 'string'
        ? maskStatementPii(parsed.institution_name).slice(0, 60)
        : '';
    const statementPeriod =
      typeof parsed.statement_period === 'string'
        ? maskStatementPii(parsed.statement_period).slice(0, 80)
        : '';
    const openingBalance = parseOptionalNumber(parsed.opening_balance);
    const closingBalance = parseOptionalNumber(parsed.closing_balance);

    const { format, detectedFrom } = detectStatementFormat({
      fileName,
      institutionName,
      textSample: formatHints,
      reportedFormat: typeof parsed.statement_format === 'string' ? parsed.statement_format : undefined,
    });
    const sourceType = sourceTypeForFormat(format);

    const rawList = Array.isArray(parsed.transactions) ? parsed.transactions : [];
    const rawTransactions: RawExtractedTransaction[] = [];

    let rrnExtractedCount = 0;
    let vpaExtractedCount = 0;
    let timeExtractedCount = 0;

    for (let i = 0; i < rawList.length; i++) {
      const item = rawList[i];
      if (typeof item !== 'object' || item === null) continue;
      const row = item as Record<string, unknown>;

      const rawNarrationInput =
        typeof row.raw_narration === 'string' ? row.raw_narration.replace(/\s+/g, ' ').trim() : '';
      const rawAmount = parseOptionalNumber(row.amount);
      if (rawAmount === null || rawAmount <= 0) continue;

      const direction: 'debit' | 'credit' = row.direction === 'credit' ? 'credit' : 'debit';
      const date = normalizeDateIso(row.date);
      if (!date) continue;

      // Run regex pre-parsing BEFORE masking narrations so 12-digit RRNs & VPAs are cleanly preserved
      const modelRrn =
        typeof row.upi_rrn === 'string' ? row.upi_rrn.replace(/\D/g, '') : '';
      const upiRrn =
        /^\d{12}$/.test(modelRrn) ? modelRrn : extractUpiRrn(rawNarrationInput);

      const modelVpa =
        typeof row.upi_id === 'string' ? row.upi_id.trim().toLowerCase() : '';
      const upiId =
        modelVpa && modelVpa.includes('@') && !modelVpa.includes('.com')
          ? modelVpa
          : extractUpiVpa(rawNarrationInput);

      const modelTime = typeof row.time === 'string' ? extractTimeHHmm(row.time) : undefined;
      const time = modelTime ?? extractTimeHHmm(rawNarrationInput);

      const modelNote =
        typeof row.user_note === 'string' ? maskStatementPii(row.user_note).slice(0, 80) : '';
      const userNote = modelNote || extractUserNote(rawNarrationInput);

      const maskedNarration = maskStatementPii(rawNarrationInput) || 'Transaction';
      const modelPayee =
        typeof row.payee_name === 'string' ? maskStatementPii(row.payee_name).slice(0, 64) : '';
      const payeeName =
        modelPayee || inferPayeeNameFromNarration(maskedNarration);

      const runningBalanceVal = parseOptionalNumber(row.running_balance);

      if (upiRrn) rrnExtractedCount += 1;
      if (upiId) vpaExtractedCount += 1;
      if (time) timeExtractedCount += 1;

      const tx: RawExtractedTransaction = {
        id: `${sourceType}-${date}-${i}-${crypto.randomBytes(3).toString('hex')}`,
        date,
        rawNarration: maskedNarration,
        payeeName,
        amount: Math.abs(rawAmount),
        direction,
        sourceType,
      };
      if (time) tx.time = time;
      if (upiId) tx.upiId = upiId;
      if (upiRrn) tx.upiRrn = upiRrn;
      if (userNote) tx.userNote = userNote;
      if (runningBalanceVal !== null) tx.runningBalance = runningBalanceVal;

      rawTransactions.push(tx);
    }

    if (rawTransactions.length === 0) {
      throw new GeminiServiceError(
        'No transactions were found in this PDF. If it is password-protected, unlock it first and try again.',
        422,
        'pdf_no_transactions'
      );
    }

    const displayInstitution =
      institutionName ||
      (format === 'gpay_pdf'
        ? 'Google Pay'
        : format === 'phonepe_pdf'
          ? 'PhonePe'
          : format === 'paytm_pdf'
            ? 'Paytm'
            : 'Bank Statement');

    const extracted = buildExtractedStatementFromRaw({
      transactions: rawTransactions,
      bankName: displayInstitution,
      statementPeriod,
      openingBalance,
      closingBalance,
    });
    const analysis = analyzeStatement(extracted);

    const metadata: StatementFormatMetadata = {
      format,
      sourceType,
      institutionName: displayInstitution,
      statementPeriod,
      openingBalance,
      closingBalance,
      transactionCount: rawTransactions.length,
      rrnExtractedCount,
      vpaExtractedCount,
      timeExtractedCount,
      detectedFrom,
    };

    return {
      metadata,
      rawTransactions,
      extracted,
      analysis,
    };
  } catch (err) {
    throw mapGeminiError(err, 'extract');
  }
}
