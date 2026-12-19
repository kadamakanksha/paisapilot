import crypto from 'node:crypto';
import type http from 'node:http';
import type { StatementFormat } from '../src/types/statement.js';
import { logSafeServerEvent } from './gemini.js';
import {
  ALLOWED_BANK_GMAIL_DOMAINS,
  GmailAuthError,
  buildSandboxGmailAlertTransactions,
  fetchLiveGmailBankStatements,
} from './gmailSync.js';

export const GOOGLE_GMAIL_SCOPES = [
  'https://www.googleapis.com/auth/gmail.readonly',
  'https://www.googleapis.com/auth/userinfo.email',
] as const;

const GOOGLE_AUTHORIZE_URL = 'https://accounts.google.com/o/oauth2/v2/auth';
const GOOGLE_TOKEN_URL = 'https://oauth2.googleapis.com/token';
const GOOGLE_USERINFO_URL = 'https://www.googleapis.com/oauth2/v2/userinfo';

const STATE_COOKIE_NAME = 'pp_gmail_state_nonce';
const SESSION_COOKIE_NAME = 'pp_gmail_session';
const STATE_TTL_MS = 10 * 60 * 1000; // 10 minutes
const SESSION_DEFAULT_TTL_MS = 55 * 60 * 1000; // 55 minutes (Google access tokens expire in 1 hour)
const MAX_PENDING_STATES = 1000;
const MAX_SESSIONS = 2000;
const OAUTH_HTTP_TIMEOUT_MS = 12000;

interface PendingOAuthState {
  nonceHash: string;
  expiresAt: number;
}

interface GmailSessionEntry {
  accessToken: string;
  maskedEmail: string;
  expiresAt: number;
}

const globalStore = globalThis as typeof globalThis & {
  __paisapilotGmailStates?: Map<string, PendingOAuthState>;
  __paisapilotGmailSessions?: Map<string, GmailSessionEntry>;
};

const pendingStates = (globalStore.__paisapilotGmailStates ??= new Map());
const gmailSessions = (globalStore.__paisapilotGmailSessions ??= new Map());

export interface GoogleOAuthEnvConfig {
  clientId: string;
  clientSecret: string;
  redirectUri: string;
  configured: boolean;
}

export function getAppUrl(): string {
  const raw = (process.env['APP_URL'] || 'http://localhost:3000').trim();
  return raw.replace(/\/+$/, '');
}

export function getGoogleRedirectUri(): string {
  const explicit = (process.env['GOOGLE_REDIRECT_URI'] || '').trim();
  if (explicit) {
    try {
      const parsed = new URL(explicit);
      const isValidProtocol = parsed.protocol === 'https:' || parsed.protocol === 'http:';
      const isCallbackPath =
        parsed.pathname === '/api/gmail/callback' || parsed.pathname === '/api/gmail/callback/';
      if (isValidProtocol && isCallbackPath) {
        return `${parsed.origin}/api/gmail/callback`;
      }
    } catch {
      // Fall back cleanly to APP_URL callback
    }
  }
  return `${getAppUrl()}/api/gmail/callback`;
}

export function getGoogleOAuthConfig(): GoogleOAuthEnvConfig {
  const clientId = (process.env['GOOGLE_CLIENT_ID'] || '').trim();
  const clientSecret = (process.env['GOOGLE_CLIENT_SECRET'] || '').trim();
  const redirectUri = getGoogleRedirectUri();
  return {
    clientId,
    clientSecret,
    redirectUri,
    configured: Boolean(clientId && clientSecret),
  };
}

function getExpectedOrigin(): string | null {
  try {
    return new URL(getAppUrl()).origin;
  } catch {
    return null;
  }
}

function isHttpsAppUrl(): boolean {
  try {
    return new URL(getAppUrl()).protocol === 'https:';
  } catch {
    return false;
  }
}

function isAllowedCookieMutationOrigin(req: http.IncomingMessage): boolean {
  const origin = req.headers.origin;
  if (!origin || typeof origin !== 'string') return false;
  const expected = getExpectedOrigin();
  if (expected && origin === expected) return true;
  try {
    const parsed = new URL(origin);
    if (!process.env['APP_URL']?.trim()) {
      const host = parsed.hostname.toLowerCase();
      return host === 'localhost' || host === '127.0.0.1';
    }
  } catch {
    return false;
  }
  return false;
}

function parseCookies(req: http.IncomingMessage): Record<string, string> {
  const header = req.headers.cookie;
  const out: Record<string, string> = {};
  if (!header || typeof header !== 'string') return out;
  for (const part of header.split(';')) {
    const idx = part.indexOf('=');
    if (idx <= 0) continue;
    const key = part.slice(0, idx).trim();
    const rawVal = part.slice(idx + 1).trim();
    try {
      out[key] = decodeURIComponent(rawVal);
    } catch {
      out[key] = rawVal;
    }
  }
  return out;
}

function serializeCookie(
  name: string,
  value: string,
  options: { path: string; maxAge: number }
): string {
  const parts = [
    `${name}=${encodeURIComponent(value)}`,
    `Path=${options.path}`,
    `Max-Age=${Math.max(0, Math.floor(options.maxAge))}`,
    'HttpOnly',
  ];
  if (isHttpsAppUrl()) {
    parts.push('Secure', 'SameSite=None');
  } else {
    parts.push('SameSite=Lax');
  }
  return parts.join('; ');
}

function sha256Hex(value: string): string {
  return crypto.createHash('sha256').update(value, 'utf8').digest('hex');
}

function maskEmailAddress(email: string | undefined): string {
  if (!email || !email.includes('@')) return 'Gmail';
  const [local, domain] = email.split('@');
  if (!local || !domain) return 'Gmail';
  const head = local.slice(0, Math.min(2, local.length));
  return `${head}•••@${domain}`;
}

function createOAuthState(): { state: string; nonce: string } {
  const now = Date.now();
  for (const [key, entry] of pendingStates.entries()) {
    if (entry.expiresAt <= now) pendingStates.delete(key);
  }
  while (pendingStates.size >= MAX_PENDING_STATES) {
    const oldest = pendingStates.keys().next().value;
    if (!oldest) break;
    pendingStates.delete(oldest);
  }
  const state = crypto.randomBytes(32).toString('hex');
  const nonce = crypto.randomBytes(32).toString('hex');
  pendingStates.set(state, {
    nonceHash: sha256Hex(nonce),
    expiresAt: now + STATE_TTL_MS,
  });
  return { state, nonce };
}

function consumeOAuthState(
  incomingState: string | undefined,
  cookieNonce: string | undefined
): boolean {
  if (!incomingState || !cookieNonce) return false;
  const entry = pendingStates.get(incomingState);
  if (!entry) return false;
  pendingStates.delete(incomingState); // Single-use CSRF state
  if (entry.expiresAt <= Date.now()) return false;

  const expectedBuf = Buffer.from(entry.nonceHash, 'utf8');
  const actualBuf = Buffer.from(sha256Hex(cookieNonce), 'utf8');
  return (
    expectedBuf.length === actualBuf.length &&
    crypto.timingSafeEqual(expectedBuf, actualBuf)
  );
}

function saveGmailSession(
  accessToken: string,
  maskedEmail: string,
  expiresInSeconds?: number
): { sessionId: string; ttlMs: number } {
  const now = Date.now();
  for (const [key, entry] of gmailSessions.entries()) {
    if (entry.expiresAt <= now) gmailSessions.delete(key);
  }
  while (gmailSessions.size >= MAX_SESSIONS) {
    const oldest = gmailSessions.keys().next().value;
    if (!oldest) break;
    gmailSessions.delete(oldest);
  }
  const ttlMs =
    typeof expiresInSeconds === 'number' && Number.isFinite(expiresInSeconds) && expiresInSeconds > 60
      ? Math.min(expiresInSeconds * 1000, 60 * 60 * 1000)
      : SESSION_DEFAULT_TTL_MS;
  const sessionId = crypto.randomBytes(32).toString('hex');
  gmailSessions.set(sessionId, {
    accessToken,
    maskedEmail,
    expiresAt: now + ttlMs,
  });
  return { sessionId, ttlMs };
}

function getGmailSession(sessionId: string | undefined): GmailSessionEntry | null {
  if (!sessionId) return null;
  const entry = gmailSessions.get(sessionId);
  if (!entry) return null;
  if (entry.expiresAt <= Date.now()) {
    gmailSessions.delete(sessionId);
    return null;
  }
  return entry;
}

function deleteGmailSession(sessionId: string | undefined): void {
  if (sessionId) gmailSessions.delete(sessionId);
}

function renderOAuthCallbackHtml(
  payload:
    | { type: 'OAUTH_AUTH_SUCCESS'; maskedEmail: string }
    | { type: 'OAUTH_AUTH_ERROR'; error: string }
): string {
  const safeJson = JSON.stringify(payload).replace(/</g, '\\u003c');
  const statusText =
    payload.type === 'OAUTH_AUTH_SUCCESS'
      ? 'Gmail connected securely. This window will close automatically.'
      : 'Gmail sign-in could not be completed. You can close this window and try again.';

  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>PaisaPilot — Gmail Authorization</title>
    <style>
      body {
        font-family: system-ui, -apple-system, sans-serif;
        background: #F6FAFA;
        color: #1E2A2B;
        display: flex;
        min-height: 100vh;
        margin: 0;
        align-items: center;
        justify-content: center;
        padding: 24px;
        text-align: center;
      }
      p { max-width: 360px; line-height: 1.5; font-size: 14px; color: #526061; }
    </style>
  </head>
  <body>
    <p>${statusText}</p>
    <script>
      (function () {
        var msg = ${safeJson};
        if (window.opener && !window.opener.closed) {
          window.opener.postMessage(msg, window.location.origin);
          window.close();
        } else {
          window.location.href = '/';
        }
      })();
    </script>
  </body>
</html>`;
}

function sendHtml(
  res: http.ServerResponse,
  statusCode: number,
  html: string,
  extraHeaders?: Record<string, string | string[]>
): void {
  res.writeHead(statusCode, {
    'Content-Type': 'text/html; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
    ...extraHeaders,
  });
  res.end(html);
}

function readOptionalJsonBody(
  req: http.IncomingMessage,
  maxBytes: number
): Promise<Record<string, unknown>> {
  return new Promise((resolve, reject) => {
    const contentType = String(req.headers['content-type'] ?? '').toLowerCase();
    if (!contentType.startsWith('application/json')) {
      resolve({});
      return;
    }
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
          resolve({});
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

async function fetchWithTimeout(
  url: string,
  init: RequestInit,
  timeoutMs = OAUTH_HTTP_TIMEOUT_MS
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

export interface GmailOAuthRouteContext {
  sendJson: (
    res: http.ServerResponse,
    statusCode: number,
    body: unknown,
    req?: http.IncomingMessage,
    extraHeaders?: Record<string, string | string[]>
  ) => void;
  getApiKey: () => string | null;
}

/**
 * Handles Google Cloud OAuth 2.0 routes for Gmail-only bank statement & UPI alert sync:
 * - GET /api/gmail/status
 * - GET /api/gmail/auth-url
 * - GET /api/gmail/callback (and trailing slash /api/gmail/callback/)
 * - POST /api/gmail/statements/fetch
 * - POST /api/gmail/disconnect
 */
export async function handleGmailOAuthRoutes(
  req: http.IncomingMessage,
  res: http.ServerResponse,
  parsedUrl: URL,
  method: string,
  ctx: GmailOAuthRouteContext
): Promise<boolean> {
  const pathname = parsedUrl.pathname;

  // 1. Status & capability check (never exposes secrets or tokens)
  if (pathname === '/api/gmail/status' && method === 'GET') {
    const config = getGoogleOAuthConfig();
    const cookies = parseCookies(req);
    const session = getGmailSession(cookies[SESSION_COOKIE_NAME]);

    ctx.sendJson(
      res,
      200,
      {
        ok: true,
        configured: config.configured,
        sandboxAvailable: true,
        connected: Boolean(session),
        maskedEmail: session?.maskedEmail ?? null,
        scope: GOOGLE_GMAIL_SCOPES.join(' '),
        allowedSenderDomains: [...ALLOWED_BANK_GMAIL_DOMAINS],
        redirectUri: config.redirectUri,
        mode: config.configured ? 'live_oauth' : 'sandbox_ready',
      },
      req
    );
    return true;
  }

  // 2. Generate Google OAuth 2.0 Authorization URL with browser-bound CSRF state cookie
  if (pathname === '/api/gmail/auth-url' && method === 'GET') {
    const config = getGoogleOAuthConfig();
    if (!config.configured) {
      ctx.sendJson(
        res,
        503,
        {
          ok: false,
          configured: false,
          sandboxAvailable: true,
          error:
            'Google OAuth credentials are not configured yet. Add GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET in Settings > Secrets, or use Sandbox Preview.',
          code: 'gmail_oauth_not_configured',
        },
        req
      );
      return true;
    }

    const { state, nonce } = createOAuthState();
    const params = new URLSearchParams({
      client_id: config.clientId,
      redirect_uri: config.redirectUri,
      response_type: 'code',
      scope: GOOGLE_GMAIL_SCOPES.join(' '),
      state,
      access_type: 'online',
      prompt: 'select_account consent',
      include_granted_scopes: 'false',
    });

    const authUrl = `${GOOGLE_AUTHORIZE_URL}?${params.toString()}`;
    const stateCookie = serializeCookie(STATE_COOKIE_NAME, nonce, {
      path: '/api/gmail/callback',
      maxAge: STATE_TTL_MS / 1000,
    });

    ctx.sendJson(
      res,
      200,
      {
        ok: true,
        url: authUrl,
        redirectUri: config.redirectUri,
      },
      req,
      { 'Set-Cookie': stateCookie }
    );
    return true;
  }

  // 3. Google OAuth 2.0 Callback handler (register both with and without trailing slash)
  if ((pathname === '/api/gmail/callback' || pathname === '/api/gmail/callback/') && method === 'GET') {
    const error = parsedUrl.searchParams.get('error') ?? undefined;
    const code = parsedUrl.searchParams.get('code') ?? undefined;
    const state = parsedUrl.searchParams.get('state') ?? undefined;
    const cookies = parseCookies(req);
    const stateNonce = cookies[STATE_COOKIE_NAME];

    const clearStateCookie = serializeCookie(STATE_COOKIE_NAME, '', {
      path: '/api/gmail/callback',
      maxAge: 0,
    });

    if (error) {
      const friendlyError =
        error === 'access_denied'
          ? 'Google sign-in access was denied. Make sure your Google account is added as a Test User in Google Cloud OAuth Consent Screen and try again.'
          : 'Google sign-in was cancelled or denied. Please try again.';
      sendHtml(
        res,
        400,
        renderOAuthCallbackHtml({ type: 'OAUTH_AUTH_ERROR', error: friendlyError }),
        { 'Set-Cookie': clearStateCookie }
      );
      return true;
    }

    if (!code || !consumeOAuthState(state, stateNonce)) {
      sendHtml(
        res,
        400,
        renderOAuthCallbackHtml({
          type: 'OAUTH_AUTH_ERROR',
          error: 'Invalid or expired sign-in session. Please try connecting Gmail again.',
        }),
        { 'Set-Cookie': clearStateCookie }
      );
      return true;
    }

    const config = getGoogleOAuthConfig();
    if (!config.configured) {
      sendHtml(
        res,
        500,
        renderOAuthCallbackHtml({
          type: 'OAUTH_AUTH_ERROR',
          error: 'Google OAuth credentials are missing on the server.',
        }),
        { 'Set-Cookie': clearStateCookie }
      );
      return true;
    }

    try {
      const tokenResp = await fetchWithTimeout(GOOGLE_TOKEN_URL, {
        method: 'POST',
        headers: {
          Accept: 'application/json',
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body: new URLSearchParams({
          grant_type: 'authorization_code',
          client_id: config.clientId,
          client_secret: config.clientSecret,
          code,
          redirect_uri: config.redirectUri,
        }),
      });

      const tokenData = (await tokenResp.json().catch(() => null)) as {
        access_token?: string;
        expires_in?: number;
        error?: string;
      } | null;

      if (!tokenResp.ok || !tokenData?.access_token) {
        logSafeServerEvent('error', 'gmail_oauth_token_exchange_failed', {
          route: '/api/gmail/callback',
          status: tokenResp.status,
          errorCode: 'upstream_error',
        });
        sendHtml(
          res,
          400,
          renderOAuthCallbackHtml({
            type: 'OAUTH_AUTH_ERROR',
            error: 'Could not complete Google token exchange. Check your redirect URI and try again.',
          }),
          { 'Set-Cookie': clearStateCookie }
        );
        return true;
      }

      let maskedEmail = 'Gmail';
      try {
        const userResp = await fetchWithTimeout(GOOGLE_USERINFO_URL, {
          method: 'GET',
          headers: {
            Authorization: `Bearer ${tokenData.access_token}`,
            Accept: 'application/json',
          },
        });
        if (userResp.ok) {
          const userInfo = (await userResp.json().catch(() => null)) as { email?: string } | null;
          maskedEmail = maskEmailAddress(userInfo?.email);
        }
      } catch {
        // Keep generic maskedEmail label if userinfo fetch times out
      }

      const { sessionId, ttlMs } = saveGmailSession(
        tokenData.access_token,
        maskedEmail,
        tokenData.expires_in
      );
      const sessionCookie = serializeCookie(SESSION_COOKIE_NAME, sessionId, {
        path: '/',
        maxAge: ttlMs / 1000,
      });

      sendHtml(
        res,
        200,
        renderOAuthCallbackHtml({ type: 'OAUTH_AUTH_SUCCESS', maskedEmail }),
        { 'Set-Cookie': [clearStateCookie, sessionCookie] }
      );
      return true;
    } catch {
      // Never return 502/503/504 from callback (Nginx intercepts those status codes with warmup.html)
      sendHtml(
        res,
        500,
        renderOAuthCallbackHtml({
          type: 'OAUTH_AUTH_ERROR',
          error: 'Could not reach Google to finish sign-in. Please try again.',
        }),
        { 'Set-Cookie': clearStateCookie }
      );
      return true;
    }
  }

  // 3b. Instant Demo / Read-Only Preview Sync (zero popups, zero verification screens)
  if (pathname === '/api/gmail/demo-sync' && method === 'POST') {
    const requestId = crypto.randomUUID().slice(0, 8);
    const startedAt = Date.now();
    try {
      const body = await readOptionalJsonBody(req, 16 * 1024);
      const rawEmail =
        typeof body.email === 'string'
          ? body.email.trim().replace(/[\r\n\t\0]/g, '').slice(0, 120)
          : '';
      const validEmail = rawEmail && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(rawEmail)
        ? rawEmail
        : 'demo.earner@gmail.com';
      const maskedEmail = maskEmailAddress(validEmail);
      const result = buildSandboxGmailAlertTransactions();

      logSafeServerEvent('info', 'gmail_demo_sync_succeeded', {
        requestId,
        route: '/api/gmail/demo-sync',
        status: 200,
        txCount: result.transactions.length,
        durationMs: Date.now() - startedAt,
      });

      ctx.sendJson(
        res,
        200,
        {
          ok: true,
          mode: 'demo_sync',
          stored: false,
          maskedEmail,
          bankName: result.bankName,
          statementPeriod: result.statementPeriod,
          openingBalance: result.openingBalance,
          closingBalance: result.closingBalance,
          balanceVerified: true,
          allowedSenderDomains: [...ALLOWED_BANK_GMAIL_DOMAINS],
          emailsScanned: result.emailsScanned,
          alertsMatched: result.alertsMatched,
          pdfsParsed: result.pdfsParsed,
          lastSyncedAt: new Date().toISOString(),
          format: 'bank_pdf' as StatementFormat,
          transactions: result.transactions,
        },
        req
      );
      return true;
    } catch {
      ctx.sendJson(
        res,
        400,
        { error: 'Could not run instant sync right now. Please try again.', code: 'invalid_request' },
        req
      );
      return true;
    }
  }

  // 4. Fetch Indian bank statement emails, PDF attachments & UPI alerts (strict allowlist only)
  if (pathname === '/api/gmail/statements/fetch' && method === 'POST') {
    const requestId = crypto.randomUUID().slice(0, 8);
    const startedAt = Date.now();
    try {
      const body = await readOptionalJsonBody(req, 64 * 1024);

      if (body.sandbox === true) {
        const result = buildSandboxGmailAlertTransactions();
        logSafeServerEvent('info', 'gmail_sandbox_sync_succeeded', {
          requestId,
          route: '/api/gmail/statements/fetch',
          status: 200,
          txCount: result.transactions.length,
          durationMs: Date.now() - startedAt,
        });
        ctx.sendJson(
          res,
          200,
          {
            ok: true,
            mode: 'sandbox',
            stored: false,
            bankName: result.bankName,
            statementPeriod: result.statementPeriod,
            openingBalance: result.openingBalance,
            closingBalance: result.closingBalance,
            balanceVerified: true,
            allowedSenderDomains: [...ALLOWED_BANK_GMAIL_DOMAINS],
            emailsScanned: result.emailsScanned,
            alertsMatched: result.alertsMatched,
            pdfsParsed: result.pdfsParsed,
            lastSyncedAt: new Date().toISOString(),
            format: 'bank_pdf' as StatementFormat,
            transactions: result.transactions,
          },
          req
        );
        return true;
      }

      const authHeader = String(req.headers['authorization'] ?? '').trim();
      const bearerToken = authHeader.toLowerCase().startsWith('bearer ')
        ? authHeader.slice(7).trim()
        : '';

      let accessToken = bearerToken;
      if (!accessToken) {
        const cookies = parseCookies(req);
        const session = getGmailSession(cookies[SESSION_COOKIE_NAME]);
        if (session) {
          // Verify Origin on cookie-authenticated POST mutation
          if (!isAllowedCookieMutationOrigin(req)) {
            ctx.sendJson(res, 403, { error: 'Forbidden origin.', code: 'invalid_request' }, req);
            return true;
          }
          accessToken = session.accessToken;
        }
      }

      if (!accessToken) {
        ctx.sendJson(
          res,
          401,
          {
            error: 'Please connect your bank-linked Gmail account first.',
            code: 'gmail_auth_required',
          },
          req
        );
        return true;
      }

      const result = await fetchLiveGmailBankStatements(accessToken, {
        geminiApiKey: ctx.getApiKey(),
        requestId,
      });

      logSafeServerEvent('info', 'gmail_live_sync_succeeded', {
        requestId,
        route: '/api/gmail/statements/fetch',
        status: 200,
        txCount: result.transactions.length,
        durationMs: Date.now() - startedAt,
      });

      ctx.sendJson(
        res,
        200,
        {
          ok: true,
          mode: 'live_oauth',
          stored: false,
          allowedSenderDomains: [...ALLOWED_BANK_GMAIL_DOMAINS],
          emailsScanned: result.emailsScanned,
          alertsMatched: result.alertsMatched,
          pdfsParsed: result.pdfsParsed,
          lastSyncedAt: new Date().toISOString(),
          format: (result.pdfsParsed > 0 ? 'bank_pdf' : 'gpay_pdf') as StatementFormat,
          transactions: result.transactions,
        },
        req
      );
      return true;
    } catch (err) {
      if (err instanceof GmailAuthError) {
        ctx.sendJson(
          res,
          err.statusCode,
          { error: err.message, code: err.code },
          req
        );
        return true;
      }
      const tooLarge = err instanceof Error && err.message === 'PAYLOAD_TOO_LARGE';
      ctx.sendJson(
        res,
        tooLarge ? 413 : 500,
        {
          error: 'Could not sync Gmail bank statements right now. Please try again.',
          code: 'server_error',
        },
        req
      );
      return true;
    }
  }

  // 5. Disconnect Gmail & clear server-side session token
  if (pathname === '/api/gmail/disconnect' && method === 'POST') {
    const cookies = parseCookies(req);
    const sid = cookies[SESSION_COOKIE_NAME];
    if (sid && !isAllowedCookieMutationOrigin(req)) {
      ctx.sendJson(res, 403, { error: 'Forbidden origin.', code: 'invalid_request' }, req);
      return true;
    }
    deleteGmailSession(sid);
    const clearSessionCookie = serializeCookie(SESSION_COOKIE_NAME, '', {
      path: '/',
      maxAge: 0,
    });
    ctx.sendJson(
      res,
      200,
      { ok: true, disconnected: true },
      req,
      { 'Set-Cookie': clearSessionCookie }
    );
    return true;
  }

  return false;
}
