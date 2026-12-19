import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApiHandler } from '../server/index';
import {
  ALLOWED_BANK_GMAIL_DOMAINS,
  GMAIL_BANK_ALERT_QUERY,
} from '../server/gmailSync';
import type { RawExtractedTransaction } from '../src/types/statement';
import { mergeTransactionsIncremental } from '../src/utils/incrementalMerge';

describe('Google Cloud OAuth 2.0 Gmail-Only Sync routes', () => {
  let server: http.Server;
  let baseUrl: string;
  const origClientId = process.env.GOOGLE_CLIENT_ID;
  const origClientSecret = process.env.GOOGLE_CLIENT_SECRET;
  const origRedirectUri = process.env.GOOGLE_REDIRECT_URI;
  const origAppUrl = process.env.APP_URL;

  beforeAll(async () => {
    delete process.env.GOOGLE_CLIENT_ID;
    delete process.env.GOOGLE_CLIENT_SECRET;
    delete process.env.GOOGLE_REDIRECT_URI;

    const handler = createApiHandler({
      config: {
        port: 0,
        host: '127.0.0.1',
        modelName: 'gemini-3.5-flash-lite',
        apiKey: null,
        hasApiKey: false,
      },
    });
    server = http.createServer((req, res) => {
      void handler(req, res);
    });
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    const addr = server.address() as AddressInfo;
    baseUrl = `http://127.0.0.1:${addr.port}`;
  });

  afterAll(async () => {
    if (origClientId === undefined) delete process.env.GOOGLE_CLIENT_ID;
    else process.env.GOOGLE_CLIENT_ID = origClientId;
    if (origClientSecret === undefined) delete process.env.GOOGLE_CLIENT_SECRET;
    else process.env.GOOGLE_CLIENT_SECRET = origClientSecret;
    if (origRedirectUri === undefined) delete process.env.GOOGLE_REDIRECT_URI;
    else process.env.GOOGLE_REDIRECT_URI = origRedirectUri;
    if (origAppUrl === undefined) delete process.env.APP_URL;
    else process.env.APP_URL = origAppUrl;

    await new Promise<void>((resolve) => server.close(() => resolve()));
  });

  it('strictly scopes Gmail query to all 7 Indian bank & UPI domains and reports unconfigured cleanly', async () => {
    for (const domain of [
      'hdfcbank.net',
      'icicibank.com',
      'sbi.co.in',
      'axisbank.com',
      'kotak.com',
      'yesbank.in',
      'paytm.com',
    ]) {
      expect(ALLOWED_BANK_GMAIL_DOMAINS).toContain(domain);
      expect(GMAIL_BANK_ALERT_QUERY).toContain(domain);
    }

    const statusRes = await fetch(`${baseUrl}/api/gmail/status`);
    expect(statusRes.status).toBe(200);
    const statusBody = (await statusRes.json()) as {
      ok: boolean;
      configured: boolean;
      connected: boolean;
      sandboxAvailable: boolean;
      allowedSenderDomains: string[];
      mode: string;
    };
    expect(statusBody.ok).toBe(true);
    expect(statusBody.configured).toBe(false);
    expect(statusBody.connected).toBe(false);
    expect(statusBody.sandboxAvailable).toBe(true);
    expect(statusBody.mode).toBe('sandbox_ready');
    expect(statusBody.allowedSenderDomains).toContain('yesbank.in');

    // auth-url returns 503 cleanly when GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET are absent
    const authUrlRes = await fetch(`${baseUrl}/api/gmail/auth-url`);
    expect(authUrlRes.status).toBe(503);
    const authUrlBody = (await authUrlRes.json()) as { configured: boolean; code: string };
    expect(authUrlBody.configured).toBe(false);
    expect(authUrlBody.code).toBe('gmail_oauth_not_configured');
  });

  it('builds Google OAuth 2.0 URL from env vars with CSRF cookie and rejects bad callback state', async () => {
    process.env.GOOGLE_CLIENT_ID = 'test-client-id.apps.googleusercontent.com';
    process.env.GOOGLE_CLIENT_SECRET = 'test-client-secret';
    process.env.APP_URL = 'https://example-paisapilot.run.app';
    delete process.env.GOOGLE_REDIRECT_URI;

    try {
      const authUrlRes = await fetch(`${baseUrl}/api/gmail/auth-url`);
      expect(authUrlRes.status).toBe(200);
      const setCookie = authUrlRes.headers.get('set-cookie') ?? '';
      expect(setCookie).toContain('pp_gmail_state_nonce=');
      expect(setCookie).toContain('HttpOnly');

      const body = (await authUrlRes.json()) as { ok: boolean; url: string; redirectUri: string };
      expect(body.ok).toBe(true);
      expect(body.redirectUri).toBe('https://example-paisapilot.run.app/api/gmail/callback');

      const parsed = new URL(body.url);
      expect(parsed.origin).toBe('https://accounts.google.com');
      expect(parsed.searchParams.get('client_id')).toBe('test-client-id.apps.googleusercontent.com');
      expect(parsed.searchParams.get('redirect_uri')).toBe(
        'https://example-paisapilot.run.app/api/gmail/callback'
      );
      const scope = parsed.searchParams.get('scope') ?? '';
      expect(scope).toContain('https://www.googleapis.com/auth/gmail.readonly');
      expect(scope).toContain('https://www.googleapis.com/auth/userinfo.email');
      expect(parsed.searchParams.get('state')).toBeTruthy();

      // Callback without valid state cookie must fail with 400 HTML OAUTH_AUTH_ERROR
      const badCallback = await fetch(`${baseUrl}/api/gmail/callback?code=fake&state=invalid`);
      expect(badCallback.status).toBe(400);
      const html = await badCallback.text();
      expect(html).toContain('OAUTH_AUTH_ERROR');
      expect(html).toContain('window.opener.postMessage');

      // Removed AA routes must return 404
      const aaRes = await fetch(`${baseUrl}/api/sync/aa/initiate`, { method: 'POST' });
      expect(aaRes.status).toBe(404);
    } finally {
      delete process.env.GOOGLE_CLIENT_ID;
      delete process.env.GOOGLE_CLIENT_SECRET;
      delete process.env.APP_URL;
    }
  });

  it('requires auth for live /api/gmail/statements/fetch and serves sandbox bank alerts cleanly', async () => {
    const unauthRes = await fetch(`${baseUrl}/api/gmail/statements/fetch`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({}),
    });
    expect(unauthRes.status).toBe(401);

    const sandboxRes = await fetch(`${baseUrl}/api/gmail/statements/fetch`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ sandbox: true }),
    });
    expect(sandboxRes.status).toBe(200);
    const sandboxBody = (await sandboxRes.json()) as {
      ok: boolean;
      mode: string;
      stored: boolean;
      allowedSenderDomains: string[];
      transactions: RawExtractedTransaction[];
    };
    expect(sandboxBody.ok).toBe(true);
    expect(sandboxBody.mode).toBe('sandbox');
    expect(sandboxBody.stored).toBe(false);
    expect(sandboxBody.allowedSenderDomains).toContain('yesbank.in');
    expect(sandboxBody.transactions.some((t) => t.time === '08:40')).toBe(true);
    expect(sandboxBody.transactions.some((t) => t.time === '18:45')).toBe(true);

    const disconnectRes = await fetch(`${baseUrl}/api/gmail/disconnect`, { method: 'POST' });
    expect(disconnectRes.status).toBe(200);
  });

  it('serves instant balanced Indian bank & UPI data via POST /api/gmail/demo-sync', async () => {
    const res = await fetch(`${baseUrl}/api/gmail/demo-sync`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'arjun.sharma@gmail.com' }),
    });
    expect(res.status).toBe(200);
    const body = (await res.json()) as {
      ok: boolean;
      mode: string;
      stored: boolean;
      maskedEmail: string;
      openingBalance: number;
      closingBalance: number;
      balanceVerified: boolean;
      transactions: RawExtractedTransaction[];
    };
    expect(body.ok).toBe(true);
    expect(body.mode).toBe('demo_sync');
    expect(body.stored).toBe(false);
    expect(body.balanceVerified).toBe(true);
    expect(body.maskedEmail).toBe('ar•••@gmail.com');
    expect(body.transactions.length).toBeGreaterThanOrEqual(18);

    // Exact arithmetic reconciliation check
    const delta = body.transactions.reduce(
      (sum, tx) => sum + (tx.direction === 'credit' ? tx.amount : -tx.amount),
      0
    );
    expect(Math.round((body.openingBalance + delta) * 100)).toBe(
      Math.round(body.closingBalance * 100)
    );
    // Contains auto-rickshaw rides (₹40–₹150) & morning chai/breakfast
    expect(
      body.transactions.some(
        (tx) => tx.payeeName.toLowerCase().includes('auto') && tx.amount >= 40 && tx.amount <= 150
      )
    ).toBe(true);
    expect(
      body.transactions.some((tx) => tx.payeeName.toLowerCase().includes('chai') && Boolean(tx.time))
    ).toBe(true);
  });

  it('merges bank balances with Gmail timestamps and deduplicates overlapping RRNs and date+amount+direction', () => {
    const bankRow: RawExtractedTransaction = {
      id: 'bank-1',
      date: '2026-12-18',
      rawNarration: 'UPI/DR/609800001003/AMRUTULYA',
      payeeName: 'Amrutulya',
      upiRrn: '609800001003',
      amount: 35,
      direction: 'debit',
      runningBalance: 50625,
      sourceType: 'bank_pdf',
    };
    const bankNoRrn: RawExtractedTransaction = {
      id: 'bank-2',
      date: '2026-12-18',
      rawNarration: 'UPI DEBIT QR',
      payeeName: 'QR Merchant',
      amount: 60,
      direction: 'debit',
      runningBalance: 50565,
      sourceType: 'bank_pdf',
    };

    const gmailIncoming: RawExtractedTransaction[] = [
      {
        id: 'gmail-1',
        date: '2026-12-18',
        time: '08:40',
        rawNarration: 'Rs.35 debited to paytmqr2810@paytm Ref 609800001003',
        payeeName: 'Amrutulya Chai',
        upiId: 'paytmqr2810@paytm',
        upiRrn: '609800001003',
        amount: 35,
        direction: 'debit',
        sourceType: 'upi_app_pdf',
      },
      {
        id: 'gmail-2',
        date: '2026-12-18',
        time: '08:55',
        rawNarration: 'Rs.60 paid to Sai Tiffin',
        payeeName: 'Sai Tiffin',
        amount: 60,
        direction: 'debit',
        sourceType: 'upi_app_pdf',
      },
      {
        id: 'gmail-3',
        date: '2026-12-18',
        time: '18:45',
        rawNarration: 'Rs.80 paid to mahesh.auto@oksbi Ref 609800009999',
        payeeName: 'Mahesh Auto',
        upiId: 'mahesh.auto@oksbi',
        upiRrn: '609800009999',
        amount: 80,
        direction: 'debit',
        sourceType: 'upi_app_pdf',
      },
    ];

    const merged = mergeTransactionsIncremental({
      existing: [bankRow, bankNoRrn],
      existingFormats: ['bank_pdf'],
      incoming: gmailIncoming,
      incomingFormat: 'gpay_pdf',
    });

    expect(merged.transactions).toHaveLength(3);
    expect(merged.addedCount).toBe(1);
    expect(merged.duplicatesSkipped).toBe(2);

    const enrichedChai = merged.transactions.find((t) => t.upiRrn === '609800001003');
    expect(enrichedChai?.runningBalance).toBe(50625);
    expect(enrichedChai?.time).toBe('08:40');
    expect(enrichedChai?.upiId).toBe('paytmqr2810@paytm');
  });

  it('validates Gmail IMAP status, fetch, and parse endpoints safely without exposing secrets', async () => {
    const origImapUser = process.env.IMAP_USER;
    const origImapPass = process.env.IMAP_APP_PASSWORD;

    try {
      delete process.env.IMAP_USER;
      delete process.env.IMAP_APP_PASSWORD;

      const statusRes = await fetch(`${baseUrl}/api/gmail/imap/status`);
      expect(statusRes.status).toBe(200);
      const statusBody = (await statusRes.json()) as {
        ok: boolean;
        configured: boolean;
        sandboxAvailable: boolean;
      };
      expect(statusBody.ok).toBe(true);
      expect(statusBody.configured).toBe(false);
      expect(statusBody.sandboxAvailable).toBe(true);

      // Invalid email -> 400
      const badEmailRes = await fetch(`${baseUrl}/api/gmail/imap/fetch`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: 'not-an-email' }),
      });
      expect(badEmailRes.status).toBe(400);

      // Missing IMAP secrets -> 503 imap_not_configured
      const missingRes = await fetch(`${baseUrl}/api/gmail/imap/fetch`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: 'user@gmail.com' }),
      });
      expect(missingRes.status).toBe(503);
      const missingBody = (await missingRes.json()) as { code: string };
      expect(missingBody.code).toBe('imap_not_configured');

      // Configured secrets but wrong email -> 403 imap_email_mismatch (never connects to Gmail)
      process.env.IMAP_USER = 'configured.user@gmail.com';
      process.env.IMAP_APP_PASSWORD = 'abcd efgh ijkl mnop';
      const mismatchRes = await fetch(`${baseUrl}/api/gmail/imap/fetch`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: 'someone.else@gmail.com' }),
      });
      expect(mismatchRes.status).toBe(403);
      const mismatchBody = (await mismatchRes.json()) as { code: string };
      expect(mismatchBody.code).toBe('imap_email_mismatch');
      const mismatchText = JSON.stringify(mismatchBody);
      expect(mismatchText).not.toContain('configured.user@gmail.com');
      expect(mismatchText).not.toContain('abcd efgh');

      // Parse rejects malformed messageId -> 400
      const badIdRes = await fetch(`${baseUrl}/api/gmail/imap/parse`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ messageId: '../etc/passwd' }),
      });
      expect(badIdRes.status).toBe(400);

      // Parse rejects unknown/expired valid-format messageId -> 404
      const missingIdRes = await fetch(`${baseUrl}/api/gmail/imap/parse`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ messageId: 'imap-pdf-0123456789abcdef' }),
      });
      expect(missingIdRes.status).toBe(404);
      const missingIdBody = (await missingIdRes.json()) as { code: string };
      expect(missingIdBody.code).toBe('statement_expired');
    } finally {
      if (origImapUser === undefined) delete process.env.IMAP_USER;
      else process.env.IMAP_USER = origImapUser;
      if (origImapPass === undefined) delete process.env.IMAP_APP_PASSWORD;
      else process.env.IMAP_APP_PASSWORD = origImapPass;
    }
  });
});
