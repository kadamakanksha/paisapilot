import crypto from 'node:crypto';
import http from 'node:http';
import { analyzeStatement } from '../shared/analyze.js';
import { DEFAULT_USER_MODE, isValidUserMode } from '../shared/coachModes.js';
import type { ApiErrorCode, ChatMessage, CoachSummaryContext, Language } from '../shared/types.js';
import {
  FREE_TIER_FLASH_LITE_MODEL,
  MAX_PDF_BYTES,
  loadServerConfig,
  resolveRuntimeApiKey,
  type ServerConfig,
} from './config.js';
import {
  GeminiServiceError,
  extractStatementFromPdf,
  generateCoachReply,
  logSafeServerEvent,
} from './gemini.js';
import {
  analyzeDualFormatStatementPdf,
  extractPdfFromMultipart,
} from './statementAnalyze.js';
import { handleGmailOAuthRoutes } from './gmailOAuth.js';
import { handleImapRoutes } from './imapSync.js';
import { handleSyncRoutes } from './syncRoutes.js';
import { sniffPdfFormatHints } from '../src/utils/statementParser.js';

const MAX_JSON_BYTES = 128 * 1024; // 128 KB (coach summaries are tiny aggregates)
const PDF_SIGNATURE = Buffer.from('%PDF-', 'ascii');
const ALLOWED_LANGUAGES: ReadonlySet<Language> = new Set(['en', 'hi', 'mr']);

function buildCorsHeaders(req?: http.IncomingMessage): Record<string, string> {
  const origin = req?.headers?.origin;
  if (!origin || typeof origin !== 'string') return {};
  try {
    const parsed = new URL(origin);
    const host = parsed.hostname.toLowerCase();
    const appUrl = (process.env.APP_URL || '').trim();
    let allowed =
      parsed.protocol === 'https:' &&
      (host === 'ai.studio' || host.endsWith('.ai.studio') || host === 'aistudio.google.com');
    if (!allowed && appUrl) {
      try {
        allowed = parsed.origin === new URL(appUrl).origin;
      } catch {
        // Ignore invalid APP_URL
      }
    }
    if (allowed) {
      return {
        'Access-Control-Allow-Origin': origin,
        'Access-Control-Allow-Credentials': 'true',
        Vary: 'Origin',
        'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-File-Name, X-Language',
      };
    }
  } catch {
    // Ignore malformed origin
  }
  return {};
}

export function sendJson(
  res: http.ServerResponse,
  statusCode: number,
  body: unknown,
  req?: http.IncomingMessage,
  extraHeaders?: Record<string, string | string[]>
): void {
  const payload = JSON.stringify(body);
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
    ...buildCorsHeaders(req),
    ...extraHeaders,
  });
  res.end(payload);
}

function readBufferBody(req: http.IncomingMessage, maxBytes: number): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    let total = 0;
    let settled = false;

    req.on('data', (chunk: Buffer) => {
      if (settled) return;
      total += chunk.length;
      if (total > maxBytes) {
        settled = true;
        reject(
          new GeminiServiceError(
            'File is too large. Please upload a PDF under 15 MB.',
            413,
            'pdf_too_large'
          )
        );
        req.resume();
        return;
      }
      chunks.push(chunk);
    });

    req.on('end', () => {
      if (settled) return;
      settled = true;
      resolve(Buffer.concat(chunks));
    });

    req.on('error', () => {
      if (settled) return;
      settled = true;
      reject(
        new GeminiServiceError(
          'Upload was interrupted. Please try again.',
          400,
          'invalid_request'
        )
      );
    });
  });
}

function hasPdfMagicBytes(buf: Buffer): boolean {
  if (buf.length < 5) return false;
  // PDF spec allows %PDF- header within the first 1024 bytes.
  const head = buf.subarray(0, Math.min(buf.length, 1024));
  return head.indexOf(PDF_SIGNATURE) !== -1;
}

function isValidCoachSummary(val: unknown): val is CoachSummaryContext {
  if (typeof val !== 'object' || val === null) return false;
  const obj = val as Record<string, unknown>;
  return (
    typeof obj.totals === 'object' &&
    obj.totals !== null &&
    typeof obj.reconciliation === 'object' &&
    obj.reconciliation !== null &&
    Array.isArray(obj.categories)
  );
}

function sanitizeHistory(raw: unknown): ChatMessage[] {
  if (!Array.isArray(raw)) return [];
  const clean: ChatMessage[] = [];
  for (const item of raw.slice(-10)) {
    if (typeof item !== 'object' || item === null) continue;
    const rec = item as Record<string, unknown>;
    if ((rec.role === 'user' || rec.role === 'assistant') && typeof rec.text === 'string') {
      const text = rec.text.trim();
      if (text) {
        clean.push({ role: rec.role, text: text.slice(0, 1000) });
      }
    }
  }
  return clean;
}

export interface ApiHandlerOptions {
  config?: ServerConfig;
}

/**
 * Privacy-first API router for PaisaPilot.
 * Never writes uploaded statements to disk, never stores them in memory across requests,
 * and never logs request payloads, PDF bytes, or extracted transactions.
 */
export function createApiHandler(
  options?: ApiHandlerOptions
): (req: http.IncomingMessage, res: http.ServerResponse) => Promise<boolean> {
  const initialConfig = options?.config ?? loadServerConfig();

  function getApiKey(): string | null {
    if (options?.config !== undefined) {
      return initialConfig.apiKey;
    }
    return resolveRuntimeApiKey() ?? initialConfig.apiKey;
  }

  return async (req: http.IncomingMessage, res: http.ServerResponse): Promise<boolean> => {
    const method = req.method ?? 'GET';
    const parsedUrl = new URL(req.url ?? '/', 'http://localhost');
    const pathname = parsedUrl.pathname;

    if (!pathname.startsWith('/api/')) {
      return false;
    }

    if (method === 'OPTIONS') {
      res.writeHead(204, buildCorsHeaders(req));
      res.end();
      return true;
    }

    // 1. Health check (no secrets or user data)
    if (pathname === '/api/health' && method === 'GET') {
      const apiKey = getApiKey();
      sendJson(
        res,
        200,
        {
          ok: true,
          model: FREE_TIER_FLASH_LITE_MODEL,
          configured: apiKey !== null,
        },
        req
      );
      return true;
    }

    // 2. PDF-only statement extraction & deterministic analysis
    if (pathname === '/api/extract' && method === 'POST') {
      const requestId = crypto.randomUUID().slice(0, 8);
      const startedAt = Date.now();
      let pdfBuffer: Buffer | null = null;
      let pdfBytes = 0;
      const sendExtractError = (
        status: number,
        code: ApiErrorCode,
        error: string,
        retryAfterSeconds?: number
      ) => {
        sendJson(
          res,
          status,
          retryAfterSeconds !== undefined ? { error, code, retryAfterSeconds } : { error, code },
          req,
          retryAfterSeconds !== undefined ? { 'Retry-After': String(retryAfterSeconds) } : undefined
        );
      };
      try {
        const contentType = String(req.headers['content-type'] ?? '').toLowerCase();
        if (!contentType.startsWith('application/pdf')) {
          sendExtractError(
            400,
            'pdf_invalid_type',
            'PDF only. Please upload a bank or UPI statement saved as a .pdf file.'
          );
          return true;
        }

        const rawFileNameHeader = req.headers['x-file-name'];
        let fileName = '';
        if (typeof rawFileNameHeader === 'string') {
          try {
            fileName = decodeURIComponent(rawFileNameHeader).trim();
          } catch {
            fileName = rawFileNameHeader.trim();
          }
        }
        if (fileName && !fileName.toLowerCase().endsWith('.pdf')) {
          sendExtractError(400, 'pdf_invalid_type', 'PDF only. Please choose a file ending in .pdf.');
          return true;
        }

        pdfBuffer = await readBufferBody(req, MAX_PDF_BYTES);
        pdfBytes = pdfBuffer.length;
        if (pdfBytes === 0) {
          sendExtractError(400, 'pdf_empty_file', 'The uploaded PDF file is empty.');
          return true;
        }

        if (!hasPdfMagicBytes(pdfBuffer)) {
          sendExtractError(
            400,
            'pdf_invalid_file',
            'This file does not look like a valid PDF. Please upload a real PDF statement.'
          );
          return true;
        }

        const apiKey = getApiKey();
        if (!apiKey) {
          logSafeServerEvent('error', 'extract_failed', {
            requestId,
            route: '/api/extract',
            status: 503,
            errorCode: 'api_key_missing',
            pdfBytes,
            durationMs: Date.now() - startedAt,
          });
          sendExtractError(
            503,
            'api_key_missing',
            'No Gemini API key is configured. Please add one in Settings > Secrets.'
          );
          return true;
        }

        const pdfBase64 = pdfBuffer.toString('base64');
        // Release raw buffer immediately once encoded for the request.
        pdfBuffer = null;

        const extracted = await extractStatementFromPdf(pdfBase64, apiKey, requestId);
        const analysis = analyzeStatement(extracted);

        logSafeServerEvent('info', 'extract_succeeded', {
          requestId,
          route: '/api/extract',
          status: 200,
          pdfBytes,
          txCount: extracted.transactions.length,
          durationMs: Date.now() - startedAt,
        });
        sendJson(res, 200, { extracted, analysis }, req);
        return true;
      } catch (err) {
        if (err instanceof GeminiServiceError) {
          logSafeServerEvent('error', 'extract_failed', {
            requestId,
            route: '/api/extract',
            status: err.statusCode,
            errorCode: err.code,
            pdfBytes,
            durationMs: Date.now() - startedAt,
          });
          sendExtractError(err.statusCode, err.code, err.message, err.retryAfterSeconds);
          return true;
        }
        logSafeServerEvent('error', 'extract_failed', {
          requestId,
          route: '/api/extract',
          status: 500,
          errorCode: 'server_error',
          pdfBytes,
          durationMs: Date.now() - startedAt,
        });
        sendExtractError(
          500,
          'server_error',
          'We could not process this PDF right now. Please try again.'
        );
        return true;
      } finally {
        pdfBuffer = null;
      }
    }

    // 2b. Dual-format Indian Bank & UPI App PDF extraction (in-memory only, zero disk storage)
    if (pathname === '/api/statement/analyze' && method === 'POST') {
      const requestId = crypto.randomUUID().slice(0, 8);
      const startedAt = Date.now();
      let rawBody: Buffer | null = null;
      let pdfBuffer: Buffer | null = null;
      let pdfBytes = 0;

      const sendAnalyzeError = (
        status: number,
        code: ApiErrorCode,
        error: string,
        retryAfterSeconds?: number
      ) => {
        sendJson(
          res,
          status,
          retryAfterSeconds !== undefined ? { error, code, retryAfterSeconds } : { error, code },
          req,
          retryAfterSeconds !== undefined ? { 'Retry-After': String(retryAfterSeconds) } : undefined
        );
      };

      try {
        const contentType = String(req.headers['content-type'] ?? '').toLowerCase();
        const isRawPdf = contentType.startsWith('application/pdf');
        const isMultipart = contentType.startsWith('multipart/form-data');

        if (!isRawPdf && !isMultipart) {
          sendAnalyzeError(
            400,
            'pdf_invalid_type',
            'PDF only. Please upload a bank or UPI statement saved as a .pdf file.'
          );
          return true;
        }

        let fileName = '';
        const rawFileNameHeader = req.headers['x-file-name'];
        if (typeof rawFileNameHeader === 'string') {
          try {
            fileName = decodeURIComponent(rawFileNameHeader).trim();
          } catch {
            fileName = rawFileNameHeader.trim();
          }
        }

        if (isRawPdf) {
          pdfBuffer = await readBufferBody(req, MAX_PDF_BYTES);
        } else {
          // Allow small overhead for multipart boundaries around a max 15 MB PDF
          rawBody = await readBufferBody(req, MAX_PDF_BYTES + 256 * 1024);
          const part = extractPdfFromMultipart(rawBody, String(req.headers['content-type'] ?? ''));
          rawBody = null;
          if (!part) {
            sendAnalyzeError(400, 'pdf_invalid_file', 'No PDF file was found in the upload request.');
            return true;
          }
          pdfBuffer = part.pdfBuffer;
          if (!fileName && part.fileName) {
            fileName = part.fileName;
          }
        }

        if (fileName && !fileName.toLowerCase().endsWith('.pdf')) {
          sendAnalyzeError(400, 'pdf_invalid_type', 'PDF only. Please choose a file ending in .pdf.');
          return true;
        }

        pdfBytes = pdfBuffer.length;
        if (pdfBytes === 0) {
          sendAnalyzeError(400, 'pdf_empty_file', 'The uploaded PDF file is empty.');
          return true;
        }
        if (pdfBytes > MAX_PDF_BYTES) {
          sendAnalyzeError(
            413,
            'pdf_too_large',
            'File is too large. Please upload a PDF under 15 MB.'
          );
          return true;
        }
        if (!hasPdfMagicBytes(pdfBuffer)) {
          sendAnalyzeError(
            400,
            'pdf_invalid_file',
            'This file does not look like a valid PDF. Please upload a real PDF statement.'
          );
          return true;
        }

        const apiKey = getApiKey();
        if (!apiKey) {
          logSafeServerEvent('error', 'statement_analyze_failed', {
            requestId,
            route: '/api/statement/analyze',
            status: 503,
            errorCode: 'api_key_missing',
            pdfBytes,
            durationMs: Date.now() - startedAt,
          });
          sendAnalyzeError(
            503,
            'api_key_missing',
            'No Gemini API key is configured. Please add one in Settings > Secrets.'
          );
          return true;
        }

        // Capture lightweight format hints in memory, then discard raw PDF Buffer immediately
        const formatHints = sniffPdfFormatHints(pdfBuffer);
        const pdfBase64 = pdfBuffer.toString('base64');
        pdfBuffer = null;

        const result = await analyzeDualFormatStatementPdf({
          pdfBase64,
          apiKey,
          requestId,
          fileName,
          formatHints,
        });

        logSafeServerEvent('info', 'statement_analyze_succeeded', {
          requestId,
          route: '/api/statement/analyze',
          status: 200,
          pdfBytes,
          txCount: result.rawTransactions.length,
          durationMs: Date.now() - startedAt,
        });

        sendJson(res, 200, result, req);
        return true;
      } catch (err) {
        if (err instanceof GeminiServiceError) {
          logSafeServerEvent('error', 'statement_analyze_failed', {
            requestId,
            route: '/api/statement/analyze',
            status: err.statusCode,
            errorCode: err.code,
            pdfBytes,
            durationMs: Date.now() - startedAt,
          });
          sendAnalyzeError(err.statusCode, err.code, err.message, err.retryAfterSeconds);
          return true;
        }
        logSafeServerEvent('error', 'statement_analyze_failed', {
          requestId,
          route: '/api/statement/analyze',
          status: 500,
          errorCode: 'server_error',
          pdfBytes,
          durationMs: Date.now() - startedAt,
        });
        sendAnalyzeError(
          500,
          'server_error',
          'We could not process this PDF right now. Please try again.'
        );
        return true;
      } finally {
        rawBody = null;
        pdfBuffer = null;
      }
    }

    // 3. Multilingual AI financial coach (receives aggregate summary only)
    if (pathname === '/api/coach' && method === 'POST') {
      const requestId = crypto.randomUUID().slice(0, 8);
      const startedAt = Date.now();
      let language: Language = 'en';
      const sendCoachError = (
        status: number,
        code: ApiErrorCode,
        error: string,
        retryAfterSeconds?: number
      ) => {
        sendJson(
          res,
          status,
          retryAfterSeconds !== undefined ? { error, code, retryAfterSeconds } : { error, code },
          req,
          retryAfterSeconds !== undefined ? { 'Retry-After': String(retryAfterSeconds) } : undefined
        );
      };
      try {
        const contentType = String(req.headers['content-type'] ?? '').toLowerCase();
        if (!contentType.startsWith('application/json')) {
          sendCoachError(400, 'invalid_request', 'Expected JSON request.');
          return true;
        }

        const rawBuf = await readBufferBody(req, MAX_JSON_BYTES);
        let parsed: Record<string, unknown>;
        try {
          const obj = JSON.parse(rawBuf.toString('utf8')) as unknown;
          if (typeof obj !== 'object' || obj === null || Array.isArray(obj)) {
            throw new Error('Invalid JSON');
          }
          parsed = obj as Record<string, unknown>;
        } catch {
          sendCoachError(400, 'invalid_request', 'Invalid JSON request body.');
          return true;
        }

        const message = typeof parsed.message === 'string' ? parsed.message.trim() : '';
        if (!message) {
          sendCoachError(400, 'invalid_request', 'Please type a question for the coach.');
          return true;
        }
        if (message.length > 1500) {
          sendCoachError(400, 'invalid_request', 'Please keep your question under 1,500 characters.');
          return true;
        }

        if (parsed.language !== undefined) {
          if (typeof parsed.language !== 'string') {
            sendCoachError(400, 'invalid_request', 'Invalid language. Must be en, hi, or mr.');
            return true;
          }
          const normalizedLang = parsed.language.trim() as Language;
          if (!ALLOWED_LANGUAGES.has(normalizedLang)) {
            sendCoachError(400, 'invalid_request', 'Invalid language. Must be en, hi, or mr.');
            return true;
          }
          language = normalizedLang;
        } else {
          language = 'en';
        }

        let userMode = DEFAULT_USER_MODE;
        if (parsed.userMode !== undefined) {
          if (!isValidUserMode(parsed.userMode)) {
            sendCoachError(
              400,
              'invalid_request',
              'Invalid userMode. Must be one of: single_salaried, couple, family, freelancer, business.'
            );
            return true;
          }
          userMode = parsed.userMode;
        }

        if (
          !isValidCoachSummary(parsed.summary) ||
          Object.keys(parsed.summary.totals).length === 0 ||
          Object.keys(parsed.summary.reconciliation).length === 0
        ) {
          sendCoachError(400, 'invalid_request', 'Missing or empty statement summary.');
          return true;
        }

        const apiKey = getApiKey();
        if (!apiKey) {
          logSafeServerEvent('error', 'coach_failed', {
            requestId,
            route: '/api/coach',
            status: 503,
            errorCode: 'api_key_missing',
            language,
            durationMs: Date.now() - startedAt,
          });
          sendCoachError(
            503,
            'api_key_missing',
            'No Gemini API key is configured. Please add one in Settings > Secrets.'
          );
          return true;
        }

        const history = sanitizeHistory(parsed.history);
        const reply = await generateCoachReply({
          summary: parsed.summary,
          language,
          userMode,
          history,
          message,
          apiKey,
          requestId,
        });

        sendJson(res, 200, { reply }, req);
        return true;
      } catch (err) {
        if (err instanceof GeminiServiceError) {
          logSafeServerEvent('error', 'coach_failed', {
            requestId,
            route: '/api/coach',
            status: err.statusCode,
            errorCode: err.code,
            language,
            durationMs: Date.now() - startedAt,
          });
          sendCoachError(err.statusCode, err.code, err.message, err.retryAfterSeconds);
          return true;
        }
        logSafeServerEvent('error', 'coach_failed', {
          requestId,
          route: '/api/coach',
          status: 500,
          errorCode: 'server_error',
          language,
          durationMs: Date.now() - startedAt,
        });
        sendCoachError(
          500,
          'server_error',
          'PaisaPilot Coach could not reply right now. Please try again.'
        );
        return true;
      }
    }

    // 4a. Gmail IMAP read-only bank statement PDF fetcher & in-memory parser
    if (pathname.startsWith('/api/gmail/imap/')) {
      const handled = await handleImapRoutes(req, res, pathname, method, {
        sendJson,
        getApiKey,
      });
      if (handled) return true;
    }

    // 4b. Google Cloud OAuth 2.0 / Demo-sync Gmail routes
    if (pathname.startsWith('/api/gmail/')) {
      const handled = await handleGmailOAuthRoutes(req, res, parsedUrl, method, {
        sendJson,
        getApiKey,
      });
      if (handled) return true;
    }

    // 5. Email webhook & deterministic SMS parser routes
    if (pathname.startsWith('/api/sync/')) {
      const handled = await handleSyncRoutes(req, res, pathname, method, {
        sendJson,
        getApiKey,
      });
      if (handled) return true;
    }

    sendJson(res, 404, { error: 'Not found.', code: 'invalid_request' }, req);
    return true;
  };
}
