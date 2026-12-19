import crypto from 'node:crypto';
import type http from 'node:http';
import type { StatementFormat } from '../src/types/statement.js';
import { parseSmsAlertsText } from '../src/utils/smsParser.js';
import { sniffPdfFormatHints } from '../src/utils/statementParser.js';
import { MAX_PDF_BYTES } from './config.js';
import { logSafeServerEvent } from './gemini.js';
import { analyzeDualFormatStatementPdf } from './statementAnalyze.js';

const MAX_EMAIL_PDF_JSON_BYTES = 22 * 1024 * 1024; // 15 MB PDF in base64 + JSON envelope
const PDF_SIGNATURE = Buffer.from('%PDF-', 'ascii');

function readJsonBody(
  req: http.IncomingMessage,
  maxBytes: number
): Promise<Record<string, unknown>> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    let total = 0;
    let settled = false;

    req.on('data', (chunk: Buffer) => {
      if (settled) return;
      total += chunk.length;
      if (total > maxBytes) {
        settled = true;
        reject(new Error('PAYLOAD_TOO_LARGE'));
        req.resume();
        return;
      }
      chunks.push(chunk);
    });

    req.on('end', () => {
      if (settled) return;
      settled = true;
      try {
        const raw = Buffer.concat(chunks).toString('utf8');
        const parsed = JSON.parse(raw) as unknown;
        if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
          reject(new Error('INVALID_JSON'));
          return;
        }
        resolve(parsed as Record<string, unknown>);
      } catch {
        reject(new Error('INVALID_JSON'));
      }
    });

    req.on('error', () => {
      if (settled) return;
      settled = true;
      reject(new Error('INVALID_JSON'));
    });
  });
}

function timingSafeSecretEquals(provided: string, expected: string): boolean {
  const a = Buffer.from(provided, 'utf8');
  const b = Buffer.from(expected, 'utf8');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

function hasPdfMagicBytes(buf: Buffer): boolean {
  if (buf.length < 5) return false;
  return buf.subarray(0, Math.min(buf.length, 1024)).indexOf(PDF_SIGNATURE) !== -1;
}

export interface SyncRouteContext {
  sendJson: (
    res: http.ServerResponse,
    statusCode: number,
    body: unknown,
    req?: http.IncomingMessage
  ) => void;
  getApiKey: () => string | null;
}

/**
 * Handles in-memory email webhook and deterministic SMS/UPI alert parsing routes:
 * - POST /api/sync/email-webhook
 * - POST /api/sync/sms-parse
 */
export async function handleSyncRoutes(
  req: http.IncomingMessage,
  res: http.ServerResponse,
  pathname: string,
  method: string,
  ctx: SyncRouteContext
): Promise<boolean> {
  if (method !== 'POST') return false;

  // 1. Inbound Auto-Forward Bank E-Statement Webhook (in-memory only, zero disk storage)
  if (pathname === '/api/sync/email-webhook') {
    const requestId = crypto.randomUUID().slice(0, 8);
    const startedAt = Date.now();
    let pdfBuffer: Buffer | null = null;
    try {
      const configuredSecret = process.env.SYNC_WEBHOOK_SECRET?.trim();
      if (configuredSecret) {
        const providedSecret = String(req.headers['x-webhook-secret'] ?? '').trim();
        if (!providedSecret || !timingSafeSecretEquals(providedSecret, configuredSecret)) {
          ctx.sendJson(
            res,
            401,
            { error: 'Invalid webhook secret.', code: 'api_key_invalid' },
            req
          );
          return true;
        }
      }

      const contentType = String(req.headers['content-type'] ?? '').toLowerCase();
      if (!contentType.startsWith('application/json')) {
        ctx.sendJson(res, 400, { error: 'Expected JSON webhook payload.', code: 'invalid_request' }, req);
        return true;
      }

      const body = await readJsonBody(req, MAX_EMAIL_PDF_JSON_BYTES);
      const pdfBase64Input = typeof body.pdfBase64 === 'string' ? body.pdfBase64.trim() : '';
      const fileName = typeof body.fileName === 'string' ? body.fileName.trim() : 'forwarded-statement.pdf';
      const emailText = typeof body.text === 'string' ? body.text : '';
      const subject = typeof body.subject === 'string' ? body.subject : '';

      // Path A: PDF attachment forwarded from email — parse in memory & discard Buffer immediately
      if (pdfBase64Input) {
        pdfBuffer = Buffer.from(pdfBase64Input, 'base64');
        if (pdfBuffer.length === 0) {
          ctx.sendJson(res, 400, { error: 'Empty PDF attachment.', code: 'pdf_empty_file' }, req);
          return true;
        }
        if (pdfBuffer.length > MAX_PDF_BYTES) {
          ctx.sendJson(res, 413, { error: 'PDF attachment exceeds 15 MB.', code: 'pdf_too_large' }, req);
          return true;
        }
        if (!hasPdfMagicBytes(pdfBuffer)) {
          ctx.sendJson(res, 400, { error: 'Attachment is not a valid PDF.', code: 'pdf_invalid_file' }, req);
          return true;
        }

        const apiKey = ctx.getApiKey();
        if (!apiKey) {
          ctx.sendJson(
            res,
            503,
            {
              error: 'No Gemini API key is configured. Please add one in Settings > Secrets.',
              code: 'api_key_missing',
            },
            req
          );
          return true;
        }

        const formatHints = sniffPdfFormatHints(pdfBuffer);
        const encoded = pdfBuffer.toString('base64');
        pdfBuffer = null;

        const analyzed = await analyzeDualFormatStatementPdf({
          pdfBase64: encoded,
          apiKey,
          requestId,
          fileName,
          formatHints,
        });

        logSafeServerEvent('info', 'email_webhook_pdf_parsed', {
          requestId,
          route: '/api/sync/email-webhook',
          status: 200,
          txCount: analyzed.rawTransactions.length,
          durationMs: Date.now() - startedAt,
        });

        ctx.sendJson(
          res,
          200,
          {
            ok: true,
            source: 'email_pdf',
            stored: false,
            format: analyzed.metadata.format,
            institutionName: analyzed.metadata.institutionName,
            transactions: analyzed.rawTransactions,
          },
          req
        );
        return true;
      }

      // Path B: Plain-text bank email alert (parsed deterministically in memory)
      const combinedText = `${subject}\n${emailText}`.trim();
      if (!combinedText) {
        ctx.sendJson(
          res,
          400,
          { error: 'Include either a PDF attachment (pdfBase64) or alert email text.', code: 'invalid_request' },
          req
        );
        return true;
      }

      const parsed = parseSmsAlertsText(combinedText);
      logSafeServerEvent('info', 'email_webhook_text_parsed', {
        requestId,
        route: '/api/sync/email-webhook',
        status: 200,
        txCount: parsed.parsedCount,
        durationMs: Date.now() - startedAt,
      });

      ctx.sendJson(
        res,
        200,
        {
          ok: true,
          source: 'email_text',
          stored: false,
          format: 'bank_pdf' as StatementFormat,
          transactions: parsed.transactions,
          parsedCount: parsed.parsedCount,
          skippedCount: parsed.skippedCount,
        },
        req
      );
      return true;
    } catch (err) {
      const tooLarge = err instanceof Error && err.message === 'PAYLOAD_TOO_LARGE';
      ctx.sendJson(
        res,
        tooLarge ? 413 : 500,
        {
          error: tooLarge
            ? 'Email webhook payload exceeds limit.'
            : 'Could not parse inbound email payload.',
          code: tooLarge ? 'pdf_too_large' : 'server_error',
        },
        req
      );
      return true;
    } finally {
      pdfBuffer = null;
    }
  }

  // 2. Deterministic Bank SMS / UPI Notification Parser
  if (pathname === '/api/sync/sms-parse') {
    const requestId = crypto.randomUUID().slice(0, 8);
    const startedAt = Date.now();
    try {
      const contentType = String(req.headers['content-type'] ?? '').toLowerCase();
      if (!contentType.startsWith('application/json')) {
        ctx.sendJson(res, 400, { error: 'Expected JSON request.', code: 'invalid_request' }, req);
        return true;
      }

      const body = await readJsonBody(req, 128 * 1024);
      const rawText = typeof body.text === 'string' ? body.text : '';
      if (!rawText.trim()) {
        ctx.sendJson(
          res,
          400,
          { error: 'Please paste at least one SMS or UPI alert line.', code: 'invalid_request' },
          req
        );
        return true;
      }

      const fallbackDate =
        typeof body.fallbackDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(body.fallbackDate)
          ? body.fallbackDate
          : undefined;

      const parsed = parseSmsAlertsText(rawText, { fallbackDate });

      logSafeServerEvent('info', 'sms_parse_succeeded', {
        requestId,
        route: '/api/sync/sms-parse',
        status: 200,
        txCount: parsed.parsedCount,
        durationMs: Date.now() - startedAt,
      });

      ctx.sendJson(
        res,
        200,
        {
          ok: true,
          rawMasked: true,
          stored: false,
          transactions: parsed.transactions,
          parsedCount: parsed.parsedCount,
          skippedCount: parsed.skippedCount,
        },
        req
      );
      return true;
    } catch (err) {
      const tooLarge = err instanceof Error && err.message === 'PAYLOAD_TOO_LARGE';
      ctx.sendJson(
        res,
        tooLarge ? 413 : 400,
        {
          error: tooLarge ? 'SMS paste exceeds 128 KB limit.' : 'Invalid SMS parse request.',
          code: 'invalid_request',
        },
        req
      );
      return true;
    }
  }

  return false;
}
