import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApiHandler } from '../server/index';
import { extractPdfFromMultipart } from '../server/statementAnalyze';
import type { RawExtractedTransaction } from '../src/types/statement';
import {
  buildExtractedStatementFromRaw,
  detectStatementFormat,
  extractTimeHHmm,
  extractUpiRrn,
  extractUpiVpa,
  extractUserNote,
  maskStatementPii,
  mergeAndDeduplicateTransactions,
} from '../src/utils/statementParser';

describe('Dual-format Indian statement regex pre-parsing', () => {
  it('extracts 12-digit UPI RRNs from labeled and slashed bank narrations', () => {
    expect(extractUpiRrn('UPI/DR/432198765432/SWIGGY/swiggy@axl')).toBe('432198765432');
    expect(extractUpiRrn('Paid to Chai Wala UTR No.: 501234567890')).toBe('501234567890');
    expect(extractUpiRrn('UPI Ref 609812345678 sent')).toBe('609812345678');
    expect(extractUpiRrn('ATM WDL 000000000000')).toBeUndefined();
  });

  it('extracts valid UPI VPAs while ignoring bank support emails', () => {
    expect(extractUpiVpa('UPI/DR/paytmqr28100505@paytm/Chai')).toBe('paytmqr28100505@paytm');
    expect(extractUpiVpa('q829144@ybl Ganesh Snacks')).toBe('q829144@ybl');
    expect(extractUpiVpa('Paid ramesh.sharma@oksbi for auto')).toBe('ramesh.sharma@oksbi');
    expect(extractUpiVpa('Contact support@hdfcbank.com for help')).toBeUndefined();
    expect(extractUpiVpa('Help care@sbi.co.in')).toBeUndefined();
  });

  it('extracts 24-hour HH:mm timestamps and UPI remarks', () => {
    expect(extractTimeHHmm('12 Nov 2025, 08:45 AM')).toBe('08:45');
    expect(extractTimeHHmm('Paid at 7:15 PM via PhonePe')).toBe('19:15');
    expect(extractTimeHHmm('14:05:22 debit')).toBe('14:05');
    expect(extractUserNote('UPI/P2P Note: Office auto fare | UTR 432111112222')).toBe(
      'Office auto fare'
    );
  });

  it('masks PAN and 10+ digit numbers in narrations', () => {
    expect(maskStatementPii('AC 12345678901234 PAN ABCDE1234F PH 9876543210')).toBe(
      'AC XXXX PAN XXXX-PAN PH XXXX'
    );
  });
});

describe('Statement format detection', () => {
  it('detects Google Pay, PhonePe, Paytm, and Indian Bank statements', () => {
    expect(detectStatementFormat({ fileName: 'gpay_statement_nov.pdf' }).format).toBe('gpay_pdf');
    expect(detectStatementFormat({ textSample: 'PhonePe Transaction Statement UTR No. 501234567890 Debited from' }).format).toBe('phonepe_pdf');
    expect(detectStatementFormat({ institutionName: 'Paytm Payments Bank' }).format).toBe('paytm_pdf');
    expect(detectStatementFormat({ institutionName: 'HDFC Bank Ltd' }).format).toBe('bank_pdf');
    expect(detectStatementFormat({ fileName: 'SBI_Statement_Nov2025.pdf' }).format).toBe('bank_pdf');
  });
});

describe('Multi-PDF merging and RRN deduplication', () => {
  it('merges bank PDF and UPI app PDF rows by 12-digit RRN while keeping bank runningBalance', () => {
    const bankTx: RawExtractedTransaction = {
      id: 'bank-1',
      date: '2025-11-12',
      rawNarration: 'UPI/DR/432198765432/RAMESH/OKSBI',
      payeeName: 'RAMESH',
      upiRrn: '432198765432',
      amount: 60,
      direction: 'debit',
      runningBalance: 24500,
      sourceType: 'bank_pdf',
    };

    const gpayTx: RawExtractedTransaction = {
      id: 'gpay-1',
      date: '2025-11-12',
      time: '09:18',
      rawNarration: 'Paid to Ramesh Kumar · ramesh@oksbi · Note: Auto to metro',
      payeeName: 'Ramesh Kumar',
      upiId: 'ramesh@oksbi',
      upiRrn: '432198765432',
      userNote: 'Auto to metro',
      amount: 60,
      direction: 'debit',
      sourceType: 'upi_app_pdf',
    };

    // Two distinct ₹20 chai payments on the same day with different RRNs must NOT collapse
    const chai1: RawExtractedTransaction = {
      id: 'bank-chai-1',
      date: '2025-11-12',
      rawNarration: 'UPI/DR/500000000001/AMRUTULYA',
      payeeName: 'Amrutulya Chai',
      upiRrn: '500000000001',
      amount: 20,
      direction: 'debit',
      sourceType: 'bank_pdf',
    };
    const chai2: RawExtractedTransaction = {
      id: 'bank-chai-2',
      date: '2025-11-12',
      rawNarration: 'UPI/DR/500000000002/AMRUTULYA',
      payeeName: 'Amrutulya Chai',
      upiRrn: '500000000002',
      amount: 20,
      direction: 'debit',
      sourceType: 'bank_pdf',
    };

    const merged = mergeAndDeduplicateTransactions([
      { format: 'bank_pdf', transactions: [bankTx, chai1, chai2] },
      { format: 'gpay_pdf', transactions: [gpayTx] },
    ]);

    expect(merged.stats.totalInput).toBe(4);
    expect(merged.stats.uniqueCount).toBe(3);
    expect(merged.stats.duplicatesRemoved).toBe(1);
    expect(merged.stats.mergedByRrn).toBe(1);
    expect(merged.formats).toEqual(['bank_pdf', 'gpay_pdf']);

    const enriched = merged.transactions.find((t) => t.upiRrn === '432198765432');
    expect(enriched?.payeeName).toBe('Ramesh Kumar');
    expect(enriched?.time).toBe('09:18');
    expect(enriched?.upiId).toBe('ramesh@oksbi');
    expect(enriched?.userNote).toBe('Auto to metro');
    expect(enriched?.runningBalance).toBe(24500);

    const extracted = buildExtractedStatementFromRaw({
      transactions: merged.transactions,
      bankName: 'HDFC Bank + Google Pay',
      statementPeriod: 'Nov 2025',
      openingBalance: 24600,
      closingBalance: 24500,
    });
    expect(extracted.transactions).toHaveLength(3);
    expect(extracted.transactions.some((r) => r.description.includes('09:18'))).toBe(true);
  });
});

describe('In-memory multipart extraction & /api/statement/analyze validation', () => {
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

  it('extracts PDF bytes from multipart/form-data purely in memory', () => {
    const boundary = '----PaisaPilotBoundary';
    const pdfContent = '%PDF-1.4\n%%EOF';
    const payload =
      `--${boundary}\r\n` +
      `Content-Disposition: form-data; name="file"; filename="gpay_nov.pdf"\r\n` +
      `Content-Type: application/pdf\r\n\r\n` +
      `${pdfContent}\r\n` +
      `--${boundary}--\r\n`;

    const extracted = extractPdfFromMultipart(
      Buffer.from(payload, 'latin1'),
      `multipart/form-data; boundary=${boundary}`
    );
    expect(extracted?.fileName).toBe('gpay_nov.pdf');
    expect(extracted?.pdfBuffer.toString('ascii')).toBe(pdfContent);
  });

  it('rejects non-PDF content types and fake magic headers', async () => {
    const badTypeRes = await fetch(`${baseUrl}/api/statement/analyze`, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain' },
      body: 'not a pdf',
    });
    expect(badTypeRes.status).toBe(400);

    const badMagicRes = await fetch(`${baseUrl}/api/statement/analyze`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/pdf', 'X-File-Name': 'fake.pdf' },
      body: Buffer.from('not really a pdf'),
    });
    expect(badMagicRes.status).toBe(400);
    const badMagicBody = (await badMagicRes.json()) as Record<string, unknown>;
    expect(badMagicBody.code).toBe('pdf_invalid_file');
  });

  it('returns 503 api_key_missing for valid PDFs when no key is configured', async () => {
    const res = await fetch(`${baseUrl}/api/statement/analyze`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/pdf', 'X-File-Name': 'hdfc.pdf' },
      body: Buffer.from('%PDF-1.4\n%%EOF'),
    });
    expect(res.status).toBe(503);
    const body = (await res.json()) as Record<string, unknown>;
    expect(body.code).toBe('api_key_missing');
  });
});
