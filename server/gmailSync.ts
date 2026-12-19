import type { RawExtractedTransaction } from '../src/types/statement.js';
import { parseSmsAlertsText } from '../src/utils/smsParser.js';
import {
  extractTimeHHmm,
  extractUpiRrn,
  extractUpiVpa,
  maskStatementPii,
  sniffPdfFormatHints,
} from '../src/utils/statementParser.js';
import { MAX_PDF_BYTES } from './config.js';
import { analyzeDualFormatStatementPdf } from './statementAnalyze.js';

/**
 * Strictly allowlisted Indian bank & UPI alert sender domains.
 * The Gmail API query is always constructed server-side from this list so
 * personal emails outside bank/UPI statements and alerts are never queried or read.
 */
export const ALLOWED_BANK_GMAIL_DOMAINS = [
  'hdfcbank.net',
  'icicibank.com',
  'sbi.co.in',
  'axisbank.com',
  'kotak.com',
  'yesbank.in',
  'paytm.com',
] as const;

export const GMAIL_BANK_ALERT_QUERY = `from:(${ALLOWED_BANK_GMAIL_DOMAINS.join(' OR ')}) newer_than:60d`;

const GMAIL_API_BASE = 'https://gmail.googleapis.com/gmail/v1/users/me';
const MAX_GMAIL_MESSAGES = 30;
const MAX_PDF_ATTACHMENTS_PER_SYNC = 3;
const GMAIL_FETCH_TIMEOUT_MS = 12000;
const PDF_SIGNATURE = Buffer.from('%PDF-', 'ascii');

interface GmailListResponse {
  messages?: Array<{ id?: string; threadId?: string }>;
}

interface GmailMessagePart {
  filename?: string;
  mimeType?: string;
  body?: { data?: string; attachmentId?: string; size?: number };
  parts?: GmailMessagePart[];
}

interface GmailMessageResponse {
  id?: string;
  internalDate?: string;
  snippet?: string;
  payload?: {
    headers?: Array<{ name?: string; value?: string }>;
    filename?: string;
    mimeType?: string;
    body?: { data?: string; attachmentId?: string; size?: number };
    parts?: GmailMessagePart[];
  };
}

interface GmailAttachmentResponse {
  data?: string;
  size?: number;
}

interface PdfAttachmentRef {
  attachmentId: string;
  fileName: string;
  size?: number;
}

function decodeBase64Url(input: string): string {
  try {
    const normalized = input.replace(/-/g, '+').replace(/_/g, '/');
    return Buffer.from(normalized, 'base64').toString('utf8');
  } catch {
    return '';
  }
}

function decodeBase64UrlBuffer(input: string): Buffer {
  const normalized = input.replace(/-/g, '+').replace(/_/g, '/');
  return Buffer.from(normalized, 'base64');
}

function hasPdfMagicBytes(buf: Buffer): boolean {
  if (buf.length < 5) return false;
  return buf.subarray(0, Math.min(buf.length, 1024)).indexOf(PDF_SIGNATURE) !== -1;
}

function stripHtmlTags(html: string): string {
  return html
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(?:p|div|tr|li|h[1-6])>/gi, '\n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&#8377;|&#x20b9;/gi, '₹')
    .replace(/\r?\n[ \t]+/g, '\n')
    .replace(/[ \t]{2,}/g, ' ')
    .trim();
}

function extractBodyTextFromPart(part?: GmailMessagePart): string {
  if (!part) return '';
  if (part.mimeType === 'text/plain' && part.body?.data) {
    return decodeBase64Url(part.body.data);
  }
  if (part.parts && part.parts.length > 0) {
    const plain = part.parts
      .filter((p) => p.mimeType === 'text/plain')
      .map((p) => extractBodyTextFromPart(p))
      .join('\n')
      .trim();
    if (plain) return plain;

    const nested = part.parts.map((p) => extractBodyTextFromPart(p)).join('\n').trim();
    if (nested) return nested;
  }
  if (part.mimeType === 'text/html' && part.body?.data) {
    return stripHtmlTags(decodeBase64Url(part.body.data));
  }
  return '';
}

function collectPdfAttachments(part?: GmailMessagePart, out: PdfAttachmentRef[] = []): PdfAttachmentRef[] {
  if (!part) return out;
  const fileName = (part.filename ?? '').trim();
  const isPdfMime = (part.mimeType ?? '').toLowerCase() === 'application/pdf';
  const isPdfName = fileName.toLowerCase().endsWith('.pdf');
  const attachmentId = part.body?.attachmentId;

  if ((isPdfMime || isPdfName) && attachmentId && /^[A-Za-z0-9_-]{4,512}$/.test(attachmentId)) {
    out.push({
      attachmentId,
      fileName: fileName || 'bank-statement.pdf',
      size: part.body?.size,
    });
  }

  if (part.parts && part.parts.length > 0) {
    for (const child of part.parts) {
      collectPdfAttachments(child, out);
    }
  }
  return out;
}

function senderMatchesAllowlist(fromHeader: string): boolean {
  const lower = fromHeader.toLowerCase();
  return ALLOWED_BANK_GMAIL_DOMAINS.some((domain) => lower.includes(domain));
}

function formatDateTimeFromInternalDate(internalDateMs: string | undefined): {
  isoDate: string;
  timeHHmm?: string;
} {
  const ms = internalDateMs ? Number(internalDateMs) : NaN;
  if (!Number.isFinite(ms) || ms <= 0) {
    return { isoDate: new Date().toISOString().slice(0, 10) };
  }
  // Convert to IST (UTC+5:30) so morning breakfast / evening auto timestamps match Indian banking alerts.
  const istDate = new Date(ms + 5.5 * 3600 * 1000);
  const isoDate = istDate.toISOString().slice(0, 10);
  const hours = String(istDate.getUTCHours()).padStart(2, '0');
  const minutes = String(istDate.getUTCMinutes()).padStart(2, '0');
  return { isoDate, timeHHmm: `${hours}:${minutes}` };
}

function isoDateDaysAgo(daysAgo: number): string {
  const dt = new Date(Date.now() - daysAgo * 86400 * 1000);
  return dt.toISOString().slice(0, 10);
}

/**
 * Generates realistic Indian bank & UPI Gmail alert transactions for sandbox preview
 * when GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET are not yet configured.
 */
export function buildSandboxGmailAlertTransactions(): {
  transactions: RawExtractedTransaction[];
  emailsScanned: number;
  alertsMatched: number;
  pdfsParsed: number;
  openingBalance: number;
  closingBalance: number;
  statementPeriod: string;
  bankName: string;
} {
  const openingBalance = 52400;
  const rawEvents: Array<Omit<RawExtractedTransaction, 'runningBalance'>> = [
    {
      id: 'gmail-demo-salary',
      date: isoDateDaysAgo(27),
      time: '09:05',
      rawNarration: 'HDFC Bank Alert: INR 68,000.00 credited via NEFT BRIGHTWAVE TECH SALARY',
      payeeName: 'BrightWave Tech Salary',
      amount: 68000,
      direction: 'credit',
      sourceType: 'bank_pdf',
    },
    {
      id: 'gmail-demo-rent',
      date: isoDateDaysAgo(25),
      time: '10:12',
      rawNarration: 'HDFC Bank InstaAlert: Rs.16,500.00 debited to landlord@okhdfcbank Ref 609800001001',
      payeeName: 'House Rent',
      upiId: 'landlord@okhdfcbank',
      upiRrn: '609800001001',
      userNote: 'Monthly rent',
      amount: 16500,
      direction: 'debit',
      sourceType: 'bank_pdf',
    },
    {
      id: 'gmail-demo-sip',
      date: isoDateDaysAgo(23),
      time: '08:00',
      rawNarration: 'ICICI Bank Alert: Rs.8,000.00 debited for NACH Mutual Fund SIP',
      payeeName: 'Mutual Fund SIP',
      amount: 8000,
      direction: 'debit',
      sourceType: 'bank_pdf',
    },
    {
      id: 'gmail-demo-electricity',
      date: isoDateDaysAgo(21),
      time: '11:24',
      rawNarration: 'Axis Bank Alert: Rs.1,240.00 debited for BESCOM Electricity Bill Ref 609800001002',
      payeeName: 'BESCOM Electricity',
      upiRrn: '609800001002',
      amount: 1240,
      direction: 'debit',
      sourceType: 'bank_pdf',
    },
    {
      id: 'gmail-demo-wifi',
      date: isoDateDaysAgo(20),
      time: '12:15',
      rawNarration: 'HDFC Bank Alert: Rs.943.00 debited to Airtel Broadband Ref 609800001015',
      payeeName: 'Airtel Broadband',
      upiRrn: '609800001015',
      amount: 943,
      direction: 'debit',
      sourceType: 'bank_pdf',
    },
    {
      id: 'gmail-alert-chai-overlap',
      date: isoDateDaysAgo(16),
      time: '08:40',
      rawNarration:
        'HDFC Bank InstaAlert: Rs.35.00 debited to VPA paytmqr2810@paytm (Amrutulya Chai) via UPI Ref 609800001003',
      payeeName: 'Amrutulya Chai',
      upiId: 'paytmqr2810@paytm',
      upiRrn: '609800001003',
      userNote: 'Morning chai',
      amount: 35,
      direction: 'debit',
      sourceType: 'upi_app_pdf',
    },
    {
      id: 'gmail-alert-auto-overlap',
      date: isoDateDaysAgo(15),
      time: '09:12',
      rawNarration:
        'HDFC Bank Alert: INR 65.00 paid to ramesh.auto@oksbi via UPI Ref 609800001004',
      payeeName: 'Ramesh Auto',
      upiId: 'ramesh.auto@oksbi',
      upiRrn: '609800001004',
      userNote: 'Office auto',
      amount: 65,
      direction: 'debit',
      sourceType: 'upi_app_pdf',
    },
    {
      id: 'gmail-demo-swiggy-1',
      date: isoDateDaysAgo(14),
      time: '20:18',
      rawNarration: 'ICICI Bank Alert: Rs.460.00 paid to swiggy@axl (Swiggy Order) Ref 609800001005',
      payeeName: 'Swiggy',
      upiId: 'swiggy@axl',
      upiRrn: '609800001005',
      amount: 460,
      direction: 'debit',
      sourceType: 'upi_app_pdf',
    },
    {
      id: 'gmail-demo-netflix',
      date: isoDateDaysAgo(13),
      time: '07:10',
      rawNarration: 'HDFC Bank Alert: Rs.499.00 auto-debited for Netflix Subscription Ref 609800001007',
      payeeName: 'Netflix',
      upiRrn: '609800001007',
      amount: 499,
      direction: 'debit',
      sourceType: 'bank_pdf',
    },
    {
      id: 'gmail-demo-spotify',
      date: isoDateDaysAgo(12),
      time: '07:15',
      rawNarration: 'Kotak Bank Alert: Rs.119.00 auto-debited for Spotify Premium Ref 609800001016',
      payeeName: 'Spotify',
      upiRrn: '609800001016',
      amount: 119,
      direction: 'debit',
      sourceType: 'bank_pdf',
    },
    {
      id: 'gmail-demo-zepto',
      date: isoDateDaysAgo(10),
      time: '18:30',
      rawNarration: 'YES Bank Alert: Rs.920.00 paid to zepto@ybl (Zepto Groceries) Ref 609800001006',
      payeeName: 'Zepto Groceries',
      upiId: 'zepto@ybl',
      upiRrn: '609800001006',
      amount: 920,
      direction: 'debit',
      sourceType: 'upi_app_pdf',
    },
    {
      id: 'gmail-demo-auto-mid',
      date: isoDateDaysAgo(9),
      time: '18:50',
      rawNarration: 'SBI Alert: Rs.120.00 paid to suresh.auto@ybl (Auto Ride) Ref 609800001017',
      payeeName: 'Suresh Auto',
      upiId: 'suresh.auto@ybl',
      upiRrn: '609800001017',
      userNote: 'Station auto',
      amount: 120,
      direction: 'debit',
      sourceType: 'upi_app_pdf',
    },
    {
      id: 'gmail-demo-zomato-1',
      date: isoDateDaysAgo(7),
      time: '21:04',
      rawNarration: 'HDFC Bank Alert: Rs.540.00 paid to zomato@icici (Zomato Order) Ref 609800001009',
      payeeName: 'Zomato',
      upiId: 'zomato@icici',
      upiRrn: '609800001009',
      amount: 540,
      direction: 'debit',
      sourceType: 'upi_app_pdf',
    },
    {
      id: 'gmail-demo-chai-mid',
      date: isoDateDaysAgo(6),
      time: '08:35',
      rawNarration: 'Paytm UPI Alert: Rs.45.00 paid to paytmqr2810@paytm (Amrutulya Chai) Ref 609800001008',
      payeeName: 'Amrutulya Chai',
      upiId: 'paytmqr2810@paytm',
      upiRrn: '609800001008',
      userNote: 'Tea & bun maska',
      amount: 45,
      direction: 'debit',
      sourceType: 'upi_app_pdf',
    },
    {
      id: 'gmail-demo-auto-rain',
      date: isoDateDaysAgo(5),
      time: '09:20',
      rawNarration: 'ICICI Bank Alert: Rs.145.00 paid to vijay.auto@oksbi (Auto Fare) Ref 609800001018',
      payeeName: 'Vijay Auto',
      upiId: 'vijay.auto@oksbi',
      upiRrn: '609800001018',
      userNote: 'Morning auto',
      amount: 145,
      direction: 'debit',
      sourceType: 'upi_app_pdf',
    },
    {
      id: 'gmail-demo-blinkit',
      date: isoDateDaysAgo(4),
      time: '19:08',
      rawNarration: 'Axis Bank Alert: Rs.780.00 paid to blinkit@ybl (Blinkit Groceries) Ref 609800001019',
      payeeName: 'Blinkit',
      upiId: 'blinkit@ybl',
      upiRrn: '609800001019',
      amount: 780,
      direction: 'debit',
      sourceType: 'upi_app_pdf',
    },
    {
      id: 'gmail-alert-breakfast-1',
      date: isoDateDaysAgo(3),
      time: '08:40',
      rawNarration:
        'Paytm UPI Alert: Rs.55.00 paid to q8291456@ybl (Balaji Nashta Centre) Ref 609800002101',
      payeeName: 'Balaji Nashta Centre',
      upiId: 'q8291456@ybl',
      upiRrn: '609800002101',
      userNote: 'Breakfast poha',
      amount: 55,
      direction: 'debit',
      sourceType: 'upi_app_pdf',
    },
    {
      id: 'gmail-alert-auto-evening-1',
      date: isoDateDaysAgo(3),
      time: '18:45',
      rawNarration:
        'HDFC Bank InstaAlert: Rs.80.00 debited to mahesh.auto@oksbi (Auto Ride) Ref 609800002102',
      payeeName: 'Mahesh Auto',
      upiId: 'mahesh.auto@oksbi',
      upiRrn: '609800002102',
      userNote: 'Metro to home auto',
      amount: 80,
      direction: 'debit',
      sourceType: 'upi_app_pdf',
    },
    {
      id: 'gmail-demo-swiggy-2',
      date: isoDateDaysAgo(2),
      time: '20:42',
      rawNarration: 'Kotak Bank Alert: Rs.415.00 paid to swiggy@axl (Swiggy Order) Ref 609800002110',
      payeeName: 'Swiggy',
      upiId: 'swiggy@axl',
      upiRrn: '609800002110',
      amount: 415,
      direction: 'debit',
      sourceType: 'upi_app_pdf',
    },
    {
      id: 'gmail-alert-tea-2',
      date: isoDateDaysAgo(1),
      time: '08:46',
      rawNarration:
        'ICICI Bank Alert: Rs.40.00 paid to paytmqr2810@paytm (Amrutulya Chai) Ref 609800002103',
      payeeName: 'Amrutulya Chai',
      upiId: 'paytmqr2810@paytm',
      upiRrn: '609800002103',
      amount: 40,
      direction: 'debit',
      sourceType: 'upi_app_pdf',
    },
    {
      id: 'gmail-alert-auto-evening-2',
      date: isoDateDaysAgo(1),
      time: '18:52',
      rawNarration:
        'SBI Alert: Rs.75.00 debited to ganesh.auto@ybl (Auto Fare) Ref 609800002104',
      payeeName: 'Ganesh Auto',
      upiId: 'ganesh.auto@ybl',
      upiRrn: '609800002104',
      userNote: 'Evening auto ride',
      amount: 75,
      direction: 'debit',
      sourceType: 'upi_app_pdf',
    },
    {
      id: 'gmail-alert-breakfast-2',
      date: isoDateDaysAgo(0),
      time: '08:38',
      rawNarration:
        'Kotak Bank Alert: Rs.60.00 paid to bharatpe.9021@fbpe (Sai Tiffin) Ref 609800002105',
      payeeName: 'Sai Tiffin',
      upiId: 'bharatpe.9021@fbpe',
      upiRrn: '609800002105',
      userNote: 'Morning idli',
      amount: 60,
      direction: 'debit',
      sourceType: 'upi_app_pdf',
    },
    {
      id: 'gmail-demo-auto-today',
      date: isoDateDaysAgo(0),
      time: '09:14',
      rawNarration:
        'Paytm UPI Alert: Rs.50.00 paid to deepak.auto@paytm (Metro Auto) Ref 609800002106',
      payeeName: 'Deepak Auto',
      upiId: 'deepak.auto@paytm',
      upiRrn: '609800002106',
      userNote: 'Auto to metro',
      amount: 50,
      direction: 'debit',
      sourceType: 'upi_app_pdf',
    },
  ];

  // Compute exact running balance so statement reconciliation always verifies cleanly.
  let balancePaise = Math.round(openingBalance * 100);
  const transactions: RawExtractedTransaction[] = rawEvents.map((ev) => {
    const amtPaise = Math.round(ev.amount * 100);
    balancePaise += ev.direction === 'credit' ? amtPaise : -amtPaise;
    return {
      ...ev,
      runningBalance: balancePaise / 100,
    };
  });

  const closingBalance = balancePaise / 100;
  const statementPeriod = `${isoDateDaysAgo(27)} to ${isoDateDaysAgo(0)}`;

  return {
    transactions,
    emailsScanned: 24,
    alertsMatched: transactions.length,
    pdfsParsed: 2,
    openingBalance,
    closingBalance,
    statementPeriod,
    bankName: 'HDFC + ICICI + UPI Alerts',
  };
}

export class GmailAuthError extends Error {
  statusCode: number;
  code: 'gmail_auth_required' | 'gmail_upstream_error';
  constructor(
    message: string,
    statusCode: number,
    code: 'gmail_auth_required' | 'gmail_upstream_error'
  ) {
    super(message);
    this.statusCode = statusCode;
    this.code = code;
  }
}

async function fetchGmailJson<T>(url: string, accessToken: string): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), GMAIL_FETCH_TIMEOUT_MS);
  try {
    const res = await fetch(url, {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        Accept: 'application/json',
      },
      signal: controller.signal,
    });
    if (res.status === 401 || res.status === 403) {
      throw new GmailAuthError(
        'Gmail permission expired or was revoked. Please reconnect Gmail.',
        401,
        'gmail_auth_required'
      );
    }
    if (!res.ok) {
      throw new GmailAuthError(
        'Could not reach Gmail right now. Please try again in a moment.',
        500,
        'gmail_upstream_error'
      );
    }
    return (await res.json()) as T;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Fetches ONLY Indian bank statement emails, PDF attachments, and UPI alert emails
 * from Gmail using the server-side OAuth access token. Personal emails are never queried or read.
 */
export async function fetchLiveGmailBankStatements(
  accessToken: string,
  options?: { geminiApiKey?: string | null; requestId?: string }
): Promise<{
  transactions: RawExtractedTransaction[];
  emailsScanned: number;
  alertsMatched: number;
  pdfsParsed: number;
}> {
  const listUrl = `${GMAIL_API_BASE}/messages?maxResults=${MAX_GMAIL_MESSAGES}&q=${encodeURIComponent(
    GMAIL_BANK_ALERT_QUERY
  )}`;
  const listData = await fetchGmailJson<GmailListResponse>(listUrl, accessToken);
  const messageRefs = (listData.messages ?? []).slice(0, MAX_GMAIL_MESSAGES);

  if (messageRefs.length === 0) {
    return { transactions: [], emailsScanned: 0, alertsMatched: 0, pdfsParsed: 0 };
  }

  const parsedTransactions: RawExtractedTransaction[] = [];
  let alertsMatched = 0;
  let pdfsParsed = 0;

  for (const ref of messageRefs) {
    const msgId = ref.id;
    if (!msgId || !/^[A-Za-z0-9_-]{4,64}$/.test(msgId)) continue;

    const msgUrl = `${GMAIL_API_BASE}/messages/${encodeURIComponent(msgId)}?format=full`;
    let msg: GmailMessageResponse;
    try {
      msg = await fetchGmailJson<GmailMessageResponse>(msgUrl, accessToken);
    } catch (err) {
      if (err instanceof GmailAuthError && err.code === 'gmail_auth_required') throw err;
      continue;
    }

    const headers = msg.payload?.headers ?? [];
    const fromHeader = headers.find((h) => h.name?.toLowerCase() === 'from')?.value ?? '';
    const subjectHeader = headers.find((h) => h.name?.toLowerCase() === 'subject')?.value ?? '';

    // Double-check sender domain strictly server-side before reading body or attachments
    if (!senderMatchesAllowlist(fromHeader)) continue;

    // 1. Parse text/HTML alert body deterministically
    const bodyText = extractBodyTextFromPart(msg.payload) || msg.snippet || '';
    const combinedText = `${subjectHeader}\n${bodyText}`.slice(0, 6000);
    const { isoDate, timeHHmm } = formatDateTimeFromInternalDate(msg.internalDate);

    const parsed = parseSmsAlertsText(combinedText, { fallbackDate: isoDate });
    if (parsed.transactions.length > 0) {
      alertsMatched += 1;
      for (const tx of parsed.transactions) {
        const enriched: RawExtractedTransaction = {
          ...tx,
          id: `gmail-${msgId.slice(0, 10)}-${tx.id.slice(-8)}`,
          sourceType: 'upi_app_pdf',
          time: tx.time ?? extractTimeHHmm(combinedText) ?? timeHHmm,
          upiRrn: tx.upiRrn ?? extractUpiRrn(combinedText),
          upiId: tx.upiId ?? extractUpiVpa(combinedText),
          rawNarration: maskStatementPii(tx.rawNarration),
        };
        parsedTransactions.push(enriched);
      }
    }

    // 2. Parse PDF statement attachments in memory (when Gemini API key is configured)
    if (options?.geminiApiKey && pdfsParsed < MAX_PDF_ATTACHMENTS_PER_SYNC) {
      const pdfRefs = collectPdfAttachments(msg.payload);
      for (const pdfRef of pdfRefs) {
        if (pdfsParsed >= MAX_PDF_ATTACHMENTS_PER_SYNC) break;
        if (pdfRef.size && pdfRef.size > MAX_PDF_BYTES) continue;

        let pdfBuffer: Buffer | null = null;
        try {
          const attUrl = `${GMAIL_API_BASE}/messages/${encodeURIComponent(
            msgId
          )}/attachments/${encodeURIComponent(pdfRef.attachmentId)}`;
          const attData = await fetchGmailJson<GmailAttachmentResponse>(attUrl, accessToken);
          if (!attData.data) continue;

          pdfBuffer = decodeBase64UrlBuffer(attData.data);
          if (pdfBuffer.length === 0 || pdfBuffer.length > MAX_PDF_BYTES) continue;
          if (!hasPdfMagicBytes(pdfBuffer)) continue;

          const formatHints = sniffPdfFormatHints(pdfBuffer);
          const pdfBase64 = pdfBuffer.toString('base64');
          // Release raw PDF buffer immediately before parsing
          pdfBuffer = null;

          const analyzed = await analyzeDualFormatStatementPdf({
            pdfBase64,
            apiKey: options.geminiApiKey,
            requestId: options.requestId ?? `gmail-${msgId.slice(0, 8)}`,
            fileName: pdfRef.fileName,
            formatHints,
          });

          if (analyzed.rawTransactions.length > 0) {
            pdfsParsed += 1;
            parsedTransactions.push(...analyzed.rawTransactions);
          }
        } catch (err) {
          if (err instanceof GmailAuthError && err.code === 'gmail_auth_required') throw err;
          // Skip password-protected or unreadable attachments cleanly without failing sync
        } finally {
          pdfBuffer = null;
        }
      }
    }
  }

  return {
    transactions: parsedTransactions,
    emailsScanned: messageRefs.length,
    alertsMatched,
    pdfsParsed,
  };
}
