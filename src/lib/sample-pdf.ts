/**
 * Generates a small, standards-compliant PDF-1.4 sample Indian bank statement
 * strictly for testing the real PDF upload & Gemini extraction flow.
 */

interface SampleRow {
  date: string;
  desc: string;
  debit: number;
  credit: number;
}

const SAMPLE_OPENING = 12400;

const SAMPLE_ROWS: SampleRow[] = [
  { date: '01/11/2025', desc: 'NEFT CR NOVATECH SOLUTIONS SALARY', debit: 0, credit: 48000 },
  { date: '02/11/2025', desc: 'UPI/DR/NOBROKER HOUSE RENT NOV', debit: 14000, credit: 0 },
  { date: '03/11/2025', desc: 'UPI/DR/BESCOM ELECTRICITY BILL', debit: 1180, credit: 0 },
  { date: '03/11/2025', desc: 'UPI/DR/JIOFIBER BROADBAND', debit: 707, credit: 0 },
  { date: '05/11/2025', desc: 'NACH DB INDIAN CLEARING CORP SIP', debit: 5000, credit: 0 },
  { date: '05/11/2025', desc: 'UPI/DR/SPOTIFY PREMIUM', debit: 119, credit: 0 },
  { date: '06/11/2025', desc: 'UPI/DR/SWIGGY ORDER', debit: 340, credit: 0 },
  { date: '07/11/2025', desc: 'UPI/DR/ZEPTO GROCERIES', debit: 860, credit: 0 },
  { date: '08/11/2025', desc: 'UPI/DR/NETFLIX SUBSCRIPTION', debit: 499, credit: 0 },
  { date: '09/11/2025', desc: 'UPI/DR/ZOMATO ORDER', debit: 420, credit: 0 },
  { date: '10/11/2025', desc: 'UPI/DR/GROWW MUTUAL FUND SIP', debit: 3000, credit: 0 },
  { date: '11/11/2025', desc: 'UPI/DR/UBER INDIA TRIP', debit: 285, credit: 0 },
  { date: '12/11/2025', desc: 'UPI/DR/SWIGGY ORDER', debit: 310, credit: 0 },
  { date: '14/11/2025', desc: 'UPI/DR/BLINKIT DAILY', debit: 740, credit: 0 },
  { date: '15/11/2025', desc: 'UPI/DR/YOUTUBE PREMIUM', debit: 149, credit: 0 },
  { date: '16/11/2025', desc: 'UPI/DR/ZOMATO ORDER', debit: 510, credit: 0 },
  { date: '18/11/2025', desc: 'UPI/DR/THIRD WAVE COFFEE', debit: 290, credit: 0 },
  { date: '19/11/2025', desc: 'UPI/DR/AIRTEL PREPAID RECHARGE', debit: 349, credit: 0 },
  { date: '20/11/2025', desc: 'UPI/DR/SWIGGY ORDER', debit: 385, credit: 0 },
  { date: '21/11/2025', desc: 'UPI/DR/AMAZON IN SHOPPING', debit: 1899, credit: 0 },
  { date: '22/11/2025', desc: 'UPI/DR/SWIGGY INSTAMART', debit: 620, credit: 0 },
  { date: '23/11/2025', desc: 'UPI/DR/ZOMATO ORDER', debit: 465, credit: 0 },
  { date: '24/11/2025', desc: 'UPI/DR/NAMMA METRO PASS', debit: 600, credit: 0 },
  { date: '25/11/2025', desc: 'UPI/DR/CULT FIT MEMBERSHIP', debit: 1290, credit: 0 },
  { date: '26/11/2025', desc: 'UPI/DR/SWIGGY ORDER', debit: 390, credit: 0 },
  { date: '27/11/2025', desc: 'UPI/DR/APOLLO PHARMACY', debit: 320, credit: 0 },
  { date: '28/11/2025', desc: 'UPI/DR/ZOMATO ORDER', debit: 490, credit: 0 },
  { date: '29/11/2025', desc: 'UPI/DR/SWIGGY ORDER', debit: 410, credit: 0 },
  { date: '30/11/2025', desc: 'UPI/DR/MYNTRA FASHION', debit: 1450, credit: 0 },
];

function escapePdfText(text: string): string {
  return text.replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)');
}

function fmtAmt(n: number): string {
  return n > 0 ? n.toFixed(2) : '';
}

export function createSampleStatementPdfBytes(): Uint8Array {
  let balance = SAMPLE_OPENING;
  const lines: string[] = [
    'SAMPLE BANK OF INDIA - ACCOUNT STATEMENT (TEST FILE)',
    'Account: Savings XXXX4821    Currency: INR    Period: 01/11/2025 to 30/11/2025',
    `Opening Balance: ${SAMPLE_OPENING.toFixed(2)}`,
    '----------------------------------------------------------------------------------',
    `${'Date'.padEnd(12)}${'Description'.padEnd(36)}${'Debit'.padStart(10)}${'Credit'.padStart(10)}${'Balance'.padStart(12)}`,
    '----------------------------------------------------------------------------------',
  ];

  for (const row of SAMPLE_ROWS) {
    balance = Math.round((balance + row.credit - row.debit) * 100) / 100;
    lines.push(
      `${row.date.padEnd(12)}${row.desc.slice(0, 35).padEnd(36)}${fmtAmt(row.debit).padStart(10)}${fmtAmt(row.credit).padStart(10)}${balance.toFixed(2).padStart(12)}`
    );
  }

  lines.push('----------------------------------------------------------------------------------');
  lines.push(`Closing Balance: ${balance.toFixed(2)}`);

  const streamLines: string[] = ['BT', '/F1 8.5 Tf', '36 780 Td', '13.5 TL'];
  lines.forEach((line, idx) => {
    const escaped = escapePdfText(line);
    streamLines.push(idx === 0 ? `(${escaped}) Tj` : `T* (${escaped}) Tj`);
  });
  streamLines.push('ET');
  const streamContent = streamLines.join('\n');

  const encoder = new TextEncoder();
  const streamByteLen = encoder.encode(streamContent).length;

  const objects = [
    '1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n',
    '2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n',
    '3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>\nendobj\n',
    '4 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Courier >>\nendobj\n',
    `5 0 obj\n<< /Length ${streamByteLen} >>\nstream\n${streamContent}\nendstream\nendobj\n`,
  ];

  const header = '%PDF-1.4\n';
  let body = header;
  const offsets: number[] = [0];

  for (const obj of objects) {
    offsets.push(encoder.encode(body).length);
    body += obj;
  }

  const xrefStart = encoder.encode(body).length;
  let xref = `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (let i = 1; i < offsets.length; i++) {
    xref += `${String(offsets[i]!).padStart(10, '0')} 00000 n \n`;
  }

  const trailer = `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefStart}\n%%EOF\n`;
  return encoder.encode(body + xref + trailer);
}

export function createSampleStatementFile(): File {
  const bytes = createSampleStatementPdfBytes();
  return new File([bytes], 'sample-nov-2025-statement.pdf', { type: 'application/pdf' });
}
