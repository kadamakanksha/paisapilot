import type { ExtractedStatement, ExtractedTransaction } from '@shared/types';

interface DemoRow {
  date: string;
  description: string;
  debit: number;
  credit: number;
}

export const DEMO_OPENING_BALANCE = 8500;
export const DEMO_EXPECTED_CLOSING_BALANCE = 18286;
export const DEMO_MONTHLY_SALARY = 38000;

/**
 * Fictional 3-month Indian bank statement (1 Sep to 30 Nov 2026, 84 entries)
 * used strictly when the user clicks "Demo mode (saved sample data)".
 * Opening ₹8,500 + ₹38,000 × 3 salary (₹1,14,000) − ₹1,04,214 debits = ₹18,286 closing.
 * All totals, categories, leaks, suggestions, and goal plans are still calculated
 * deterministically by the existing app code.
 */
const DEMO_ROWS: readonly DemoRow[] = [
  // September 2026 (28 entries; credits ₹38,000, debits ₹33,182)
  { date: '2026-09-01', description: 'NEFT CR KAVYA TECH SOLUTIONS SALARY SEP', debit: 0, credit: 38000 },
  { date: '2026-09-02', description: 'UPI/DR/NOBROKER HOUSE RENT SEP', debit: 11000, credit: 0 },
  { date: '2026-09-03', description: 'UPI/DR/BESCOM ELECTRICITY BILL', debit: 1120, credit: 0 },
  { date: '2026-09-03', description: 'UPI/DR/JIOFIBER BROADBAND', debit: 707, credit: 0 },
  { date: '2026-09-04', description: 'UPI/AUTOPAY/SPOTIFY INDIA', debit: 119, credit: 0 },
  { date: '2026-09-05', description: 'NACH DB INDIAN CLEARING CORP SIP', debit: 3000, credit: 0 },
  { date: '2026-09-06', description: 'UPI/DR/SWIGGY ORDER', debit: 385, credit: 0 },
  { date: '2026-09-07', description: 'UPI/DR/ZEPTO GROCERIES', debit: 940, credit: 0 },
  { date: '2026-09-08', description: 'UPI/AUTOPAY/NETFLIX INDIA', debit: 499, credit: 0 },
  { date: '2026-09-09', description: 'UPI/DR/ZOMATO ORDER', debit: 460, credit: 0 },
  { date: '2026-09-10', description: 'UPI/DR/GROWW MUTUAL FUND SIP', debit: 2000, credit: 0 },
  { date: '2026-09-11', description: 'UPI/DR/NAMMA METRO PASS', debit: 600, credit: 0 },
  { date: '2026-09-12', description: 'ATM WDL INDIRANAGAR BANGALORE', debit: 1500, credit: 0 },
  { date: '2026-09-13', description: 'UPI/DR/BLINKIT DAILY', debit: 820, credit: 0 },
  { date: '2026-09-14', description: 'UPI/AUTOPAY/YOUTUBE PREMIUM', debit: 149, credit: 0 },
  { date: '2026-09-15', description: 'UPI/DR/SWIGGY ORDER', debit: 510, credit: 0 },
  { date: '2026-09-17', description: 'UPI/DR/UBER INDIA TRIP', debit: 340, credit: 0 },
  { date: '2026-09-18', description: 'UPI/DR/THIRD WAVE COFFEE', debit: 310, credit: 0 },
  { date: '2026-09-19', description: 'UPI/DR/AIRTEL PREPAID RECHARGE', debit: 349, credit: 0 },
  { date: '2026-09-20', description: 'UPI/AUTOPAY/AMAZON PRIME', debit: 299, credit: 0 },
  { date: '2026-09-21', description: 'UPI/DR/ZOMATO ORDER', debit: 425, credit: 0 },
  { date: '2026-09-22', description: 'UPI/DR/SWIGGY INSTAMART', debit: 760, credit: 0 },
  { date: '2026-09-24', description: 'UPI/DR/RAPIDO AUTO', debit: 215, credit: 0 },
  { date: '2026-09-25', description: 'UPI/DR/SWIGGY ORDER', debit: 490, credit: 0 },
  { date: '2026-09-26', description: 'UPI/DR/APOLLO PHARMACY', debit: 360, credit: 0 },
  { date: '2026-09-27', description: 'UPI/DR/DMART GROCERIES', debit: 2450, credit: 0 },
  { date: '2026-09-29', description: 'UPI/DR/ZOMATO ORDER', debit: 535, credit: 0 },
  { date: '2026-09-30', description: 'UPI/DR/AMAZON IN SHOPPING', debit: 2840, credit: 0 },

  // October 2026 (28 entries; credits ₹38,000, debits ₹36,397)
  { date: '2026-10-01', description: 'NEFT CR KAVYA TECH SOLUTIONS SALARY OCT', debit: 0, credit: 38000 },
  { date: '2026-10-02', description: 'UPI/DR/NOBROKER HOUSE RENT OCT', debit: 11000, credit: 0 },
  { date: '2026-10-03', description: 'UPI/DR/BESCOM ELECTRICITY BILL', debit: 1240, credit: 0 },
  { date: '2026-10-03', description: 'UPI/DR/JIOFIBER BROADBAND', debit: 707, credit: 0 },
  { date: '2026-10-04', description: 'UPI/AUTOPAY/SPOTIFY INDIA', debit: 119, credit: 0 },
  { date: '2026-10-05', description: 'NACH DB INDIAN CLEARING CORP SIP', debit: 3000, credit: 0 },
  { date: '2026-10-06', description: 'UPI/DR/SWIGGY ORDER', debit: 440, credit: 0 },
  { date: '2026-10-07', description: 'UPI/DR/ZEPTO GROCERIES', debit: 1080, credit: 0 },
  { date: '2026-10-08', description: 'UPI/AUTOPAY/NETFLIX INDIA', debit: 499, credit: 0 },
  { date: '2026-10-10', description: 'UPI/DR/ZOMATO ORDER', debit: 520, credit: 0 },
  { date: '2026-10-10', description: 'UPI/DR/GROWW MUTUAL FUND SIP', debit: 2000, credit: 0 },
  { date: '2026-10-11', description: 'UPI/DR/NAMMA METRO PASS', debit: 600, credit: 0 },
  { date: '2026-10-12', description: 'ATM WDL KORAMANGALA BANGALORE', debit: 2000, credit: 0 },
  { date: '2026-10-14', description: 'UPI/DR/BLINKIT DAILY', debit: 910, credit: 0 },
  { date: '2026-10-14', description: 'UPI/AUTOPAY/YOUTUBE PREMIUM', debit: 149, credit: 0 },
  { date: '2026-10-16', description: 'UPI/DR/SWIGGY ORDER', debit: 580, credit: 0 },
  { date: '2026-10-17', description: 'UPI/DR/UBER INDIA TRIP', debit: 420, credit: 0 },
  { date: '2026-10-18', description: 'UPI/DR/CHAI POINT', debit: 280, credit: 0 },
  { date: '2026-10-19', description: 'UPI/DR/AIRTEL PREPAID RECHARGE', debit: 349, credit: 0 },
  { date: '2026-10-20', description: 'UPI/AUTOPAY/AMAZON PRIME', debit: 299, credit: 0 },
  { date: '2026-10-22', description: 'UPI/DR/ZOMATO ORDER', debit: 495, credit: 0 },
  { date: '2026-10-23', description: 'UPI/DR/SWIGGY INSTAMART', debit: 840, credit: 0 },
  { date: '2026-10-24', description: 'UPI/DR/RAPIDO AUTO', debit: 260, credit: 0 },
  { date: '2026-10-26', description: 'UPI/DR/SWIGGY ORDER', debit: 610, credit: 0 },
  { date: '2026-10-27', description: 'UPI/DR/TATA 1MG PHARMACY', debit: 485, credit: 0 },
  { date: '2026-10-28', description: 'UPI/DR/DMART GROCERIES', debit: 2680, credit: 0 },
  { date: '2026-10-29', description: 'UPI/DR/ZOMATO ORDER', debit: 545, credit: 0 },
  { date: '2026-10-31', description: 'UPI/DR/MYNTRA FASHION', debit: 4290, credit: 0 },

  // November 2026 (28 entries; credits ₹38,000, debits ₹34,635)
  { date: '2026-11-01', description: 'NEFT CR KAVYA TECH SOLUTIONS SALARY NOV', debit: 0, credit: 38000 },
  { date: '2026-11-02', description: 'UPI/DR/NOBROKER HOUSE RENT NOV', debit: 11000, credit: 0 },
  { date: '2026-11-03', description: 'UPI/DR/BESCOM ELECTRICITY BILL', debit: 1160, credit: 0 },
  { date: '2026-11-03', description: 'UPI/DR/JIOFIBER BROADBAND', debit: 707, credit: 0 },
  { date: '2026-11-04', description: 'UPI/AUTOPAY/SPOTIFY INDIA', debit: 119, credit: 0 },
  { date: '2026-11-05', description: 'NACH DB INDIAN CLEARING CORP SIP', debit: 3000, credit: 0 },
  { date: '2026-11-06', description: 'UPI/DR/SWIGGY ORDER', debit: 410, credit: 0 },
  { date: '2026-11-07', description: 'UPI/DR/ZEPTO GROCERIES', debit: 990, credit: 0 },
  { date: '2026-11-08', description: 'UPI/AUTOPAY/NETFLIX INDIA', debit: 499, credit: 0 },
  { date: '2026-11-09', description: 'UPI/DR/ZOMATO ORDER', debit: 470, credit: 0 },
  { date: '2026-11-10', description: 'UPI/DR/GROWW MUTUAL FUND SIP', debit: 2000, credit: 0 },
  { date: '2026-11-11', description: 'UPI/DR/NAMMA METRO PASS', debit: 600, credit: 0 },
  { date: '2026-11-13', description: 'ATM WDL MG ROAD BANGALORE', debit: 1500, credit: 0 },
  { date: '2026-11-14', description: 'UPI/DR/BLINKIT DAILY', debit: 860, credit: 0 },
  { date: '2026-11-14', description: 'UPI/AUTOPAY/YOUTUBE PREMIUM', debit: 149, credit: 0 },
  { date: '2026-11-16', description: 'UPI/DR/SWIGGY ORDER', debit: 530, credit: 0 },
  { date: '2026-11-18', description: 'UPI/DR/UBER INDIA TRIP', debit: 380, credit: 0 },
  { date: '2026-11-19', description: 'UPI/DR/THIRD WAVE COFFEE', debit: 325, credit: 0 },
  { date: '2026-11-19', description: 'UPI/DR/AIRTEL PREPAID RECHARGE', debit: 349, credit: 0 },
  { date: '2026-11-20', description: 'UPI/AUTOPAY/AMAZON PRIME', debit: 299, credit: 0 },
  { date: '2026-11-22', description: 'UPI/DR/ZOMATO ORDER', debit: 485, credit: 0 },
  { date: '2026-11-23', description: 'UPI/DR/SWIGGY INSTAMART', debit: 790, credit: 0 },
  { date: '2026-11-25', description: 'UPI/DR/RAPIDO AUTO', debit: 240, credit: 0 },
  { date: '2026-11-26', description: 'UPI/DR/SWIGGY ORDER', debit: 520, credit: 0 },
  { date: '2026-11-27', description: 'UPI/DR/APOLLO PHARMACY', debit: 415, credit: 0 },
  { date: '2026-11-28', description: 'UPI/DR/DMART GROCERIES', debit: 2560, credit: 0 },
  { date: '2026-11-29', description: 'UPI/DR/ZOMATO ORDER', debit: 490, credit: 0 },
  { date: '2026-11-30', description: 'UPI/DR/FLIPKART SHOPPING', debit: 3788, credit: 0 },
];

export function createDemoStatement(): ExtractedStatement {
  let runningPaise = Math.round(DEMO_OPENING_BALANCE * 100);
  const transactions: ExtractedTransaction[] = DEMO_ROWS.map((row) => {
    runningPaise += Math.round(row.credit * 100) - Math.round(row.debit * 100);
    return {
      date: row.date,
      description: row.description,
      debit: row.debit,
      credit: row.credit,
      balance: runningPaise / 100,
    };
  });

  return {
    bankName: 'Demo Bank of India',
    statementPeriod: '01/09/2026 to 30/11/2026',
    openingBalance: DEMO_OPENING_BALANCE,
    closingBalance: runningPaise / 100,
    transactions,
  };
}
