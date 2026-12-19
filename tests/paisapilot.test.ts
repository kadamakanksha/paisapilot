import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import {
  analyzeStatement,
  buildCoachSummary,
  calculateGoalPlan,
  maskSensitiveDigits,
} from '../shared/analyze.js';
import type { ApiErrorCode, ExtractedStatement } from '../shared/types.js';
import { FREE_TIER_FLASH_LITE_MODEL, FREE_TIER_FLASH_MODEL } from '../server/config.js';
import {
  callFreeTierWithRetry,
  extractErrorStatus,
  logSafeServerEvent,
  mapGeminiError,
  type RetryStep,
  type SafeLogMeta,
} from '../server/gemini.js';
import { createApiHandler } from '../server/index.js';
import { createDemoStatement } from '../src/lib/demo-statement.js';
import { COPY } from '../src/lib/i18n.js';
import { createSampleStatementPdfBytes } from '../src/lib/sample-pdf.js';

const SAMPLE_STATEMENT: ExtractedStatement = {
  bankName: 'HDFC Bank',
  statementPeriod: '01/11/2025 to 30/11/2025',
  openingBalance: 10000,
  closingBalance: 24542.5,
  transactions: [
    {
      date: '2025-11-01',
      description: 'NEFT CR ACME TECH SALARY AC 123456789012',
      debit: 0,
      credit: 45000,
      balance: 55000,
    },
    {
      date: '2025-11-02',
      description: 'UPI/DR/NOBROKER RENT NOV',
      debit: 15000,
      credit: 0,
      balance: 40000,
    },
    {
      date: '2025-11-05',
      description: 'NACH DB INDIAN CLEARING CORP SIP',
      debit: 6000,
      credit: 0,
      balance: 34000,
    },
    {
      date: '2025-11-06',
      description: 'UPI/DR/GROWW MUTUAL FUND SIP',
      debit: 2000,
      credit: 0,
      balance: 32000,
    },
    {
      date: '2025-11-07',
      description: 'UPI/DR/SWIGGY INSTAMART',
      debit: 850,
      credit: 0,
      balance: 31150,
    },
    {
      date: '2025-11-08',
      description: 'UPI/DR/SWIGGY ONE MEMBERSHIP',
      debit: 149,
      credit: 0,
      balance: 31001,
    },
    {
      date: '2025-11-09',
      description: 'UPI/DR/NETFLIX INDIA',
      debit: 499,
      credit: 0,
      balance: 30502,
    },
    {
      date: '2025-11-10',
      description: 'UPI/DR/SWIGGY ORDER',
      debit: 420.5,
      credit: 0,
      balance: 30081.5,
    },
    {
      date: '2025-11-12',
      description: 'UPI/DR/ZOMATO ORDER',
      debit: 539,
      credit: 0,
      balance: 29542.5,
    },
    {
      date: '2025-11-15',
      description: 'UPI/DR/ZOMATO ORDER',
      debit: 1000,
      credit: 0,
      balance: 28542.5,
    },
    {
      date: '2025-11-20',
      description: 'UPI/DR/SWIGGY ORDER',
      debit: 2000,
      credit: 0,
      balance: 26542.5,
    },
    {
      date: '2025-11-25',
      description: 'UPI/DR/DMART GROCERIES',
      debit: 2000,
      credit: 0,
      balance: 24542.5,
    },
  ],
};

describe('PaisaPilot deterministic analysis', () => {
  it('treats SIPs as savings, separates Instamart/Swiggy One, and matches closing balance exactly', () => {
    const res = analyzeStatement(SAMPLE_STATEMENT);

    expect(res.totals.totalCredits).toBe(45000);
    expect(res.totals.totalSipSavings).toBe(8000);
    expect(res.totals.totalDebits).toBe(30457.5);
    expect(res.totals.totalSpending).toBe(22457.5); // excludes ₹8,000 SIP
    expect(res.totals.netCashFlow).toBe(14542.5);
    expect(res.totals.totalSaved).toBe(22542.5); // ₹8,000 SIP + ₹14,542.50 cash left
    expect(res.totals.savingsRatePct).toBe(50.1);

    // Food delivery vs Instamart vs Swiggy One
    expect(res.leaks.foodDelivery.count).toBe(4);
    expect(res.leaks.foodDelivery.total).toBe(3959.5);
    expect(res.leaks.foodDelivery.severity).toBe('high');

    expect(res.leaks.subscriptions.count).toBe(2);
    expect(res.leaks.subscriptions.total).toBe(648);
    expect(res.leaks.subscriptions.yearlyEstimate).toBe(7776);

    const groceries = res.categories.find((c) => c.id === 'groceries');
    expect(groceries?.total).toBe(2850); // 850 Instamart + 2000 DMart

    // Exact paise reconciliation
    expect(res.reconciliation.status).toBe('matched');
    expect(res.reconciliation.expectedClosingBalance).toBe(24542.5);
    expect(res.reconciliation.difference).toBe(0);
    expect(res.reconciliation.rowMismatchCount).toBe(0);
  });

  it('reorders reverse-chronological statements and flags balance mismatches', () => {
    const reversed: ExtractedStatement = {
      ...SAMPLE_STATEMENT,
      transactions: [...SAMPLE_STATEMENT.transactions].reverse(),
    };
    const res = analyzeStatement(reversed);
    expect(res.reconciliation.status).toBe('matched');
    expect(res.transactions[0]?.date).toBe('2025-11-01');

    const mismatched: ExtractedStatement = {
      ...SAMPLE_STATEMENT,
      closingBalance: 25000,
    };
    const bad = analyzeStatement(mismatched);
    expect(bad.reconciliation.status).toBe('mismatch');
    expect(bad.reconciliation.difference).toBe(457.5);
  });

  it('marks UPI statements without printed balances as unavailable', () => {
    const upiOnly: ExtractedStatement = {
      bankName: 'PhonePe',
      statementPeriod: 'Nov 2025',
      openingBalance: null,
      closingBalance: null,
      transactions: [
        { date: '2025-11-05', description: 'Paid to Swiggy', debit: 300, credit: 0, balance: null },
        { date: '2025-11-06', description: 'Paid to Uber', debit: 180, credit: 0, balance: null },
      ],
    };
    const res = analyzeStatement(upiOnly);
    expect(res.reconciliation.status).toBe('unavailable');
    expect(res.totals.totalSpending).toBe(480);

    const planNoIncome = calculateGoalPlan(res, {
      goalName: 'Trip',
      goalAmount: 10000,
      months: 5,
      monthlyIncomeOverride: null,
    });
    expect(planNoIncome.verdict).toBe('needs_income');
    expect(planNoIncome.monthlyNeeded).toBe(2000);

    const planWithIncome = calculateGoalPlan(res, {
      goalName: 'Trip',
      goalAmount: 10000,
      months: 5,
      monthlyIncomeOverride: 30000,
    });
    expect(planWithIncome.verdict).toBe('realistic');
  });

  it('computes realistic, tight, and stretch goal verdicts', () => {
    const analysis = analyzeStatement(SAMPLE_STATEMENT);
    // Available monthly surplus is ₹14,543, potential cut is 50% of 3960 + 30% of 648 = 1980 + 194 = 2174

    const realistic = calculateGoalPlan(analysis, {
      goalName: 'Emergency',
      goalAmount: 100000,
      months: 10,
      monthlyIncomeOverride: null,
    });
    expect(realistic.monthlyNeeded).toBe(10000);
    expect(realistic.verdict).toBe('realistic');

    const tight = calculateGoalPlan(analysis, {
      goalName: 'Laptop',
      goalAmount: 75000,
      months: 5,
      monthlyIncomeOverride: null,
    });
    expect(tight.monthlyNeeded).toBe(15000);
    expect(tight.verdict).toBe('tight');

    const stretch = calculateGoalPlan(analysis, {
      goalName: 'Bike',
      goalAmount: 150000,
      months: 5,
      monthlyIncomeOverride: null,
    });
    expect(stretch.monthlyNeeded).toBe(30000);
    expect(stretch.verdict).toBe('stretch');
    expect(stretch.suggestedMonths).toBeGreaterThan(5);
  });

  it('masks sensitive account numbers and omits raw descriptions from coach summary', () => {
    expect(maskSensitiveDigits('AC 123456789012')).toContain('XXXX12');
    const analysis = analyzeStatement(SAMPLE_STATEMENT);
    const summary = buildCoachSummary(analysis);
    const serialized = JSON.stringify(summary);
    expect(serialized).not.toContain('123456789012');
    expect(serialized).not.toContain('NEFT CR ACME TECH');
  });

  it('generates a valid PDF-1.4 sample statement', () => {
    const bytes = createSampleStatementPdfBytes();
    const text = new TextDecoder('ascii').decode(bytes);
    expect(text.startsWith('%PDF-1.4\n')).toBe(true);
    expect(text.trimEnd().endsWith('%%EOF')).toBe(true);
  });

  it('builds a reconciled 84-entry demo statement (1 Sep to 30 Nov 2026, ₹8,500 opening, ₹38,000/mo salary, ₹18,286 closing)', () => {
    const demo = createDemoStatement();
    expect(demo.transactions).toHaveLength(84);
    expect(demo.openingBalance).toBe(8500);
    expect(demo.closingBalance).toBe(18286);
    expect(demo.statementPeriod).toBe('01/09/2026 to 30/11/2026');
    expect(demo.transactions[0]?.date).toBe('2026-09-01');
    expect(demo.transactions[83]?.date).toBe('2026-11-30');

    const analysis = analyzeStatement(demo);
    expect(analysis.monthsCovered).toBe(3);
    expect(analysis.transactionCount).toBe(84);
    expect(analysis.totals.totalCredits).toBe(114000);
    expect(analysis.totals.monthlyIncome).toBe(38000);
    expect(analysis.totals.totalSipSavings).toBe(15000);
    expect(analysis.reconciliation.status).toBe('matched');
    expect(analysis.reconciliation.expectedClosingBalance).toBe(18286);
    expect(analysis.reconciliation.difference).toBe(0);
    expect(analysis.reconciliation.rowMismatchCount).toBe(0);
    expect(analysis.leaks.subscriptions.recurringMerchants).toHaveLength(4);
    expect(analysis.leaks.foodDelivery.count).toBe(18);
    expect(analysis.categories.find((c) => c.id === 'cash')?.total).toBe(5000);
    expect(
      analysis.transactions
        .filter((t) => t.description.includes('INSTAMART'))
        .every((t) => t.category === 'groceries')
    ).toBe(true);

    for (const lang of ['en', 'hi', 'mr'] as const) {
      expect(COPY[lang].landing.demoMode.trim().length).toBeGreaterThan(5);
      expect(COPY[lang].workspace.demoBadge.trim().length).toBeGreaterThan(3);
    }
  });

  it('classifies ATM cash withdrawals as cash and counts only recurring autopay merchants (₹2,697/month, ₹8,091 for 3 months, 15 entries, ₹32,364/year)', () => {
    const months = [
      { ym: '2025-10', label: 'OCT' },
      { ym: '2025-11', label: 'NOV' },
      { ym: '2025-12', label: 'DEC' },
    ];
    const rawRows: ExtractedStatement['transactions'] = [];
    for (const m of months) {
      // 5 recurring monthly autopay subscriptions = ₹2,697/month (15 entries, ₹8,091 total)
      rawRows.push(
        {
          date: `${m.ym}-05`,
          description: `UPI/AUTOPAY/4280123456/NETFLIX/HDFC/netflix@icici`,
          debit: 649,
          credit: 0,
          balance: null,
        },
        {
          date: `${m.ym}-08`,
          description: `SI-901234-AMAZON PRIME ${m.label}`,
          debit: 299,
          credit: 0,
          balance: null,
        },
        {
          date: `${m.ym}-10`,
          description: `UPI/DR/4280555666/SPOTIFY INDIA/Mandate`,
          debit: 119,
          credit: 0,
          balance: null,
        },
        {
          date: `${m.ym}-14`,
          description: `UPI/AUTOPAY/4280777888/GOOGLE ONE`,
          debit: 130,
          credit: 0,
          balance: null,
        },
        {
          date: `${m.ym}-18`,
          description: `UPI/AUTOPAY/4280999000/PULSE CLOUD ${m.label}`,
          debit: 1500,
          credit: 0,
          balance: null,
        },
        // Recurring monthly ATM cash withdrawals -> must stay in cash, NEVER subscriptions
        {
          date: `${m.ym}-12`,
          description:
            m.label === 'OCT'
              ? 'ATM WDL MG ROAD BANGALORE'
              : m.label === 'NOV'
                ? 'ATW-432198XXXXXX1234-BLR'
                : 'NFS/CASH WDL/4280111222/HDFC',
          debit: 3000,
          credit: 0,
          balance: null,
        },
        // Recurring monthly P2P UPI transfer (not autopay) -> must stay in other
        {
          date: `${m.ym}-03`,
          description: 'UPI/DR/4280333444/PRIYA SHARMA/SBIN/priya@okaxis',
          debit: 5000,
          credit: 0,
          balance: null,
        },
        // Recurring monthly SIP -> must stay in savings_sip
        {
          date: `${m.ym}-06`,
          description: 'NACH DB INDIAN CLEARING CORP SIP',
          debit: 5000,
          credit: 0,
          balance: null,
        },
        // Recurring monthly loan EMI autopay -> must stay in bills
        {
          date: `${m.ym}-20`,
          description: 'NACH DB BAJAJ FINSERV EMI',
          debit: 4000,
          credit: 0,
          balance: null,
        },
        // Recurring monthly rent -> must stay in housing
        {
          date: `${m.ym}-28`,
          description: `UPI/DR/4280444555/NOBROKER RENT ${m.label}`,
          debit: 14000,
          credit: 0,
          balance: null,
        }
      );
    }

    // One-off charge from a subscription-like merchant on a 3-month statement -> must NOT be counted
    rawRows.push({
      date: '2025-10-22',
      description: 'UPI/DR/4280666777/APPLE.COM/BILL',
      debit: 790,
      credit: 0,
      balance: null,
    });

    const threeMonthStatement: ExtractedStatement = {
      bankName: 'HDFC Bank',
      statementPeriod: '01/10/2025 to 31/12/2025',
      openingBalance: null,
      closingBalance: null,
      transactions: rawRows,
    };

    const res = analyzeStatement(threeMonthStatement);

    expect(res.monthsCovered).toBe(3);
    expect(res.leaks.subscriptions.count).toBe(15);
    expect(res.leaks.subscriptions.monthlyAvg).toBe(2697);
    expect(res.leaks.subscriptions.total).toBe(8091);
    expect(res.leaks.subscriptions.yearlyEstimate).toBe(32364);
    expect(res.leaks.subscriptions.recurringMerchants).toHaveLength(5);

    const atmTxns = res.transactions.filter(
      (t) =>
        t.description.includes('ATM WDL') ||
        t.description.includes('ATW-') ||
        t.description.includes('NFS/CASH WDL')
    );
    expect(atmTxns).toHaveLength(3);
    for (const tx of atmTxns) {
      expect(tx.category).toBe('cash');
      expect(tx.isSubscription).toBe(false);
    }
    expect(res.categories.find((c) => c.id === 'cash')?.total).toBe(9000);

    const p2pTxns = res.transactions.filter((t) => t.description.includes('PRIYA SHARMA'));
    expect(p2pTxns.every((t) => t.category === 'other' && !t.isSubscription)).toBe(true);

    const oneOffApple = res.transactions.find((t) => t.description.includes('APPLE.COM/BILL'));
    expect(oneOffApple?.category).toBe('other');
    expect(oneOffApple?.isSubscription).toBe(false);

    const sips = res.transactions.filter((t) => t.description.includes('INDIAN CLEARING CORP'));
    expect(sips.every((t) => t.category === 'savings_sip')).toBe(true);

    // Sparse transaction dates without a statementPeriod header still round to 3 whole months
    const noHeader = analyzeStatement({ ...threeMonthStatement, statementPeriod: '' });
    expect(noHeader.monthsCovered).toBe(3);
    expect(noHeader.leaks.subscriptions.monthlyAvg).toBe(2697);
    expect(noHeader.leaks.subscriptions.yearlyEstimate).toBe(32364);
  });
});

describe('PaisaPilot server API', () => {
  let server: http.Server;
  let baseUrl: string;

  beforeAll(async () => {
    const handler = createApiHandler({
      config: {
        port: 0,
        host: '127.0.0.1',
        modelName: FREE_TIER_FLASH_LITE_MODEL,
        apiKey: null,
        hasApiKey: false,
      },
    });
    server = http.createServer(async (req, res) => {
      const handled = await handler(req, res);
      if (!handled) {
        res.writeHead(404);
        res.end();
      }
    });
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    const addr = server.address() as AddressInfo;
    baseUrl = `http://127.0.0.1:${addr.port}`;
  });

  afterAll(async () => {
    await new Promise<void>((resolve, reject) =>
      server.close((err) => (err ? reject(err) : resolve()))
    );
  });

  it('uses free-tier gemini-3.5-flash-lite and hides API keys on /api/health', async () => {
    const res = await fetch(`${baseUrl}/api/health`);
    expect(res.status).toBe(200);
    const body = (await res.json()) as Record<string, unknown>;
    expect(body.model).toBe('gemini-3.5-flash-lite');
    expect(body.apiKey).toBeUndefined();
  });

  it('removes Google Drive and Deep Agent Audit routes', async () => {
    const driveRes = await fetch(`${baseUrl}/api/drive/folder?url=https://drive.google.com/drive/folders/abc`);
    expect(driveRes.status).toBe(404);

    const agentRes = await fetch(`${baseUrl}/api/agent/analyze`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({}),
    });
    expect(agentRes.status).toBe(404);
  });

  it('enforces PDF-only uploads with magic-byte validation on /api/extract', async () => {
    const csvRes = await fetch(`${baseUrl}/api/extract`, {
      method: 'POST',
      headers: { 'Content-Type': 'text/csv', 'X-File-Name': 'bank.csv' },
      body: 'date,amount\n2025-11-01,100',
    });
    expect(csvRes.status).toBe(400);
    const csvBody = (await csvRes.json()) as Record<string, unknown>;
    expect(csvBody.code).toBe('pdf_invalid_type');

    const fakePdfRes = await fetch(`${baseUrl}/api/extract`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/pdf', 'X-File-Name': 'fake.pdf' },
      body: Buffer.from('not a real pdf file'),
    });
    expect(fakePdfRes.status).toBe(400);

    const wrongExtRes = await fetch(`${baseUrl}/api/extract`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/pdf', 'X-File-Name': 'sheet.xlsx' },
      body: Buffer.from('%PDF-1.4\n%%EOF'),
    });
    expect(wrongExtRes.status).toBe(400);

    // Valid PDF without API key returns 503 with api_key_missing (never simulates model output)
    const noKeyRes = await fetch(`${baseUrl}/api/extract`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/pdf', 'X-File-Name': 'statement.pdf' },
      body: Buffer.from(createSampleStatementPdfBytes()),
    });
    expect(noKeyRes.status).toBe(503);
    const noKeyBody = (await noKeyRes.json()) as Record<string, unknown>;
    expect(noKeyBody.code).toBe('api_key_missing');
  });

  it('validates /api/coach request body', async () => {
    const res = await fetch(`${baseUrl}/api/coach`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ message: '' }),
    });
    expect(res.status).toBe(400);
  });
});

describe('Gemini retry backoff, error mapping, and privacy-safe logging', () => {
  const plan: readonly RetryStep[] = [
    { model: FREE_TIER_FLASH_MODEL, timeoutMs: 200 },
    { model: FREE_TIER_FLASH_LITE_MODEL, timeoutMs: 200 },
    { model: FREE_TIER_FLASH_LITE_MODEL, timeoutMs: 200 },
    { model: FREE_TIER_FLASH_MODEL, timeoutMs: 200 },
  ];

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('retries 429, nested 503, and timeout with exponential backoff until succeeding', async () => {
    const delays: number[] = [];
    const seenModels: string[] = [];
    let attempt = 0;

    const outcome = await callFreeTierWithRetry(
      plan,
      async (model) => {
        seenModels.push(model);
        attempt += 1;
        if (attempt === 1) {
          throw { status: 429, message: 'RESOURCE_EXHAUSTED: quota exceeded' };
        }
        if (attempt === 2) {
          throw {
            name: 'InternalServerError',
            status: 503,
            error: {
              error: {
                code: 'service_unavailable',
                message: '503 gemini-3.5-flash-lite is currently experiencing high demand',
              },
            },
          };
        }
        if (attempt === 3) {
          throw new Error('Request timed out (504)');
        }
        return 'ok';
      },
      {
        route: '/api/extract',
        baseBackoffMs: 1000,
        maxBackoffMs: 10000,
        jitterFn: () => 0,
        sleepFn: async (ms) => {
          delays.push(ms);
        },
        log: false,
      }
    );

    expect(outcome.result).toBe('ok');
    expect(outcome.attempts).toBe(4);
    expect(seenModels).toEqual([
      FREE_TIER_FLASH_MODEL,
      FREE_TIER_FLASH_LITE_MODEL,
      FREE_TIER_FLASH_LITE_MODEL,
      FREE_TIER_FLASH_MODEL,
    ]);
    expect(delays).toEqual([1000, 2000, 4000]);
  });

  it('does not retry non-transient 400, 401 API_KEY_INVALID, or 403 errors', async () => {
    const nonTransient = [
      { status: 400, message: 'INVALID_ARGUMENT: bad PDF' },
      { status: 403, message: 'PERMISSION_DENIED' },
      { status: 400, message: 'API_KEY_INVALID: API key not valid' },
    ];

    for (const err of nonTransient) {
      let calls = 0;
      await expect(
        callFreeTierWithRetry(
          plan,
          async () => {
            calls += 1;
            throw err;
          },
          {
            route: '/api/extract',
            sleepFn: async () => {},
            jitterFn: () => 0,
            log: false,
          }
        )
      ).rejects.toBe(err);
      expect(calls).toBe(1);
    }

    expect(extractErrorStatus({ status: 400, message: 'API_KEY_INVALID' })).toBe(401);
    expect(mapGeminiError({ status: 400, message: 'API_KEY_INVALID' }, 'extract').code).toBe(
      'api_key_invalid'
    );
  });

  it('honors Retry-After header and caps it at maxBackoffMs', async () => {
    const delays: number[] = [];
    let attempt = 0;
    await callFreeTierWithRetry(
      plan,
      async () => {
        attempt += 1;
        if (attempt === 1) {
          throw { status: 429, headers: new Headers({ 'Retry-After': '3' }) };
        }
        if (attempt === 2) {
          throw { status: 429, headers: { 'retry-after': '99' } };
        }
        return 'done';
      },
      {
        route: '/api/extract',
        baseBackoffMs: 1000,
        maxBackoffMs: 5000,
        jitterFn: () => 0,
        sleepFn: async (ms) => {
          delays.push(ms);
        },
        log: false,
      }
    );
    expect(delays).toEqual([3000, 5000]);
  });

  it('fails over immediately to another model on 503 with perModelRetryAfter and propagates retryAfterSeconds', async () => {
    const delays: number[] = [];
    let clock = 1000;
    let attempt = 0;
    const altPlan: readonly RetryStep[] = [
      { model: FREE_TIER_FLASH_LITE_MODEL, timeoutMs: 200 },
      { model: FREE_TIER_FLASH_MODEL, timeoutMs: 200 },
      { model: FREE_TIER_FLASH_LITE_MODEL, timeoutMs: 200 },
      { model: FREE_TIER_FLASH_LITE_MODEL, timeoutMs: 200 },
    ];

    const outcome = await callFreeTierWithRetry(
      altPlan,
      async () => {
        attempt += 1;
        clock += 500;
        if (attempt === 1) {
          throw { status: 503, headers: new Headers({ 'Retry-After': '30' }) };
        }
        if (attempt === 2) {
          throw { status: 503, headers: new Headers({ 'Retry-After': '30' }) };
        }
        if (attempt === 3) {
          throw { status: 429, headers: new Headers({ 'Retry-After': '4' }) };
        }
        return 'ok';
      },
      {
        route: '/api/extract',
        baseBackoffMs: 1000,
        maxBackoffMs: 8000,
        perModelRetryAfter: true,
        switchDelayMs: 250,
        jitterFn: () => 0,
        nowFn: () => clock,
        sleepFn: async (ms) => {
          delays.push(ms);
          clock += ms;
        },
        log: false,
      }
    );

    expect(outcome.result).toBe('ok');
    expect(outcome.attempts).toBe(4);
    // 1->2 switches lite->hydrogen immediately (250ms); 2->3 returns to lite after 8000 - (250 + 500) = 7250ms; 3->4 is 429 (max(4000, 4000)=4000ms).
    expect(delays).toEqual([250, 7250, 4000]);

    const mapped503 = mapGeminiError(
      { status: 503, headers: new Headers({ 'Retry-After': '30' }) },
      'extract'
    );
    expect(mapped503.code).toBe('service_unavailable');
    expect(mapped503.retryAfterSeconds).toBe(30);

    const mappedClamped = mapGeminiError(
      { status: 429, headers: new Headers({ 'Retry-After': '180' }) },
      'coach'
    );
    expect(mappedClamped.code).toBe('quota_exceeded');
    expect(mappedClamped.retryAfterSeconds).toBe(60);
  });

  it('surfaces the most informative error when retries are exhausted', async () => {
    const shortPlan = plan.slice(0, 3);
    const runExhausted = async (errors: unknown[]) => {
      let i = 0;
      try {
        await callFreeTierWithRetry(
          shortPlan,
          async () => {
            throw errors[i++];
          },
          {
            route: '/api/extract',
            sleepFn: async () => {},
            jitterFn: () => 0,
            log: false,
          }
        );
        throw new Error('Expected failure');
      } catch (err) {
        return mapGeminiError(err, 'extract');
      }
    };

    const quotaOverTimeout = await runExhausted([
      new Error('UPSTREAM_TIMEOUT'),
      { status: 429, message: 'quota exceeded' },
      new Error('UPSTREAM_TIMEOUT'),
    ]);
    expect(quotaOverTimeout.statusCode).toBe(429);
    expect(quotaOverTimeout.code).toBe('quota_exceeded');

    const busyOverTimeout = await runExhausted([
      new Error('UPSTREAM_TIMEOUT'),
      { status: 503, error: { error: { code: 'service_unavailable' } } },
      new Error('UPSTREAM_TIMEOUT'),
    ]);
    expect(busyOverTimeout.statusCode).toBe(503);
    expect(busyOverTimeout.code).toBe('service_unavailable');

    const allTimeout = await runExhausted([
      new Error('UPSTREAM_TIMEOUT'),
      new Error('DEADLINE_EXCEEDED'),
      new Error('ETIMEDOUT'),
    ]);
    expect(allTimeout.statusCode).toBe(504);
    expect(allTimeout.code).toBe('timeout');

    const connErr = mapGeminiError(
      { name: 'APIConnectionError', message: 'Unable to make request: TypeError: fetch failed' },
      'extract'
    );
    expect(connErr.statusCode).toBe(502);
    expect(connErr.code).toBe('upstream_error');
  });

  it('logs only allowlisted metadata and never leaks raw statement text or error messages', async () => {
    const infoSpy = vi.spyOn(console, 'info').mockImplementation(() => {});
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const errSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const secret = 'AC 999888777666 SECRET SALARY';

    logSafeServerEvent('warn', 'test_event', {
      requestId: 'req12345',
      route: '/api/extract',
      status: 503,
      filename: 'hdfc_secret.pdf',
      rawMessage: secret,
    } as unknown as SafeLogMeta);

    // A transient 503 that recovers on retry logs a clean success entry with zero error tokens.
    let recoveryAttempt = 0;
    const recovered = await callFreeTierWithRetry(
      plan.slice(0, 2),
      async () => {
        recoveryAttempt += 1;
        if (recoveryAttempt === 1) {
          throw { status: 503, name: 'InternalServerError', message: `Busy near ${secret}` };
        }
        return 'ok';
      },
      {
        route: '/api/coach',
        requestId: 'reqrec01',
        sleepFn: async () => {},
        jitterFn: () => 0,
        log: true,
      }
    );
    expect(recovered.result).toBe('ok');

    const recoveryInfoLogs = infoSpy.mock.calls.flat().join('\n');
    expect(recoveryInfoLogs).toContain('gemini_retry_succeeded');
    expect(recoveryInfoLogs).toContain('requestId=reqrec01');
    expect(recoveryInfoLogs).not.toContain('InternalServerError');
    expect(recoveryInfoLogs).not.toContain('SERVICE_UNAVAILABLE');
    expect(recoveryInfoLogs).not.toContain('status=503');
    expect(errSpy).not.toHaveBeenCalled();

    // Exhausted retries skip intermediate chatter and still log the terminal failure.
    await expect(
      callFreeTierWithRetry(
        plan.slice(0, 2),
        async () => {
          throw { status: 503, name: 'InternalServerError', message: `Failed near ${secret}` };
        },
        {
          route: '/api/extract',
          requestId: 'req12345',
          sleepFn: async () => {},
          jitterFn: () => 0,
          log: true,
        }
      )
    ).rejects.toBeDefined();

    const infoLogs = infoSpy.mock.calls.flat().join('\n');
    const errLogs = errSpy.mock.calls.flat().join('\n');
    const allLogs = [infoLogs, ...warnSpy.mock.calls.flat(), errLogs].join('\n');
    expect(infoLogs).not.toContain('gemini_attempt_retrying');
    expect(infoLogs).not.toContain('req12345');
    expect(warnSpy).toHaveBeenCalledTimes(1); // only the explicit test_event warn above
    expect(errSpy).toHaveBeenCalledTimes(1);
    expect(errLogs).toContain('gemini_attempt_failed');
    expect(errLogs).toContain('willRetry=false');
    expect(allLogs).toContain('requestId=req12345');
    expect(allLogs).toContain('sdkReason=SERVICE_UNAVAILABLE');
    expect(allLogs).not.toContain('999888777666');
    expect(allLogs).not.toContain('SECRET SALARY');
    expect(allLogs).not.toContain('hdfc_secret.pdf');
  });

  it('provides distinct, non-empty localized error copy across en, hi, and mr', () => {
    const requiredCodes: ApiErrorCode[] = [
      'quota_exceeded',
      'service_unavailable',
      'timeout',
      'upstream_error',
      'pdf_unreadable',
      'api_key_missing',
      'api_key_invalid',
      'network_error',
    ];
    for (const code of requiredCodes) {
      const en = COPY.en.errors[code];
      const hi = COPY.hi.errors[code];
      const mr = COPY.mr.errors[code];
      expect(en.trim().length).toBeGreaterThan(10);
      expect(hi.trim().length).toBeGreaterThan(10);
      expect(mr.trim().length).toBeGreaterThan(10);
      expect(hi).not.toBe(en);
      expect(mr).not.toBe(en);
      expect(mr).not.toBe(hi);
    }
  });
});
