import { GoogleGenAI } from '@google/genai';
import { maskSensitiveDigits } from '../shared/analyze.js';
import type {
  ApiErrorCode,
  ChatMessage,
  CoachSummaryContext,
  ExtractedStatement,
  ExtractedTransaction,
  Language,
} from '../shared/types.js';
import { FREE_TIER_FLASH_LITE_MODEL, FREE_TIER_FLASH_MODEL } from './config.js';

export type FreeTierModel = typeof FREE_TIER_FLASH_MODEL | typeof FREE_TIER_FLASH_LITE_MODEL;

export class GeminiServiceError extends Error {
  readonly statusCode: number;
  readonly code: ApiErrorCode;
  readonly retryAfterSeconds?: number;

  constructor(
    message: string,
    statusCode: number,
    code: ApiErrorCode = 'upstream_error',
    retryAfterSeconds?: number
  ) {
    super(message);
    this.name = 'GeminiServiceError';
    this.statusCode = statusCode;
    this.code = code;
    if (retryAfterSeconds !== undefined) {
      this.retryAfterSeconds = retryAfterSeconds;
    }
  }
}

export interface SafeLogMeta {
  requestId?: string;
  route?: string;
  model?: FreeTierModel;
  attempt?: number;
  maxAttempts?: number;
  status?: number | null;
  errorCode?: ApiErrorCode;
  sdkErrorName?: string;
  sdkReason?: string;
  durationMs?: number;
  backoffMs?: number;
  pdfBytes?: number;
  txCount?: number;
  language?: Language;
  willRetry?: boolean;
}

const SAFE_LOG_KEYS: ReadonlyArray<keyof SafeLogMeta> = [
  'requestId',
  'route',
  'model',
  'attempt',
  'maxAttempts',
  'status',
  'errorCode',
  'sdkErrorName',
  'sdkReason',
  'durationMs',
  'backoffMs',
  'pdfBytes',
  'txCount',
  'language',
  'willRetry',
];

/**
 * Emit strictly metadata-only server diagnostics.
 * Never accepts or prints PDF bytes, filenames, prompts, transaction text,
 * account numbers, raw upstream error messages, or API keys.
 */
export function logSafeServerEvent(
  level: 'info' | 'warn' | 'error',
  event: string,
  meta: SafeLogMeta
): void {
  const parts: string[] = [`[PaisaPilot] ${event}`];
  for (const key of SAFE_LOG_KEYS) {
    const val = meta[key];
    if (val !== undefined) {
      parts.push(`${key}=${String(val).replace(/\s+/g, '_')}`);
    }
  }
  const line = parts.join(' ');
  if (level === 'error') {
    console.error(line);
  } else if (level === 'warn') {
    console.warn(line);
  } else {
    console.info(line);
  }
}

function createClient(apiKey: string): GoogleGenAI {
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function asRecord(val: unknown): Record<string, unknown> | null {
  return typeof val === 'object' && val !== null ? (val as Record<string, unknown>) : null;
}

function collectErrorText(err: unknown): string {
  const parts: string[] = [];
  const rec = asRecord(err);
  if (!rec) return typeof err === 'string' ? err : '';
  if (typeof rec.name === 'string') parts.push(rec.name);
  if (typeof rec.message === 'string') parts.push(rec.message);
  if (typeof rec.code === 'string') parts.push(rec.code);
  const nested = asRecord(rec.error);
  if (nested) {
    if (typeof nested.status === 'string') parts.push(nested.status);
    if (typeof nested.code === 'string') parts.push(nested.code);
    if (typeof nested.message === 'string') parts.push(nested.message);
    const deep = asRecord(nested.error);
    if (deep) {
      if (typeof deep.status === 'string') parts.push(deep.status);
      if (typeof deep.code === 'string') parts.push(deep.code);
      if (typeof deep.message === 'string') parts.push(deep.message);
    }
  }
  const cause = asRecord(rec.cause);
  if (cause) {
    if (typeof cause.name === 'string') parts.push(cause.name);
    if (typeof cause.code === 'string') parts.push(cause.code);
    if (typeof cause.message === 'string') parts.push(cause.message);
  }
  return parts.join(' | ');
}

function parseNumericStatus(val: unknown): number | null {
  if (typeof val === 'number' && Number.isInteger(val) && val >= 100 && val <= 599) {
    return val;
  }
  return null;
}

export function extractErrorStatus(err: unknown): number | null {
  if (err instanceof GeminiServiceError) return err.statusCode;
  const rec = asRecord(err);
  if (!rec) return null;

  const text = collectErrorText(err);
  if (/API_KEY_INVALID|API key not valid/i.test(text)) return 401;

  const nested = asRecord(rec.error);
  const deep = asRecord(nested?.error);
  const cause = asRecord(rec.cause);

  const direct =
    parseNumericStatus(rec.status) ??
    parseNumericStatus(rec.statusCode) ??
    parseNumericStatus(nested?.code) ??
    parseNumericStatus(deep?.code) ??
    parseNumericStatus(cause?.status) ??
    parseNumericStatus(cause?.statusCode);
  if (direct !== null) return direct;

  if (/UPSTREAM_TIMEOUT|DEADLINE_EXCEEDED|ContinuationTimeoutError|timed?\s*out|ETIMEDOUT|\b504\b/i.test(text)) {
    return 504;
  }
  if (/RESOURCE_EXHAUSTED|quota|rate[\s._-]*limit|too many requests|\b429\b/i.test(text)) {
    return 429;
  }
  if (/service[\s._-]*unavailable|UNAVAILABLE|high demand|overloaded|temporarily unavailable|\b503\b/i.test(text)) {
    return 503;
  }
  if (/BAD_GATEWAY|\b502\b/i.test(text)) return 502;
  if (/\bINTERNAL\b|INTERNAL_SERVER_ERROR|\b500\b/i.test(text)) return 500;
  if (/PERMISSION_DENIED|\b403\b/i.test(text)) return 403;
  if (/UNAUTHENTICATED|\b401\b/i.test(text)) return 401;
  if (/NOT_FOUND|\b404\b/i.test(text)) return 404;
  if (/INVALID_ARGUMENT|\b400\b/i.test(text)) return 400;
  return null;
}

export function extractSdkReason(err: unknown, status: number | null): string {
  const text = collectErrorText(err);
  if (/API_KEY_INVALID|API key not valid/i.test(text)) return 'API_KEY_INVALID';
  if (/PERMISSION_DENIED/i.test(text)) return 'PERMISSION_DENIED';
  if (/RESOURCE_EXHAUSTED/i.test(text)) return 'RESOURCE_EXHAUSTED';
  if (/quota|rate[\s._-]*limit|too many requests/i.test(text) || status === 429) {
    return 'QUOTA_OR_RATE_LIMIT';
  }
  if (/service[\s._-]*unavailable|high demand|overloaded|UNAVAILABLE/i.test(text) || status === 503) {
    return 'SERVICE_UNAVAILABLE';
  }
  if (/UPSTREAM_TIMEOUT|DEADLINE_EXCEEDED|ContinuationTimeoutError|timed?\s*out|ETIMEDOUT/i.test(text) || status === 504) {
    return 'TIMEOUT';
  }
  if (/fetch failed|ECONNRESET|ECONNREFUSED|ENOTFOUND|UND_ERR_|APIConnectionError|ConnectionError/i.test(text)) {
    return 'CONNECTION_ERROR';
  }
  if (/NOT_FOUND/i.test(text) || status === 404) return 'NOT_FOUND';
  if (/INVALID_ARGUMENT/i.test(text) || status === 400) return 'INVALID_ARGUMENT';
  if (status === 502) return 'BAD_GATEWAY';
  if (status === 500) return 'INTERNAL';
  return 'UNKNOWN';
}

function extractSdkErrorName(err: unknown): string {
  if (err instanceof Error && err.name) {
    return err.name.replace(/[^A-Za-z0-9_.-]/g, '').slice(0, 48) || 'Error';
  }
  const rec = asRecord(err);
  if (typeof rec?.name === 'string' && rec.name) {
    return rec.name.replace(/[^A-Za-z0-9_.-]/g, '').slice(0, 48) || 'Error';
  }
  return 'UnknownError';
}

function extractRetryAfterMs(err: unknown): number | null {
  const rec = asRecord(err);
  if (!rec) return null;
  const headers = rec.headers;
  let raw: string | null = null;
  if (headers instanceof Headers) {
    raw = headers.get('retry-after');
  } else {
    const hRec = asRecord(headers);
    if (hRec) {
      const val = hRec['retry-after'] ?? hRec['Retry-After'];
      if (typeof val === 'string') raw = val;
    }
  }
  if (raw) {
    const seconds = Number(raw.trim());
    if (Number.isFinite(seconds) && seconds > 0) {
      return Math.round(seconds * 1000);
    }
    const dateMs = Date.parse(raw);
    if (Number.isFinite(dateMs)) {
      const delta = dateMs - Date.now();
      if (delta > 0) return Math.round(delta);
    }
  }
  const text = collectErrorText(err);
  const retryIn = text.match(/retry\s+in\s+(\d+(?:\.\d+)?)\s*s/i);
  if (retryIn && retryIn[1]) {
    const seconds = Number(retryIn[1]);
    if (Number.isFinite(seconds) && seconds > 0) {
      return Math.round(seconds * 1000);
    }
  }
  return null;
}

export function isTransientStatus(status: number | null, reason: string): boolean {
  if (status === 429 || status === 500 || status === 502 || status === 503 || status === 504) {
    return true;
  }
  return reason === 'CONNECTION_ERROR' || reason === 'TIMEOUT' || reason === 'SERVICE_UNAVAILABLE' || reason === 'QUOTA_OR_RATE_LIMIT';
}

function pickMostInformativeError(errors: Array<{ err: unknown; status: number | null; reason: string }>): unknown {
  if (errors.length === 0) return new Error('Upstream request failed');
  // Prefer explicit 429 (quota) or 503 (high demand) over a trailing fallback timeout/connection error
  // so users and logs see the concrete upstream reason when retries are exhausted.
  const allTimeouts = errors.every((e) => e.status === 504 || e.reason === 'TIMEOUT');
  if (allTimeouts) return errors[errors.length - 1]!.err;

  const lastQuota = [...errors].reverse().find((e) => e.status === 429 || e.reason === 'QUOTA_OR_RATE_LIMIT' || e.reason === 'RESOURCE_EXHAUSTED');
  if (lastQuota) return lastQuota.err;

  const lastUnavailable = [...errors].reverse().find((e) => e.status === 503 || e.reason === 'SERVICE_UNAVAILABLE');
  if (lastUnavailable) return lastUnavailable.err;

  return errors[errors.length - 1]!.err;
}

export function mapGeminiError(err: unknown, context: 'extract' | 'coach'): GeminiServiceError {
  if (err instanceof GeminiServiceError) {
    if (err.code === 'timeout' || err.message === 'UPSTREAM_TIMEOUT') {
      return new GeminiServiceError(
        context === 'extract'
          ? 'Reading this PDF took too long because the AI service was slow to respond. Please try again in a moment.'
          : 'PaisaPilot Coach took too long to reply. Please try asking again.',
        504,
        'timeout'
      );
    }
    return err;
  }

  const status = extractErrorStatus(err);
  const reason = extractSdkReason(err, status);

  if (status === 401 || status === 403) {
    return new GeminiServiceError(
      'The Gemini API key could not be verified. Please check your key in Settings > Secrets.',
      403,
      'api_key_invalid'
    );
  }
  const retryAfterMs = extractRetryAfterMs(err);
  const retryAfterSeconds =
    retryAfterMs !== null ? Math.max(5, Math.min(60, Math.ceil(retryAfterMs / 1000))) : undefined;

  if (status === 429 || reason === 'RESOURCE_EXHAUSTED' || reason === 'QUOTA_OR_RATE_LIMIT') {
    return new GeminiServiceError(
      'The free-tier AI quota or rate limit has been reached. Please wait a minute and try again. For higher limits, you can use a billing-enabled API key in Settings > Secrets.',
      429,
      'quota_exceeded',
      retryAfterSeconds
    );
  }
  if (status === 503 || reason === 'SERVICE_UNAVAILABLE') {
    return new GeminiServiceError(
      'The AI service is temporarily busy due to high demand. We retried automatically, but it is still unavailable. Please try again in a minute.',
      503,
      'service_unavailable',
      retryAfterSeconds
    );
  }
  if (status === 504 || reason === 'TIMEOUT') {
    return new GeminiServiceError(
      context === 'extract'
        ? 'Reading this PDF took too long because the AI service was slow to respond. Please try again in a moment.'
        : 'PaisaPilot Coach took too long to reply. Please try asking again.',
      504,
      'timeout'
    );
  }
  if (status === 404) {
    return new GeminiServiceError(
      'The free-tier AI model is temporarily unavailable. Please try again shortly.',
      502,
      'model_unavailable'
    );
  }
  if (status === 400 && context === 'extract') {
    return new GeminiServiceError(
      'This PDF could not be read. If it is password-protected or scanned poorly, unlock it or download a fresh statement PDF.',
      422,
      'pdf_unreadable'
    );
  }

  return new GeminiServiceError(
    context === 'extract'
      ? 'We hit a temporary problem with the AI service while reading your PDF. Please try again in a moment.'
      : 'PaisaPilot Coach hit a temporary problem and could not reply right now. Please try again in a moment.',
    502,
    'upstream_error'
  );
}

async function runWithTimeout<T>(
  task: (signal: AbortSignal) => Promise<T>,
  timeoutMs: number
): Promise<T> {
  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeoutPromise = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      controller.abort();
      reject(new GeminiServiceError('UPSTREAM_TIMEOUT', 504, 'timeout'));
    }, timeoutMs);
  });

  const taskPromise = task(controller.signal);
  // Suppress late rejections if the timeout wins the race.
  taskPromise.catch(() => undefined);

  try {
    return await Promise.race([taskPromise, timeoutPromise]);
  } finally {
    if (timer !== undefined) clearTimeout(timer);
  }
}

export interface RetryStep {
  model: FreeTierModel;
  timeoutMs: number;
}

export interface RetryOptions {
  route: string;
  requestId?: string;
  baseBackoffMs?: number;
  maxBackoffMs?: number;
  /**
   * When true, 503/504 cooldowns and Retry-After hints are tracked per model so
   * failover to a different free-tier model happens immediately (after switchDelayMs)
   * instead of sleeping on the failing model's Retry-After window.
   */
  perModelRetryAfter?: boolean;
  switchDelayMs?: number;
  sleepFn?: (ms: number) => Promise<void>;
  jitterFn?: () => number;
  nowFn?: () => number;
  log?: boolean;
}

const EXTRACT_RETRY_PLAN: readonly RetryStep[] = [
  { model: FREE_TIER_FLASH_LITE_MODEL, timeoutMs: 25000 },
  { model: FREE_TIER_FLASH_MODEL, timeoutMs: 18000 },
  { model: FREE_TIER_FLASH_LITE_MODEL, timeoutMs: 25000 },
  { model: FREE_TIER_FLASH_LITE_MODEL, timeoutMs: 25000 },
  { model: FREE_TIER_FLASH_MODEL, timeoutMs: 20000 },
  { model: FREE_TIER_FLASH_LITE_MODEL, timeoutMs: 30000 },
];

const COACH_RETRY_PLAN: readonly RetryStep[] = [
  { model: FREE_TIER_FLASH_LITE_MODEL, timeoutMs: 10000 },
  { model: FREE_TIER_FLASH_MODEL, timeoutMs: 12000 },
  { model: FREE_TIER_FLASH_LITE_MODEL, timeoutMs: 12000 },
  { model: FREE_TIER_FLASH_LITE_MODEL, timeoutMs: 15000 },
];

/**
 * Runs a free-tier Gemini call across the retry plan with exponential backoff + jitter
 * (and Retry-After header support) for transient errors (429, 500, 502, 503, 504,
 * timeouts, and connection failures). Never falls back to paid models or simulated outputs.
 */
export async function callFreeTierWithRetry<T>(
  plan: readonly RetryStep[],
  invoke: (model: FreeTierModel, signal: AbortSignal, attempt: number) => Promise<T>,
  options: RetryOptions
): Promise<{ result: T; model: FreeTierModel; attempts: number }> {
  const baseBackoffMs = options.baseBackoffMs ?? 1000;
  const maxBackoffMs = options.maxBackoffMs ?? 10000;
  const perModelRetryAfter = options.perModelRetryAfter === true;
  const switchDelayMs = options.switchDelayMs ?? 250;
  const sleepFn = options.sleepFn ?? sleep;
  const jitterFn = options.jitterFn ?? Math.random;
  const nowFn = options.nowFn ?? Date.now;
  const shouldLog = options.log !== false;

  const failures: Array<{ err: unknown; status: number | null; reason: string }> = [];
  const modelReadyAt = new Map<FreeTierModel, number>();

  for (let i = 0; i < plan.length; i++) {
    const step = plan[i]!;
    const attempt = i + 1;
    const t0 = Date.now();
    try {
      const result = await runWithTimeout(
        (signal) => invoke(step.model, signal, attempt),
        step.timeoutMs
      );
      if (shouldLog && attempt > 1) {
        logSafeServerEvent('info', 'gemini_retry_succeeded', {
          requestId: options.requestId,
          route: options.route,
          model: step.model,
          attempt,
          maxAttempts: plan.length,
          durationMs: Date.now() - t0,
        });
      }
      return { result, model: step.model, attempts: attempt };
    } catch (err) {
      const durationMs = Date.now() - t0;
      const status = extractErrorStatus(err);
      const reason = extractSdkReason(err, status);
      const transient = isTransientStatus(status, reason);
      const hasMore = i < plan.length - 1;
      const willRetry = transient && hasMore;

      failures.push({ err, status, reason });

      let backoffMs = 0;
      if (willRetry) {
        const expDelay = Math.min(maxBackoffMs, baseBackoffMs * Math.pow(2, i));
        const jitter = Math.round(jitterFn() * Math.min(350, expDelay * 0.25));
        const retryAfter = extractRetryAfterMs(err);
        const computedDelay =
          retryAfter !== null
            ? Math.min(maxBackoffMs, Math.max(expDelay, retryAfter))
            : Math.min(maxBackoffMs, expDelay + jitter);
        const nextStep = plan[i + 1]!;
        const isModelScoped =
          status === 503 ||
          status === 504 ||
          reason === 'SERVICE_UNAVAILABLE' ||
          reason === 'TIMEOUT';

        if (perModelRetryAfter && isModelScoped) {
          const now = nowFn();
          const prevReady = modelReadyAt.get(step.model) ?? 0;
          modelReadyAt.set(step.model, Math.max(prevReady, now + computedDelay));

          if (nextStep.model !== step.model) {
            const nextReady = modelReadyAt.get(nextStep.model) ?? 0;
            const remaining = Math.max(0, nextReady - now);
            backoffMs = remaining > 0 ? Math.min(maxBackoffMs, remaining) : switchDelayMs;
          } else {
            const remaining = Math.max(0, (modelReadyAt.get(step.model) ?? 0) - now);
            backoffMs = Math.min(maxBackoffMs, Math.max(switchDelayMs, remaining));
          }
        } else {
          backoffMs = computedDelay;
        }
      }

      // Only emit an error log when the request will not be retried (exhausted or non-transient).
      // Recovered retries emit a clean `gemini_retry_succeeded` info entry without error tokens.
      if (shouldLog && !willRetry) {
        logSafeServerEvent('error', 'gemini_attempt_failed', {
          requestId: options.requestId,
          route: options.route,
          model: step.model,
          attempt,
          maxAttempts: plan.length,
          status,
          sdkErrorName: extractSdkErrorName(err),
          sdkReason: reason,
          durationMs,
          willRetry: false,
        });
      }

      if (!willRetry) {
        throw transient ? pickMostInformativeError(failures) : err;
      }

      await sleepFn(backoffMs);
    }
  }

  throw pickMostInformativeError(failures);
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
        // Fall through to structured unreadable-PDF error below.
      }
    }
  }
  throw new GeminiServiceError(
    'We could not read a clear transaction table from this PDF. Please check that it is an unlocked bank or UPI statement.',
    422,
    'pdf_unreadable'
  );
}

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

function normalizeDateString(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  const s = raw.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;

  // DD/MM/YYYY or DD-MM-YYYY or DD/MM/YY (standard Indian bank format)
  const dmy = s.match(/^(\d{1,2})[/.\-\s](\d{1,2})[/.\-\s](\d{2,4})$/);
  if (dmy) {
    const day = dmy[1]!.padStart(2, '0');
    const month = dmy[2]!.padStart(2, '0');
    const yearRaw = dmy[3]!;
    const year = yearRaw.length === 2 ? `20${yearRaw}` : yearRaw;
    return `${year}-${month}-${day}`;
  }

  // DD Mon YYYY or DD-Mon-YY
  const dMonY = s.match(/^(\d{1,2})[\s/-]([A-Za-z]+)[\s/-](\d{2,4})$/);
  if (dMonY) {
    const day = dMonY[1]!.padStart(2, '0');
    const month = MONTH_MAP[dMonY[2]!.toLowerCase()];
    const yearRaw = dMonY[3]!;
    const year = yearRaw.length === 2 ? `20${yearRaw}` : yearRaw;
    if (month) return `${year}-${month}-${day}`;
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

const EXTRACTION_SCHEMA = {
  type: 'object',
  properties: {
    bank_name: {
      type: 'string',
      description: 'Name of the Indian bank or UPI app if printed (e.g. HDFC Bank, SBI, PhonePe), else empty string.',
    },
    statement_period: {
      type: 'string',
      description: 'Statement period as printed (e.g. 1 Nov 2025 – 30 Nov 2025), else empty string.',
    },
    opening_balance: {
      type: 'number',
      description: 'Opening balance in INR if explicitly printed on the statement. Omit if not printed.',
    },
    closing_balance: {
      type: 'number',
      description: 'Closing balance in INR if explicitly printed on the statement. Omit if not printed.',
    },
    transactions: {
      type: 'array',
      description: 'Every single transaction row in the statement, in the exact order shown.',
      items: {
        type: 'object',
        properties: {
          date: {
            type: 'string',
            description: 'Transaction date in YYYY-MM-DD format.',
          },
          description: {
            type: 'string',
            description:
              'Transaction narration or merchant description as printed. Replace any 10+ digit account, card, or phone numbers with XXXX.',
          },
          debit: {
            type: 'number',
            description: 'Money withdrawn / debited in INR as a non-negative number. Use 0 when it is a credit.',
          },
          credit: {
            type: 'number',
            description: 'Money deposited / credited in INR as a non-negative number. Use 0 when it is a debit.',
          },
          balance: {
            type: 'number',
            description: 'Running balance in INR after this transaction if printed. Omit if not printed.',
          },
        },
        required: ['date', 'description', 'debit', 'credit'],
      },
    },
  },
  required: ['transactions'],
};

const EXTRACTION_SYSTEM_INSTRUCTION = `You extract raw transaction rows from Indian bank and UPI statement PDFs into strict JSON.

Rules:
1. Extract EVERY transaction row across all pages in the exact order printed. Do NOT skip small UPI payments, bank charges, or rows near page breaks.
2. Convert dates to YYYY-MM-DD. Indian statements usually print dates as DD/MM/YYYY or DD-MM-YY.
3. Put withdrawals (DR / Debit / Paid) in "debit" as a positive number (no minus sign, no ₹, no commas) and set "credit" to 0.
4. Put deposits (CR / Credit / Received) in "credit" as a positive number and set "debit" to 0.
5. Copy "balance", "opening_balance", and "closing_balance" ONLY when explicitly printed on the PDF. Omit them if not printed — never calculate or guess them.
6. Do NOT include "Opening Balance", "Closing Balance", "Brought Forward", "Carried Forward", or "Page Total" rows inside "transactions".
7. Do NOT calculate totals or add commentary. Return only valid JSON matching the schema.
8. Mask any 10+ digit account numbers, card numbers, PAN, Aadhaar, or mobile numbers inside "description" with XXXX.`;

/**
 * Extract structured transactions from a PDF statement using Gemini Interactions API
 * with `store: false` so raw end-user statements are never retained server-side.
 */
export async function extractStatementFromPdf(
  pdfBase64: string,
  apiKey: string,
  requestId?: string
): Promise<ExtractedStatement> {
  if (!apiKey) {
    throw new GeminiServiceError(
      'No Gemini API key is configured on the server. Please add one in Settings > Secrets.',
      503,
      'api_key_missing'
    );
  }

  const ai = createClient(apiKey);

  try {
    const { result: interaction } = await callFreeTierWithRetry(
      EXTRACT_RETRY_PLAN,
      (model, signal) =>
        ai.interactions.create(
          {
            model,
            store: false,
            system_instruction: EXTRACTION_SYSTEM_INSTRUCTION,
            ...(model === FREE_TIER_FLASH_MODEL
              ? { generation_config: { thinking_level: 'low' as const } }
              : {}),
            response_format: {
              type: 'text',
              mime_type: 'application/json',
              schema: EXTRACTION_SCHEMA,
            },
            input: [
              {
                type: 'document',
                mime_type: 'application/pdf',
                data: pdfBase64,
              },
              {
                type: 'text',
                text: 'Extract every transaction row (date, description, debit, credit, balance) plus bank_name, statement_period, opening_balance, and closing_balance if explicitly printed.',
              },
            ],
          },
          { signal, maxRetries: 0 }
        ),
      {
        route: '/api/extract',
        requestId,
        baseBackoffMs: 1500,
        maxBackoffMs: 8000,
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
    const rawList = Array.isArray(parsed.transactions) ? parsed.transactions : [];

    const transactions: ExtractedTransaction[] = [];
    for (const item of rawList) {
      if (typeof item !== 'object' || item === null) continue;
      const row = item as Record<string, unknown>;
      const description =
        typeof row.description === 'string'
          ? maskSensitiveDigits(row.description.replace(/\s+/g, ' ').trim())
          : '';
      const debitVal = parseOptionalNumber(row.debit) ?? 0;
      const creditVal = parseOptionalNumber(row.credit) ?? 0;
      const balanceVal = parseOptionalNumber(row.balance);

      const debit = debitVal > 0 ? debitVal : 0;
      const credit = creditVal > 0 ? creditVal : 0;

      // Skip empty or non-transaction summary rows
      if (!description && debit === 0 && credit === 0) continue;
      if (/^(opening|closing)\s+balance$/i.test(description) && debit === 0 && credit === 0) {
        continue;
      }

      transactions.push({
        date: normalizeDateString(row.date),
        description: description || 'Transaction',
        debit,
        credit,
        balance: balanceVal,
      });
    }

    if (transactions.length === 0) {
      throw new GeminiServiceError(
        'No transactions were found in this PDF. If it is password-protected, unlock it first and try again.',
        422,
        'pdf_no_transactions'
      );
    }

    const bankName =
      typeof parsed.bank_name === 'string'
        ? maskSensitiveDigits(parsed.bank_name.trim()).slice(0, 60)
        : '';
    const statementPeriod =
      typeof parsed.statement_period === 'string'
        ? maskSensitiveDigits(parsed.statement_period.trim()).slice(0, 80)
        : '';

    return {
      bankName,
      statementPeriod,
      openingBalance: parseOptionalNumber(parsed.opening_balance),
      closingBalance: parseOptionalNumber(parsed.closing_balance),
      transactions,
    };
  } catch (err) {
    throw mapGeminiError(err, 'extract');
  }
}

const LANGUAGE_INSTRUCTIONS: Record<Language, string> = {
  en: 'Reply in clear, warm, simple everyday English suitable for a first-time earner in India. Avoid heavy banking jargon.',
  hi: 'Reply in clear, warm, natural everyday Hindi written in Devanagari script (हिन्दी). Keep words simple and friendly — avoid overly formal Sanskritised Hindi. You may keep familiar words like SIP, UPI, and ₹ amounts as usual.',
  mr: 'Reply in clear, warm, natural everyday Marathi written in Devanagari script (मराठी). Keep words simple and friendly — avoid overly formal bookish Marathi. You may keep familiar words like SIP, UPI, and ₹ amounts as usual.',
};

function buildCoachSystemInstruction(language: Language): string {
  return `You are PaisaPilot, a calm, friendly AI financial coach for first-time earners in India.

Language:
- ${LANGUAGE_INSTRUCTIONS[language]}

Strict rules:
1. Ground every single number in the pre-calculated JSON summary provided by the user. NEVER invent amounts, dates, merchants, or totals that are not in the summary.
2. Format all Indian rupee amounts using ₹ and Indian commas (for example: ₹1,250 or ₹1,20,000).
3. Treat SIPs as savings, never as wasteful spending. Congratulate the user warmly if they are doing SIPs.
4. NEVER recommend specific investment products. Do NOT name or endorse any specific mutual fund scheme, stock, ETF, company, AMC, cryptocurrency, trading/investing app, broker, or insurance plan (for example, never tell the user to buy a particular fund or stock). If asked where to invest or which fund/stock to pick, politely explain that you do not recommend specific investment products, share general educational principles (such as keeping an emergency buffer first, matching time horizon and comfort with risk, and keeping costs low), and suggest speaking with a SEBI-registered investment advisor for product selection.
5. Be encouraging and practical — never scold or shame the user about food delivery or subscriptions.
6. When mentioning subscriptions, state the monthly average first, followed by the period total and yearly estimate (for multi-month statements). Treat ATM cash withdrawals as cash, never as subscriptions.
7. If the closing balance check shows a mismatch or unavailable balance, mention it gently when relevant so the user remembers to check the transaction list.
8. Keep responses short, clear, and easy to read on a phone (about 80 to 160 words, short paragraphs or 3–4 short bullet points using "- ").`;
}

/**
 * Generate a stateless multilingual coach reply from aggregate-only summary data.
 * Uses `store: false` so chat history and summaries are never retained server-side.
 */
export async function generateCoachReply(params: {
  summary: CoachSummaryContext;
  language: Language;
  history: ChatMessage[];
  message: string;
  apiKey: string;
  requestId?: string;
}): Promise<string> {
  const { summary, language, history, message, apiKey, requestId } = params;

  if (!apiKey) {
    throw new GeminiServiceError(
      'No Gemini API key is configured on the server. Please add one in Settings > Secrets.',
      503,
      'api_key_missing'
    );
  }

  const ai = createClient(apiKey);
  const recentHistory = history
    .slice(-8)
    .map((m) => `${m.role === 'user' ? 'User' : 'Coach'}: ${m.text.slice(0, 800)}`)
    .join('\n');

  const promptParts = [
    'Here is the anonymised, pre-calculated summary of the user statement (no raw PDF or account numbers):',
    JSON.stringify(summary),
  ];

  if (recentHistory) {
    promptParts.push('', 'Recent conversation:', recentHistory);
  }

  promptParts.push('', `User question: ${message.slice(0, 1200)}`);

  try {
    const { result: interaction } = await callFreeTierWithRetry(
      COACH_RETRY_PLAN,
      (model, signal) =>
        ai.interactions.create(
          {
            model,
            store: false,
            system_instruction: buildCoachSystemInstruction(language),
            ...(model === FREE_TIER_FLASH_MODEL
              ? { generation_config: { thinking_level: 'low' as const } }
              : {}),
            input: promptParts.join('\n'),
          },
          { signal, maxRetries: 0 }
        ),
      {
        route: '/api/coach',
        requestId,
        baseBackoffMs: 750,
        maxBackoffMs: 5000,
        perModelRetryAfter: true,
        switchDelayMs: 250,
      }
    );

    const reply = interaction.output_text?.trim() ?? '';
    if (!reply) {
      throw new GeminiServiceError(
        'PaisaPilot Coach returned an empty reply. Please try asking again.',
        502,
        'coach_empty_reply'
      );
    }

    return reply;
  } catch (err) {
    throw mapGeminiError(err, 'coach');
  }
}
