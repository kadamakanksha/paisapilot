import { EventEmitter } from 'node:events';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { PassThrough } from 'node:stream';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

type MockSpawnBehavior =
  | { kind: 'enoent' }
  | { kind: 'wrong_password' }
  | { kind: 'success'; output: Buffer; exitCode?: number }
  | { kind: 'hang' };

let nextMockBehavior: MockSpawnBehavior = { kind: 'enoent' };
const recordedSpawns: Array<{ cmd: string; args: string[]; shell: boolean | undefined }> = [];

vi.mock('node:child_process', async (importOriginal) => {
  const actual = await importOriginal<typeof import('node:child_process')>();
  return {
    ...actual,
    spawn: (cmd: string, args: string[], options?: { shell?: boolean }) => {
      recordedSpawns.push({ cmd, args: [...args], shell: options?.shell });
      const child = new EventEmitter() as EventEmitter & {
        stdin: PassThrough;
        stdout: PassThrough;
        stderr: PassThrough;
        kill: (sig?: string) => boolean;
      };
      child.stdin = new PassThrough();
      child.stdout = new PassThrough();
      child.stderr = new PassThrough();
      child.kill = () => {
        queueMicrotask(() => child.emit('close', null));
        return true;
      };

      const behavior = nextMockBehavior;
      if (behavior.kind === 'enoent') {
        queueMicrotask(() => {
          const err = Object.assign(new Error('spawn qpdf ENOENT'), { code: 'ENOENT' });
          child.emit('error', err);
        });
      } else if (behavior.kind === 'wrong_password') {
        queueMicrotask(() => {
          child.stderr.write('qpdf: invalid password\n');
          child.stderr.end();
          child.stdout.end();
          child.emit('close', 2);
        });
      } else if (behavior.kind === 'success') {
        queueMicrotask(() => {
          child.stdout.write(behavior.output);
          child.stdout.end();
          child.stderr.end();
          child.emit('close', behavior.exitCode ?? 0);
        });
      }
      // For 'hang', emit nothing until kill() is triggered by timeout

      return child;
    },
  };
});

import { simpleParser } from 'mailparser';
import { createApiHandler } from '../server/index';
import {
  __clearInMemoryImapPdfsForTest,
  __hasInMemoryImapPdfForTest,
  __stageInMemoryImapPdfForTest,
  bodyStructureMayContainPdf,
  decryptPdfBuffer,
  matchesBankOrStatement,
  PdfDecryptError,
} from '../server/imapSync';

const ENCRYPTED_SAMPLE = Buffer.from('%PDF-1.7\n1 0 obj << /Encrypt 2 0 R >> endobj\n%%EOF');
const DECRYPTED_SAMPLE = Buffer.from('%PDF-1.7\n1 0 obj << /Type /Catalog >> endobj\n%%EOF');
const TEST_MSG_ID = 'imap-pdf-abcdef0123456789';

describe('qpdf in-memory encrypted PDF decryption', () => {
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

  beforeEach(() => {
    recordedSpawns.length = 0;
    __clearInMemoryImapPdfsForTest();
  });

  afterEach(() => {
    __clearInMemoryImapPdfsForTest();
  });

  it('returns 422 pdf_password_required and preserves PDF in memory when password is missing', async () => {
    __stageInMemoryImapPdfForTest({
      messageId: TEST_MSG_ID,
      buffer: ENCRYPTED_SAMPLE,
      filename: 'hdfc-locked.pdf',
      encrypted: true,
    });

    const res = await fetch(`${baseUrl}/api/gmail/imap/parse`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ messageId: TEST_MSG_ID }),
    });

    expect(res.status).toBe(422);
    const body = (await res.json()) as { ok: boolean; code: string };
    expect(body.ok).toBe(false);
    expect(body.code).toBe('pdf_password_required');
    // Must stay staged for immediate retry
    expect(__hasInMemoryImapPdfForTest(TEST_MSG_ID)).toBe(true);
    expect(recordedSpawns).toHaveLength(0);
  });

  it('returns 422 pdf_wrong_password and preserves retry state on invalid password', async () => {
    nextMockBehavior = { kind: 'wrong_password' };
    __stageInMemoryImapPdfForTest({
      messageId: TEST_MSG_ID,
      buffer: ENCRYPTED_SAMPLE,
      filename: 'icici-locked.pdf',
      encrypted: true,
    });

    const maliciousPassword = 'wrong$(echo injected)';
    const res = await fetch(`${baseUrl}/api/gmail/imap/parse`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ messageId: TEST_MSG_ID, password: maliciousPassword }),
    });

    expect(res.status).toBe(422);
    const body = (await res.json()) as { ok: boolean; code: string; error: string };
    expect(body.ok).toBe(false);
    expect(body.code).toBe('pdf_wrong_password');
    expect(body.error.toLowerCase()).toContain('incorrect pdf password');
    // Never echo submitted password back to the client
    expect(body.error).not.toContain(maliciousPassword);
    // Keep encrypted buffer staged so user can re-enter password
    expect(__hasInMemoryImapPdfForTest(TEST_MSG_ID)).toBe(true);

    // Verify qpdf was invoked safely with shell: false and stdin/stdout pipes (- -)
    expect(recordedSpawns).toHaveLength(1);
    expect(recordedSpawns[0]?.cmd).toBe('qpdf');
    expect(recordedSpawns[0]?.shell).toBe(false);
    expect(recordedSpawns[0]?.args).toEqual([
      `--password=${maliciousPassword}`,
      '--decrypt',
      '-',
      '-',
    ]);
  });

  it('degrades cleanly to 422 pdf_encrypted_unsupported when qpdf binary is missing', async () => {
    nextMockBehavior = { kind: 'enoent' };
    __stageInMemoryImapPdfForTest({
      messageId: TEST_MSG_ID,
      buffer: ENCRYPTED_SAMPLE,
      filename: 'sbi-locked.pdf',
      encrypted: true,
    });

    const res = await fetch(`${baseUrl}/api/gmail/imap/parse`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ messageId: TEST_MSG_ID, password: 'secret' }),
    });

    expect(res.status).toBe(422);
    const body = (await res.json()) as { ok: boolean; code: string };
    expect(body.ok).toBe(false);
    expect(body.code).toBe('pdf_encrypted_unsupported');
    // Cleaned up from memory when decryption cannot proceed on this server
    expect(__hasInMemoryImapPdfForTest(TEST_MSG_ID)).toBe(false);
  });

  it('unlocks encrypted PDF in memory on exit code 0 or 3 and wipes staged buffer after parse attempt', async () => {
    nextMockBehavior = { kind: 'success', output: DECRYPTED_SAMPLE, exitCode: 3 };
    __stageInMemoryImapPdfForTest({
      messageId: TEST_MSG_ID,
      buffer: ENCRYPTED_SAMPLE,
      filename: 'axis-locked.pdf',
      encrypted: true,
    });

    // Without GEMINI_API_KEY, parse proceeds past decryption cleanly to 503 api_key_missing
    const res = await fetch(`${baseUrl}/api/gmail/imap/parse`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ messageId: TEST_MSG_ID, password: 'valid-password' }),
    });

    expect(res.status).toBe(503);
    const body = (await res.json()) as { code: string };
    expect(body.code).toBe('api_key_missing');
    // Staged encrypted buffer is immediately removed and wiped after unlocking
    expect(__hasInMemoryImapPdfForTest(TEST_MSG_ID)).toBe(false);
  });

  it('enforces timeout guard and rejects null-byte passwords in decryptPdfBuffer', async () => {
    await expect(decryptPdfBuffer(ENCRYPTED_SAMPLE, 'bad\0pass')).rejects.toMatchObject({
      code: 'pdf_wrong_password',
    });

    nextMockBehavior = { kind: 'hang' };
    await expect(
      decryptPdfBuffer(ENCRYPTED_SAMPLE, 'secret', { timeoutMs: 40 })
    ).rejects.toBeInstanceOf(PdfDecryptError);
    await expect(
      decryptPdfBuffer(ENCRYPTED_SAMPLE, 'secret', { timeoutMs: 40 })
    ).rejects.toMatchObject({ code: 'pdf_decrypt_timeout' });
  });

  it('matches Indian bank senders and statement/bank keywords in subject or PDF filename', () => {
    expect(matchesBankOrStatement('alerts@hdfcbank.net', 'Hello', '', 'doc.pdf')).toBe(true);
    expect(
      matchesBankOrStatement('user@gmail.com', 'Monthly docs', '', 'HDFC_Oct_2025.pdf')
    ).toBe(true);
    expect(
      matchesBankOrStatement('user@gmail.com', 'Forwarded', '', 'sbi_passbook_2025.pdf')
    ).toBe(true);
    expect(
      matchesBankOrStatement('user@gmail.com', 'Financial summary', '', 'q3_report.pdf')
    ).toBe(true);
    expect(
      matchesBankOrStatement('user@gmail.com', 'Ledger export', '', 'oct.pdf')
    ).toBe(true);
    expect(
      matchesBankOrStatement('friend@gmail.com', 'Weekend trip', 'See photos', 'itinerary.pdf')
    ).toBe(false);
  });

  it('detects PDF candidates in nested IMAP bodyStructure and extracts multiple PDFs from one email', async () => {
    expect(
      bodyStructureMayContainPdf({
        type: 'multipart/mixed',
        childNodes: [
          { type: 'text/plain' },
          {
            type: 'application/pdf',
            disposition: 'attachment',
            dispositionParameters: { filename: 'Axis_Statement_Nov.pdf' },
          },
        ],
      })
    ).toBe(true);
    expect(
      bodyStructureMayContainPdf({
        type: 'multipart/alternative',
        childNodes: [{ type: 'text/plain' }, { type: 'text/html' }],
      })
    ).toBe(false);

    const pdf1 = Buffer.from('%PDF-1.7\n% First statement\n%%EOF').toString('base64');
    const pdf2 = Buffer.from('%PDF-1.7\n% Second statement\n%%EOF').toString('base64');
    const rawMime = [
      'From: alerts@hdfcbank.net',
      'To: user@gmail.com',
      'Subject: Your HDFC Account Statements',
      'MIME-Version: 1.0',
      'Content-Type: multipart/mixed; boundary="BOUNDARY123"',
      '',
      '--BOUNDARY123',
      'Content-Type: text/plain; charset="utf-8"',
      '',
      'Attached are two monthly statements.',
      '--BOUNDARY123',
      'Content-Type: application/pdf; name="HDFC_Oct_Statement.pdf"',
      'Content-Disposition: attachment; filename="HDFC_Oct_Statement.pdf"',
      'Content-Transfer-Encoding: base64',
      '',
      pdf1,
      '--BOUNDARY123',
      'Content-Type: application/pdf; name="HDFC_Nov_Statement.pdf"',
      'Content-Disposition: attachment; filename="HDFC_Nov_Statement.pdf"',
      'Content-Transfer-Encoding: base64',
      '',
      pdf2,
      '--BOUNDARY123--',
    ].join('\r\n');

    const parsed = await simpleParser(rawMime);
    expect(parsed.attachments).toHaveLength(2);
    expect(parsed.attachments.map((a) => a.filename)).toEqual([
      'HDFC_Oct_Statement.pdf',
      'HDFC_Nov_Statement.pdf',
    ]);
  });
});
