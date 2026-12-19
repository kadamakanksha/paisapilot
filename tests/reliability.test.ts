import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import type { AddressInfo } from 'node:net';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApiHandler } from '../server/index';
import { analyzeStatement, buildCoachSummary } from '../shared/analyze';
import { ErrorBoundary } from '../src/components/ErrorBoundary';
import { createDemoStatement } from '../src/lib/demo-statement';
import {
  MAX_UPLOAD_PDF_BYTES,
  hasPdfMagicHeader,
  validatePdfBytes,
} from '../src/lib/upload-check';

function makeValidCoachSummary() {
  return buildCoachSummary(analyzeStatement(createDemoStatement()));
}

describe('PaisaPilot /api/coach input validation', () => {
  let server: http.Server;
  let baseUrl: string;

  beforeAll(async () => {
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
    await new Promise<void>((resolve) => server.close(() => resolve()));
  });

  it('rejects invalid userMode with HTTP 400 JSON error', async () => {
    const res = await fetch(`${baseUrl}/api/coach`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        message: 'How did I do?',
        language: 'en',
        userMode: 'invalid_mode',
        summary: makeValidCoachSummary(),
      }),
    });
    expect(res.status).toBe(400);
    const body = (await res.json()) as Record<string, unknown>;
    expect(body.code).toBe('invalid_request');
    expect(String(body.error)).toMatch(/userMode/i);
  });

  it('rejects invalid language with HTTP 400 JSON error', async () => {
    const res = await fetch(`${baseUrl}/api/coach`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        message: 'How did I do?',
        language: 'fr',
        userMode: 'single_salaried',
        summary: makeValidCoachSummary(),
      }),
    });
    expect(res.status).toBe(400);
    const body = (await res.json()) as Record<string, unknown>;
    expect(body.code).toBe('invalid_request');
    expect(String(body.error)).toMatch(/language/i);
  });

  it('rejects empty summary context with HTTP 400 JSON error', async () => {
    const res = await fetch(`${baseUrl}/api/coach`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        message: 'How did I do?',
        language: 'en',
        userMode: 'couple',
        summary: { totals: {}, reconciliation: {}, categories: [] },
      }),
    });
    expect(res.status).toBe(400);
    const body = (await res.json()) as Record<string, unknown>;
    expect(body.code).toBe('invalid_request');
  });

  it('accepts valid userMode and language payloads past input validation', async () => {
    const res = await fetch(`${baseUrl}/api/coach`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        message: 'How did I do?',
        language: 'mr',
        userMode: 'freelancer',
        summary: makeValidCoachSummary(),
      }),
    });
    // Without an API key in test config, valid payloads reach the 503 key check (not 400)
    expect(res.status).toBe(503);
    const body = (await res.json()) as Record<string, unknown>;
    expect(body.code).toBe('api_key_missing');
  });
});

describe('ErrorBoundary fallback rendering', () => {
  it('catches simulated render error state and renders localized Reload view fallback', () => {
    expect(ErrorBoundary.getDerivedStateFromError()).toEqual({ hasError: true });

    const boundary = new ErrorBoundary({
      title: 'This view ran into a problem',
      description: 'Your data stays in memory only. Reload this view to keep going.',
      retryLabel: 'Reload view',
      children: createElement('div', null, 'healthy content'),
    });

    // Healthy render passes children through
    const healthyHtml = renderToStaticMarkup(createElement(() => boundary.render()));
    expect(healthyHtml).toContain('healthy content');

    // Simulated caught error switches to fallback UI with Reload view button
    boundary.state = ErrorBoundary.getDerivedStateFromError();
    const fallbackHtml = renderToStaticMarkup(createElement(() => boundary.render()));
    expect(fallbackHtml).toContain('This view ran into a problem');
    expect(fallbackHtml).toContain('Reload view');
    expect(fallbackHtml).not.toContain('healthy content');
  });
});

describe('Upload pre-check validation', () => {
  it('rejects non-PDF files with bad magic bytes', () => {
    const fakeBytes = new TextEncoder().encode('PK\x03\x04not a pdf');
    expect(hasPdfMagicHeader(fakeBytes)).toBe(false);
    expect(validatePdfBytes('fake.pdf', 'application/pdf', fakeBytes)).toEqual({
      ok: false,
      code: 'pdf_invalid_file',
    });
  });

  it('rejects oversized PDF files (> 10 MB)', () => {
    const header = new TextEncoder().encode('%PDF-1.7\n');
    expect(
      validatePdfBytes('huge.pdf', 'application/pdf', header, MAX_UPLOAD_PDF_BYTES + 1)
    ).toEqual({
      ok: false,
      code: 'pdf_too_large',
    });
  });

  it('rejects empty files and non-.pdf extensions', () => {
    expect(validatePdfBytes('empty.pdf', 'application/pdf', new Uint8Array(0), 0)).toEqual({
      ok: false,
      code: 'pdf_empty_file',
    });
    const header = new TextEncoder().encode('%PDF-1.7\n');
    expect(validatePdfBytes('statement.xlsx', 'application/pdf', header)).toEqual({
      ok: false,
      code: 'pdf_invalid_type',
    });
  });

  it('accepts valid PDF headers under 10 MB', () => {
    const header = new TextEncoder().encode('%PDF-1.4\n%%EOF');
    expect(hasPdfMagicHeader(header)).toBe(true);
    expect(validatePdfBytes('statement.pdf', 'application/pdf', header)).toEqual({ ok: true });
  });
});

describe('Zero browser persistence check', () => {
  it('does not call localStorage or sessionStorage in App, Coach, or upload/error modules', () => {
    const rootDir = process.cwd();
    const filesToCheck = [
      'src/App.tsx',
      'src/components/CoachView.tsx',
      'src/components/UserModeSelector.tsx',
      'src/components/ErrorBoundary.tsx',
      'src/lib/upload-check.ts',
      'shared/coachModes.ts',
      'server/coachPrompt.ts',
    ];

    const storageAccessPattern = /\b(localStorage|sessionStorage)\s*(\.|\[)/;
    for (const relPath of filesToCheck) {
      const raw = fs.readFileSync(path.join(rootDir, relPath), 'utf8');
      const withoutComments = raw
        .replace(/\/\*[\s\S]*?\*\//g, '')
        .replace(/\/\/.*$/gm, '');
      expect(
        storageAccessPattern.test(withoutComments),
        `Unexpected storage call in ${relPath}`
      ).toBe(false);
    }
  });
});
