import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApiHandler } from '../server/index';
import type { RawExtractedTransaction } from '../src/types/statement';
import { mergeTransactionsIncremental } from '../src/utils/incrementalMerge';
import { SAMPLE_SMS_ALERTS, parseSmsAlertsText } from '../src/utils/smsParser';

describe('Deterministic Bank SMS & UPI Alert parser', () => {
  it('parses Indian debit/credit SMS alerts, extracts VPA/RRN/time/balance, and skips noise', () => {
    const input = `${SAMPLE_SMS_ALERTS}\nYour OTP is 448219. Do not share.`;
    const result = parseSmsAlertsText(input, { fallbackDate: '2026-12-19' });

    expect(result.parsedCount).toBe(4);
    expect(result.skippedCount).toBe(1);

    const chai = result.transactions[0]!;
    expect(chai.direction).toBe('debit');
    expect(chai.amount).toBe(45);
    expect(chai.date).toBe('2026-12-19');
    expect(chai.time).toBe('08:42');
    expect(chai.upiId).toBe('paytmqr2810@paytm');
    expect(chai.upiRrn).toBe('609812345678');
    expect(chai.runningBalance).toBe(24120.5);

    const credit = result.transactions[3]!;
    expect(credit.direction).toBe('credit');
    expect(credit.amount).toBe(2500);
    expect(credit.upiRrn).toBe('609812345681');
  });
});

describe('Incremental merge & deduplication engine', () => {
  it('preserves previous month history and skips overlapping RRN and composite duplicates', () => {
    const novTx: RawExtractedTransaction = {
      id: 'nov-1',
      date: '2026-11-28',
      rawNarration: 'UPI/DR/609800000001/SWIGGY',
      payeeName: 'Swiggy',
      upiRrn: '609800000001',
      amount: 340,
      direction: 'debit',
      sourceType: 'bank_pdf',
    };
    const decNoRrn: RawExtractedTransaction = {
      id: 'dec-1',
      date: '2026-12-19',
      rawNarration: 'Paid to Metro Auto',
      payeeName: 'Metro Auto',
      amount: 60,
      direction: 'debit',
      sourceType: 'bank_pdf',
    };

    const incoming: RawExtractedTransaction[] = [
      // Exact RRN duplicate
      {
        id: 'dup-rrn',
        date: '2026-11-28',
        time: '20:10',
        rawNarration: 'Swiggy order',
        payeeName: 'Swiggy',
        upiRrn: '609800000001',
        amount: 340,
        direction: 'debit',
        sourceType: 'upi_app_pdf',
      },
      // Exact composite duplicate without RRN
      {
        id: 'dup-comp',
        date: '2026-12-19',
        rawNarration: 'SMS: Rs 60 paid to Metro Auto',
        payeeName: 'Metro Auto',
        amount: 60,
        direction: 'debit',
        sourceType: 'upi_app_pdf',
      },
      // Brand new transaction
      {
        id: 'new-chai',
        date: '2026-12-19',
        time: '16:15',
        rawNarration: 'UPI/DR/609800000099/AMRUTULYA CHAI',
        payeeName: 'Amrutulya Chai',
        upiRrn: '609800000099',
        amount: 25,
        direction: 'debit',
        sourceType: 'upi_app_pdf',
      },
    ];

    const merged = mergeTransactionsIncremental({
      existing: [novTx, decNoRrn],
      existingFormats: ['bank_pdf'],
      incoming,
      incomingFormat: 'gpay_pdf',
    });

    expect(merged.transactions).toHaveLength(3);
    expect(merged.addedCount).toBe(1);
    expect(merged.duplicatesSkipped).toBe(2);
    expect(merged.mergedByRrn).toBe(1);
    expect(merged.mergedByComposite).toBe(1);
    expect(merged.transactions.some((t) => t.id === 'nov-1')).toBe(true);
    expect(merged.transactions.find((t) => t.upiRrn === '609800000001')?.time).toBe('20:10');
  });
});

describe('Auto-Pilot Sync Hub API routes', () => {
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

  it('parses inbound email webhook text alerts in memory and discards raw data', async () => {
    const res = await fetch(`${baseUrl}/api/sync/email-webhook`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        subject: 'HDFC Alert',
        text: SAMPLE_SMS_ALERTS,
      }),
    });
    expect(res.status).toBe(200);
    const body = (await res.json()) as Record<string, unknown>;
    expect(body.ok).toBe(true);
    expect(body.stored).toBe(false);
    expect(body.parsedCount).toBe(4);
  });

  it('parses pasted SMS alerts via POST /api/sync/sms-parse', async () => {
    const res = await fetch(`${baseUrl}/api/sync/sms-parse`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text: SAMPLE_SMS_ALERTS }),
    });
    expect(res.status).toBe(200);
    const body = (await res.json()) as Record<string, unknown>;
    expect(body.ok).toBe(true);
    expect(body.rawMasked).toBe(true);
    expect(body.parsedCount).toBe(4);
  });
});
