import { spawn } from 'node:child_process';
import crypto from 'node:crypto';
import type http from 'node:http';
import { ImapFlow } from 'imapflow';
import { simpleParser } from 'mailparser';
import { sniffPdfFormatHints } from '../src/utils/statementParser.js';
import { MAX_PDF_BYTES } from './config.js';
import { GeminiServiceError, logSafeServerEvent } from './gemini.js';
import { ALLOWED_BANK_GMAIL_DOMAINS } from './gmailSync.js';
import { analyzeDualFormatStatementPdf } from './statementAnalyze.js';

const IMAP_BANK_DOMAINS = [
  ...ALLOWED_BANK_GMAIL_DOMAINS,
  'idfcbank.com',
  'bankofbaroda.in',
  'pnb.co.in',
  'indusind.com',
  'federalbank.co.in',
] as const;

const STATEMENT_KEYWORD_REGEX =
  /(?:e-?\s*statement|statement|account|passbook|ledger|hdfc|icici|sbi|axis|kotak|bank|financial)/i;
const PDF_SIGNATURE = Buffer.from('%PDF-', 'ascii');
const MESSAGE_ID_REGEX = /^imap-pdf-[a-f0-9]{16}$/;
const PDF_TTL_MS = 15 * 60 * 1000;
const MAX_STORED_PDFS = 120;
const MAX_SCANNED_EMAILS = 200;
const MAX_RETURNED_PDFS = 60;
const LOOKBACK_DAYS = 365;

interface StoredImapPdf {
  buffer: Buffer;
  filename: string;
  from: string;
  subject: string;
  date: string;
  sizeBytes: number;
  createdAt: number;
  encrypted: boolean;
}

const globalStore = globalThis as typeof globalThis & {
  __paisapilotImapPdfs?: Map<string, StoredImapPdf>;
};

const inMemoryPdfs = (globalStore.__paisapilotImapPdfs ??= new Map());

function pruneExpiredPdfs(): void {
  const now = Date.now();
  for (const [id, entry] of inMemoryPdfs.entries()) {
    if (now - entry.createdAt > PDF_TTL_MS) {
      inMemoryPdfs.delete(id);
    }
  }
  while (inMemoryPdfs.size >= MAX_STORED_PDFS) {
    const oldestKey = inMemoryPdfs.keys().next().value;
    if (!oldestKey) break;
    inMemoryPdfs.delete(oldestKey);
  }
}

export function isImapConfigured(): boolean {
  return Boolean(
    process.env['IMAP_USER']?.trim() && process.env['IMAP_APP_PASSWORD']?.trim()
  );
}

function timingSafeEmailMatches(submitted: string, configured: string): boolean {
  const a = crypto.createHash('sha256').update(submitted.trim().toLowerCase(), 'utf8').digest();
  const b = crypto.createHash('sha256').update(configured.trim().toLowerCase(), 'utf8').digest();
  return crypto.timingSafeEqual(a, b);
}

function hasPdfMagicBytes(buf: Buffer): boolean {
  if (buf.length < 5) return false;
  return buf.subarray(0, Math.min(buf.length, 1024)).indexOf(PDF_SIGNATURE) !== -1;
}

function isPdfEncrypted(buf: Buffer): boolean {
  // Scan PDF object dictionaries for /Encrypt entry (standard marker on locked Indian bank PDFs)
  return buf.indexOf(Buffer.from('/Encrypt', 'ascii')) !== -1;
}

const QPDF_TIMEOUT_MS = 10_000;
const MAX_QPDF_STDERR_BYTES = 4096;

export type PdfDecryptErrorCode =
  | 'pdf_wrong_password'
  | 'pdf_encrypted_unsupported'
  | 'pdf_decrypt_timeout'
  | 'pdf_unreadable';

export class PdfDecryptError extends Error {
  readonly code: PdfDecryptErrorCode;

  constructor(code: PdfDecryptErrorCode, message: string) {
    super(message);
    this.name = 'PdfDecryptError';
    this.code = code;
  }
}

/**
 * Decrypts a password-protected PDF strictly in memory using qpdf via stdin/stdout pipes.
 * - Uses spawn(..., { shell: false }) so passwords cannot inject shell commands.
 * - Never writes PDFs or passwords to disk or logs.
 * - Enforces a 10s timeout and MAX_PDF_BYTES output ceiling.
 */
export function decryptPdfBuffer(
  encryptedBuffer: Buffer,
  password: string,
  options?: { timeoutMs?: number }
): Promise<Buffer> {
  if (password.includes('\0')) {
    return Promise.reject(
      new PdfDecryptError(
        'pdf_wrong_password',
        "Incorrect PDF password. Please check your bank's format (DOB, PAN, or Customer ID) and try again."
      )
    );
  }

  const timeoutMs = options?.timeoutMs ?? QPDF_TIMEOUT_MS;

  return new Promise<Buffer>((resolve, reject) => {
    const outChunks: Buffer[] = [];
    const errChunks: Buffer[] = [];
    let outBytes = 0;
    let errBytes = 0;
    let settled = false;
    let timedOut = false;
    let outputExceeded = false;

    const child = spawn('qpdf', [`--password=${password}`, '--decrypt', '-', '-'], {
      shell: false,
      stdio: ['pipe', 'pipe', 'pipe'],
    });

    const timer = setTimeout(() => {
      if (settled) return;
      timedOut = true;
      child.kill('SIGKILL');
    }, timeoutMs);

    const finish = (err: PdfDecryptError | null, result?: Buffer) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      if (err) {
        // Zero any partial decrypted bytes on failure
        for (const chunk of outChunks) chunk.fill(0);
        outChunks.length = 0;
        reject(err);
      } else {
        resolve(result!);
      }
    };

    child.on('error', (err: NodeJS.ErrnoException) => {
      if (err.code === 'ENOENT') {
        finish(
          new PdfDecryptError(
            'pdf_encrypted_unsupported',
            'This PDF is password-protected and server-side unlocking (qpdf) is not available in this environment. Please use an unlocked PDF copy or load sandbox bank alerts.'
          )
        );
        return;
      }
      finish(
        new PdfDecryptError(
          'pdf_unreadable',
          'Could not unlock this bank statement PDF right now. Please try again or load sandbox bank alerts.'
        )
      );
    });

    child.stdout.on('data', (chunk: Buffer) => {
      if (settled) return;
      outBytes += chunk.length;
      if (outBytes > MAX_PDF_BYTES) {
        outputExceeded = true;
        child.kill('SIGKILL');
        return;
      }
      outChunks.push(chunk);
    });

    child.stderr.on('data', (chunk: Buffer) => {
      if (errBytes >= MAX_QPDF_STDERR_BYTES) return;
      const slice = chunk.subarray(0, MAX_QPDF_STDERR_BYTES - errBytes);
      errBytes += slice.length;
      errChunks.push(slice);
    });

    // Ignore EPIPE when qpdf exits early (e.g., immediately on invalid password)
    child.stdin.on('error', () => {
      // Handled via close event
    });

    child.on('close', (exitCode) => {
      if (timedOut) {
        finish(
          new PdfDecryptError(
            'pdf_decrypt_timeout',
            'Unlocking this PDF took too long. Please try again or load sandbox bank alerts.'
          )
        );
        return;
      }
      if (outputExceeded) {
        finish(
          new PdfDecryptError(
            'pdf_unreadable',
            'The unlocked PDF exceeded the maximum supported file size. Please try a shorter statement period.'
          )
        );
        return;
      }

      const stderrLower = Buffer.concat(errChunks).toString('utf8').toLowerCase();
      errChunks.length = 0;

      // qpdf exits 0 on clean success, and 3 on recoverable PDF warnings (common on Indian bank PDFs)
      if ((exitCode === 0 || exitCode === 3) && outBytes > 0) {
        const decrypted = Buffer.concat(outChunks);
        if (hasPdfMagicBytes(decrypted)) {
          finish(null, decrypted);
          return;
        }
        decrypted.fill(0);
      }

      if (
        stderrLower.includes('invalid password') ||
        stderrLower.includes('incorrect password') ||
        stderrLower.includes('password')
      ) {
        finish(
          new PdfDecryptError(
            'pdf_wrong_password',
            "Incorrect PDF password. Please check your bank's format (DOB, PAN, or Customer ID) and try again."
          )
        );
        return;
      }

      finish(
        new PdfDecryptError(
          'pdf_wrong_password',
          "Could not unlock this PDF with that password. Please check your bank's format (DOB, PAN, or Customer ID) and try again."
        )
      );
    });

    child.stdin.end(encryptedBuffer);
  });
}

/** Internal test helper: stages a PDF buffer in memory (never exposed over HTTP). */
export function __stageInMemoryImapPdfForTest(params: {
  messageId: string;
  buffer: Buffer;
  filename: string;
  encrypted: boolean;
}): void {
  inMemoryPdfs.set(params.messageId, {
    buffer: Buffer.from(params.buffer),
    filename: params.filename,
    from: 'alerts@hdfcbank.net',
    subject: 'Bank Statement PDF',
    date: '2026-12-19',
    sizeBytes: params.buffer.length,
    createdAt: Date.now(),
    encrypted: params.encrypted,
  });
}

export function __hasInMemoryImapPdfForTest(messageId: string): boolean {
  return inMemoryPdfs.has(messageId);
}

export function __clearInMemoryImapPdfsForTest(): void {
  for (const entry of inMemoryPdfs.values()) {
    entry.buffer.fill(0);
  }
  inMemoryPdfs.clear();
}

export function matchesBankOrStatement(
  fromText: string,
  subjectText: string,
  bodyText: string,
  filenameText = ''
): boolean {
  const fromLower = fromText.toLowerCase();
  if (IMAP_BANK_DOMAINS.some((domain) => fromLower.includes(domain))) {
    return true;
  }
  return (
    STATEMENT_KEYWORD_REGEX.test(subjectText) ||
    STATEMENT_KEYWORD_REGEX.test(filenameText) ||
    STATEMENT_KEYWORD_REGEX.test(bodyText.slice(0, 4000))
  );
}

function recordHasPdfFilename(rec: unknown): boolean {
  if (!rec || typeof rec !== 'object') return false;
  for (const val of Object.values(rec as Record<string, unknown>)) {
    if (typeof val === 'string' && /\.pdf(?:$|[;\s"'?])/i.test(val.trim())) {
      return true;
    }
  }
  return false;
}

export function bodyStructureMayContainPdf(node: unknown): boolean {
  if (!node || typeof node !== 'object') return false;
  const rec = node as Record<string, unknown>;
  const type = typeof rec.type === 'string' ? rec.type.toLowerCase() : '';
  const disposition = typeof rec.disposition === 'string' ? rec.disposition.toLowerCase() : '';

  if (type === 'application/pdf' || type.includes('pdf') || type === 'application/octet-stream') {
    return true;
  }
  if (recordHasPdfFilename(rec.dispositionParameters) || recordHasPdfFilename(rec.parameters)) {
    return true;
  }
  if (
    disposition === 'attachment' &&
    !type.startsWith('image/') &&
    !type.startsWith('video/') &&
    !type.startsWith('audio/') &&
    !type.startsWith('text/')
  ) {
    return true;
  }
  if (Array.isArray(rec.childNodes)) {
    for (const child of rec.childNodes) {
      if (bodyStructureMayContainPdf(child)) return true;
    }
  }
  return false;
}

function sanitizeDisplayText(raw: string | undefined, fallback: string, maxLen: number): string {
  if (!raw) return fallback;
  const cleaned = raw.replace(/\s+/g, ' ').trim();
  return cleaned ? cleaned.slice(0, maxLen) : fallback;
}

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
      const raw = Buffer.concat(chunks).toString('utf8').trim();
      if (!raw) {
        resolve({});
        return;
      }
      try {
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

export interface ImapStatementListItem {
  messageId: string;
  subject: string;
  from: string;
  date: string;
  filename: string;
  sizeBytes: number;
  isPasswordProtected: boolean;
}

export interface ImapRouteContext {
  sendJson: (
    res: http.ServerResponse,
    statusCode: number,
    body: unknown,
    req?: http.IncomingMessage
  ) => void;
  getApiKey: () => string | null;
}

/**
 * Handles Gmail IMAP bank statement PDF fetching & in-memory parsing:
 * - GET /api/gmail/imap/status
 * - POST /api/gmail/imap/fetch
 * - POST /api/gmail/imap/parse
 */
export async function handleImapRoutes(
  req: http.IncomingMessage,
  res: http.ServerResponse,
  pathname: string,
  method: string,
  ctx: ImapRouteContext
): Promise<boolean> {
  // 1. Capability check (never exposes IMAP_USER or IMAP_APP_PASSWORD)
  if (pathname === '/api/gmail/imap/status' && method === 'GET') {
    ctx.sendJson(
      res,
      200,
      {
        ok: true,
        configured: isImapConfigured(),
        sandboxAvailable: true,
        allowedSenderDomains: [...ALLOWED_BANK_GMAIL_DOMAINS],
      },
      req
    );
    return true;
  }

  // 2. Fetch recent bank statement PDF attachments via Gmail IMAP (read-only, in-memory only)
  if (pathname === '/api/gmail/imap/fetch' && method === 'POST') {
    const requestId = crypto.randomUUID().slice(0, 8);
    const startedAt = Date.now();
    let client: ImapFlow | null = null;

    try {
      const contentType = String(req.headers['content-type'] ?? '').toLowerCase();
      if (!contentType.startsWith('application/json')) {
        ctx.sendJson(res, 400, { ok: false, error: 'Expected JSON request.', code: 'invalid_request' }, req);
        return true;
      }

      const body = await readJsonBody(req, 16 * 1024);
      const submittedEmail =
        typeof body.email === 'string'
          ? body.email.trim().replace(/[\r\n\t\0]/g, '').slice(0, 160)
          : '';

      if (!submittedEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(submittedEmail)) {
        ctx.sendJson(
          res,
          400,
          {
            ok: false,
            code: 'invalid_email',
            error: 'Please enter a valid Gmail address linked to your bank.',
          },
          req
        );
        return true;
      }

      const imapUser = (process.env['IMAP_USER'] || '').trim();
      const imapPass = (process.env['IMAP_APP_PASSWORD'] || '').trim();
      if (!imapUser || !imapPass) {
        ctx.sendJson(
          res,
          503,
          {
            ok: false,
            code: 'imap_not_configured',
            error:
              'Gmail IMAP credentials are not configured in Settings > Secrets yet. Add IMAP_USER and IMAP_APP_PASSWORD, or load sandbox bank alerts to continue.',
          },
          req
        );
        return true;
      }

      if (!timingSafeEmailMatches(submittedEmail, imapUser)) {
        ctx.sendJson(
          res,
          403,
          {
            ok: false,
            code: 'imap_email_mismatch',
            error:
              'That email does not match the Gmail inbox configured on the server. Check your email address or load sandbox bank alerts.',
          },
          req
        );
        return true;
      }

      client = new ImapFlow({
        host: 'imap.gmail.com',
        port: 993,
        secure: true,
        auth: {
          user: imapUser,
          pass: imapPass,
        },
        logger: false,
        connectionTimeout: 12000,
        greetingTimeout: 12000,
        socketTimeout: 45000,
      });

      await client.connect();
      await client.mailboxOpen('INBOX', { readOnly: true });

      const sinceDate = new Date(Date.now() - LOOKBACK_DAYS * 24 * 60 * 60 * 1000);
      const searchResult = await client.search({ since: sinceDate }, { uid: true });
      const uids = Array.isArray(searchResult) ? searchResult : [];
      const recentUids = uids.slice(-MAX_SCANNED_EMAILS).reverse();

      const found: ImapStatementListItem[] = [];
      let scannedCount = 0;

      if (recentUids.length > 0) {
        // Phase 1: Fast metadata/structure scan across up to 200 recent messages to find every message with PDFs
        const candidateUids: number[] = [];
        for await (const meta of client.fetch(
          recentUids,
          { uid: true, bodyStructure: true },
          { uid: true }
        )) {
          scannedCount += 1;
          if (!meta.bodyStructure || bodyStructureMayContainPdf(meta.bodyStructure)) {
            candidateUids.push(meta.uid);
          }
        }

        // Phase 2: Download full MIME source for every candidate message and extract ALL matching PDF attachments
        if (candidateUids.length > 0) {
          for await (const msg of client.fetch(
            candidateUids,
            { uid: true, source: true, envelope: true },
            { uid: true }
          )) {
            if (!msg.source) continue;

            let parsed;
            try {
              parsed = await simpleParser(msg.source);
            } catch {
              continue;
            }

            const fromText = parsed.from?.text ?? '';
            const subjectText = parsed.subject ?? '';
            const bodyText = typeof parsed.text === 'string' ? parsed.text : '';
            const attachments = parsed.attachments ?? [];

            for (const att of attachments) {
              if (found.length >= MAX_RETURNED_PDFS) break;
              const filename = sanitizeDisplayText(att.filename, 'bank-statement.pdf', 120);
              const contentType = (att.contentType ?? '').toLowerCase();
              if (!att.content) continue;

              const buf = Buffer.isBuffer(att.content) ? att.content : Buffer.from(att.content);
              if (buf.length === 0 || buf.length > MAX_PDF_BYTES) continue;

              const isPdf =
                contentType === 'application/pdf' ||
                contentType.includes('pdf') ||
                filename.toLowerCase().endsWith('.pdf');
              if (!isPdf && !hasPdfMagicBytes(buf)) continue;
              if (!hasPdfMagicBytes(buf)) continue;

              if (!matchesBankOrStatement(fromText, subjectText, bodyText, filename)) {
                continue;
              }

              pruneExpiredPdfs();
              const messageId = `imap-pdf-${crypto.randomBytes(8).toString('hex')}`;
              const dateIso = parsed.date
                ? parsed.date.toISOString().slice(0, 10)
                : new Date().toISOString().slice(0, 10);
              const encrypted = isPdfEncrypted(buf);

              inMemoryPdfs.set(messageId, {
                buffer: buf,
                filename,
                from: sanitizeDisplayText(fromText, 'Bank Alert', 100),
                subject: sanitizeDisplayText(subjectText, 'Bank Statement PDF', 140),
                date: dateIso,
                sizeBytes: buf.length,
                createdAt: Date.now(),
                encrypted,
              });

              found.push({
                messageId,
                subject: sanitizeDisplayText(subjectText, 'Bank Statement PDF', 140),
                from: sanitizeDisplayText(fromText, 'Bank Alert', 100),
                date: dateIso,
                filename,
                sizeBytes: buf.length,
                isPasswordProtected: encrypted,
              });
            }
          }
        }

        // Show newest bank statements first
        found.sort((a, b) => b.date.localeCompare(a.date));
      }

      logSafeServerEvent('info', 'gmail_imap_fetch_succeeded', {
        requestId,
        route: '/api/gmail/imap/fetch',
        status: 200,
        txCount: found.length,
        durationMs: Date.now() - startedAt,
      });

      ctx.sendJson(
        res,
        200,
        {
          ok: true,
          mode: 'imap_live',
          stored: false,
          scannedCount,
          statements: found,
        },
        req
      );
      return true;
    } catch (err) {
      logSafeServerEvent('error', 'gmail_imap_fetch_failed', {
        requestId,
        route: '/api/gmail/imap/fetch',
        status: 500,
        errorCode: 'upstream_error',
        durationMs: Date.now() - startedAt,
      });
      const rawMsg = err instanceof Error ? err.message.toLowerCase() : '';
      const isAuthFailure =
        rawMsg.includes('auth') ||
        rawMsg.includes('credential') ||
        rawMsg.includes('login') ||
        rawMsg.includes('invalid');
      ctx.sendJson(
        res,
        isAuthFailure ? 401 : 500,
        {
          ok: false,
          code: isAuthFailure ? 'imap_auth_failed' : 'imap_connection_failed',
          error: isAuthFailure
            ? 'Could not sign in to Gmail IMAP. Please double-check your Gmail App Password in Settings > Secrets, or load sandbox bank alerts.'
            : 'Could not connect to Gmail IMAP right now. Please retry in a moment or load sandbox bank alerts.',
        },
        req
      );
      return true;
    } finally {
      if (client) {
        try {
          await client.logout();
        } catch {
          try {
            client.close();
          } catch {
            // Ignore close errors
          }
        }
      }
    }
  }

  // 3. Parse an in-memory PDF statement attachment & wipe it immediately after parsing
  if (pathname === '/api/gmail/imap/parse' && method === 'POST') {
    const requestId = crypto.randomUUID().slice(0, 8);
    const startedAt = Date.now();
    let messageId = '';
    let keepForPasswordRetry = false;
    let encryptedBufferToWipe: Buffer | null = null;
    let decryptedBuffer: Buffer | null = null;

    try {
      const contentType = String(req.headers['content-type'] ?? '').toLowerCase();
      if (!contentType.startsWith('application/json')) {
        ctx.sendJson(res, 400, { ok: false, error: 'Expected JSON request.', code: 'invalid_request' }, req);
        return true;
      }

      const body = await readJsonBody(req, 16 * 1024);
      messageId = typeof body.messageId === 'string' ? body.messageId.trim() : '';
      const password = typeof body.password === 'string' ? body.password.trim() : '';

      if (!MESSAGE_ID_REGEX.test(messageId)) {
        ctx.sendJson(
          res,
          400,
          { ok: false, code: 'invalid_request', error: 'Invalid statement reference. Please fetch statements again.' },
          req
        );
        return true;
      }

      pruneExpiredPdfs();
      const stored = inMemoryPdfs.get(messageId);
      if (!stored) {
        ctx.sendJson(
          res,
          404,
          {
            ok: false,
            code: 'statement_expired',
            error: 'This statement was already cleared from memory. Please fetch statements again.',
          },
          req
        );
        return true;
      }

      const filename = stored.filename;

      if (stored.encrypted && !password) {
        keepForPasswordRetry = true;
        ctx.sendJson(
          res,
          422,
          {
            ok: false,
            code: 'pdf_password_required',
            error:
              'This bank statement PDF is password-protected. Enter your PDF unlock password and try again, or load sandbox bank alerts.',
          },
          req
        );
        return true;
      }

      let activeBuffer: Buffer;
      if (stored.encrypted) {
        try {
          decryptedBuffer = await decryptPdfBuffer(stored.buffer, password);
          activeBuffer = decryptedBuffer;
        } catch (decryptErr) {
          if (decryptErr instanceof PdfDecryptError) {
            if (decryptErr.code === 'pdf_wrong_password' || decryptErr.code === 'pdf_decrypt_timeout') {
              // Keep encrypted PDF briefly in memory so the user can retry without re-fetching Gmail.
              keepForPasswordRetry = true;
            } else {
              inMemoryPdfs.delete(messageId);
              encryptedBufferToWipe = stored.buffer;
            }
            ctx.sendJson(
              res,
              422,
              {
                ok: false,
                code: decryptErr.code,
                error: decryptErr.message,
              },
              req
            );
            return true;
          }
          throw decryptErr;
        }
      } else {
        activeBuffer = stored.buffer;
      }

      // Remove encrypted buffer from memory immediately once unlocked or ready to parse ("Read once, never stored")
      inMemoryPdfs.delete(messageId);
      encryptedBufferToWipe = stored.buffer;

      const apiKey = ctx.getApiKey();
      if (!apiKey) {
        ctx.sendJson(
          res,
          503,
          {
            ok: false,
            code: 'api_key_missing',
            error: 'No Gemini API key is configured. Please add one in Settings > Secrets.',
          },
          req
        );
        return true;
      }

      const formatHints = sniffPdfFormatHints(activeBuffer);
      const pdfBase64 = activeBuffer.toString('base64');

      const analyzed = await analyzeDualFormatStatementPdf({
        pdfBase64,
        apiKey,
        requestId,
        fileName: filename,
        formatHints,
      });

      logSafeServerEvent('info', 'gmail_imap_parse_succeeded', {
        requestId,
        route: '/api/gmail/imap/parse',
        status: 200,
        txCount: analyzed.rawTransactions.length,
        durationMs: Date.now() - startedAt,
      });

      ctx.sendJson(
        res,
        200,
        {
          ok: true,
          stored: false,
          mode: 'imap_live',
          filename,
          metadata: analyzed.metadata,
          bankName: analyzed.metadata.institutionName,
          statementPeriod: analyzed.metadata.statementPeriod,
          openingBalance: analyzed.metadata.openingBalance,
          closingBalance: analyzed.metadata.closingBalance,
          rawTransactions: analyzed.rawTransactions,
          extracted: analyzed.extracted,
          analysis: analyzed.analysis,
        },
        req
      );
      return true;
    } catch (err) {
      if (err instanceof GeminiServiceError) {
        ctx.sendJson(
          res,
          err.statusCode,
          { ok: false, error: err.message, code: err.code },
          req
        );
        return true;
      }
      ctx.sendJson(
        res,
        500,
        {
          ok: false,
          error: 'Could not parse this bank statement PDF right now. Please try again or load sandbox bank alerts.',
          code: 'server_error',
        },
        req
      );
      return true;
    } finally {
      if (decryptedBuffer) {
        decryptedBuffer.fill(0);
        decryptedBuffer = null;
      }
      if (!keepForPasswordRetry && messageId) {
        const leftover = inMemoryPdfs.get(messageId);
        if (leftover) {
          leftover.buffer.fill(0);
          inMemoryPdfs.delete(messageId);
        }
      }
      if (encryptedBufferToWipe && !keepForPasswordRetry) {
        encryptedBufferToWipe.fill(0);
        encryptedBufferToWipe = null;
      }
    }
  }

  return false;
}
