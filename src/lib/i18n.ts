import type { UserMode } from '@shared/coachModes';
import type { ApiErrorCode, CategoryId, GoalVerdict, Language, LeakSeverity } from '@shared/types';

export interface CopyDictionary {
  brand: string;
  nav: {
    howItWorks: string;
    privacy: string;
    overview: string;
    leaks: string;
    transactions: string;
    plan: string;
    coach: string;
    uploadPdf: string;
    newPdf: string;
    clearData: string;
    clearSession: string;
  };
  landing: {
    headline: string;
    subtitle: string;
    stepsLine: string;
    dropTitle: string;
    dropSubtitle: string;
    chooseFile: string;
    demoMode: string;
    demoModeNote: string;
    trySample: string;
    sampleNote: string;
    privacyLine: string;
    readingTitle: string;
    readingSubtitle: string;
    readingStep1: string;
    readingStep2: string;
    readingStep3: string;
    tryAgain: string;
    tryAnother: string;
    backToUpload: string;
    onlyPdfError: string;
    tooLargeError: string;
    howTitle: string;
    how1Title: string;
    how1Body: string;
    how2Title: string;
    how2Body: string;
    how3Title: string;
    how3Body: string;
    privacyTitle: string;
    privacy1Title: string;
    privacy1Body: string;
    privacy2Title: string;
    privacy2Body: string;
    privacy3Title: string;
    privacy3Body: string;
    footerNote: string;
  };
  workspace: {
    sampleLabel: string;
    demoBadge: string;
    entries: (n: number) => string;
    months: (n: number) => string;
    moneyIn: string;
    spent: string;
    spentHint: string;
    sipsAndSavings: string;
    sipsHint: (sip: string, surplus: string) => string;
    closingBalance: string;
    savingsRate: (pct: string) => string;
    whereMoneyWent: string;
    whereMoneyWentSub: string;
    sipsSeparateLabel: string;
    sipsSeparateNote: string;
    noSpending: string;
    watchOuts: string;
    seeAllLeaks: string;
    foodDelivery: string;
    subscriptions: string;
    orders: (n: number) => string;
    avgOrder: (amt: string) => string;
    perMonth: string;
    perYear: string;
    balanceCheck: string;
    openingBalance: string;
    inferredLabel: string;
    plusMoneyIn: string;
    minusMoneyOut: string;
    expectedClosing: string;
    printedClosing: string;
    difference: string;
    balanceMatched: string;
    balanceMismatch: (diff: string) => string;
    balanceMismatchHint: string;
    balanceUnavailable: string;
    balanceUnavailableHint: string;
    rowJumpWarning: (n: number) => string;
    askStripTitle: string;
    askStripPlaceholder: string;
    askStripButton: string;
  };
  overview: {
    savedThisPeriod: string;
    rateBadge: (pct: string) => string;
    savedOfIncome: (saved: string, income: string) => string;
    shortfallHint: (amount: string) => string;
    noIncomeHint: string;
    moneyFlowHeading: string;
    moneyOut: string;
    excludesSipsAmount: (sipAmount: string) => string;
    spendingHeading: string;
    totalLabel: (amount: string) => string;
    servicesCount: (n: number) => string;
    waysToSaveHeading: string;
    waysToSaveEmpty: string;
    savePerMonth: (amount: string) => string;
    saveAmountShort: (amount: string) => string;
    tipFoodTitle: string;
    tipFoodDesc: (count: number, total: string, avg: string, months: number) => string;
    tipSubTitle: (merchant: string) => string;
    tipSubDesc: (serviceCount: number, subMonthlyTotal: string, yearly: string) => string;
    tipCategoryTitle: (categoryName: string) => string;
    tipCategoryDesc: (count: number, total: string, months: number) => string;
    showBalanceDetails: string;
    hideBalanceDetails: string;
    askCoach: string;
  };
  leaks: {
    title: string;
    subtitle: string;
    foodTitle: string;
    foodCutTip: (save: string) => string;
    foodEmpty: string;
    subsTitle: string;
    subsEmpty: string;
    subsSipNote: string;
    periodTotal: (total: string, months: number, entries: number) => string;
    yearlyPace: (amt: string) => string;
    times: (n: number) => string;
    severity: Record<LeakSeverity, string>;
  };
  transactions: {
    title: string;
    subtitle: string;
    searchPlaceholder: string;
    allCategories: string;
    sortDateDesc: string;
    sortDateAsc: string;
    sortAmountDesc: string;
    colDate: string;
    colDescription: string;
    colCategory: string;
    colDebit: string;
    colCredit: string;
    colBalance: string;
    balanceJump: string;
    sipTag: string;
    recurringTag: string;
    emptyFilter: string;
    showingCount: (shown: number, total: number) => string;
    resetCategories: string;
  };
  plan: {
    title: string;
    subtitle: string;
    presetsLabel: string;
    presets: string[];
    goalNameLabel: string;
    goalNamePlaceholder: string;
    goalAmountLabel: string;
    monthsLabel: string;
    incomeOverrideToggle: string;
    incomeMissingTitle: string;
    incomeMissingHint: string;
    incomeOverrideLabel: string;
    incomeOverridePlaceholder: string;
    monthlyNeeded: string;
    ofIncome: (pct: string) => string;
    leftoverCash: string;
    afterGoalBuffer: string;
    shortfallLabel: string;
    verdicts: Record<GoalVerdict, string>;
    verdictBody: {
      realistic: (buffer: string, sip: string) => string;
      tight: (gap: string, cut: string, foodSave: string, subSave: string) => string;
      stretch: (gap: string, cut: string, hasCut: boolean) => string;
      needs_income: string;
    };
    suggestedTimeline: (months: number) => string;
    suggestedWithCuts: (months: number) => string;
    useMonths: (months: number) => string;
    askCoachAboutGoal: string;
    enterValues: string;
  };
  goalPlan: {
    monthlySavingLabel: string;
    toReachInMonths: (months: number) => string;
    ringAriaLabel: (pct: number) => string;
    ringEmptyAriaLabel: string;
    verdictAriaLabel: string;
    steps: {
      comfortable: string;
      stretch: string;
      too_tight: string;
    };
    explanation: {
      comfortable: (savings: string, buffer: string) => string;
      stretchTightBuffer: (savings: string, usedPct: number, buffer: string) => string;
      stretchShortfall: (shortfall: string, savings: string) => string;
      tooTightNeedsIncome: string;
      tooTightNoSavings: (deficit: string) => string;
      tooTightShortfall: (shortfall: string, savings: string) => string;
    };
    goalAmountShort: string;
    monthsShort: string;
    planMyGoal: string;
    chartTitle: string;
    goalPill: (amount: string) => string;
    chartAriaLabel: (goalAmount: string, months: number) => string;
    monthTick: (month: number) => string;
    howToGetThere: string;
    perMonthBadge: (amount: string) => string;
    cardFoodDesc: (total: string, count: number) => string;
    cardSubDesc: (serviceCount: number) => string;
    cardLeftoverDesc: (hasSips: boolean) => string;
    askCoach: string;
  };
  coach: {
    title: string;
    subtitle: string;
    disclaimer: string;
    starterLabel: string;
    starters: string[];
    inputPlaceholder: string;
    send: string;
    thinking: string;
    userModeLabel: string;
    userModes: Record<UserMode, string>;
    sharedTitle: string;
    sharedNote: string;
    sharedItems: {
      userMode: string;
      income: string;
      spending: string;
      sips: string;
      foodDelivery: string;
      subscriptions: string;
      balanceCheck: string;
      activeGoal: string;
    };
    clearChat: string;
    retry: string;
  };
  errorBoundary: {
    title: string;
    description: string;
    reload: string;
  };
  categories: Record<CategoryId, string>;
  errors: Record<ApiErrorCode, string> & {
    coachTimeout: string;
    coachUpstream: string;
    dismiss: string;
  };
}

export const LANGUAGE_OPTIONS: Array<{ id: Language; label: string }> = [
  { id: 'en', label: 'English' },
  { id: 'hi', label: 'हिन्दी' },
  { id: 'mr', label: 'मराठी' },
];

export const COPY: Record<Language, CopyDictionary> = {
  en: {
    brand: 'PaisaPilot',
    nav: {
      howItWorks: 'How it works',
      privacy: 'Privacy',
      overview: 'Overview',
      leaks: 'Leaks',
      transactions: 'Entries',
      plan: 'Goal plan',
      coach: 'Coach',
      uploadPdf: 'Upload PDF',
      newPdf: 'New PDF',
      clearData: 'Clear data',
      clearSession: 'Clear session',
    },
    landing: {
      headline: 'See where your salary really goes.',
      subtitle:
        'Upload your bank or UPI statement PDF. PaisaPilot counts SIPs as savings, spots food delivery and subscription leaks, checks every total in code, and explains it in simple English, Hindi, or Marathi.',
      stepsLine: '1. Upload PDF  ·  2. Check totals and leaks  ·  3. Plan a goal and ask the coach',
      dropTitle: 'Drop your bank or UPI PDF here',
      dropSubtitle: 'PDF only · Up to 10 MB · Unlock password-protected files first',
      chooseFile: 'Choose PDF file',
      demoMode: 'Demo mode (saved sample data)',
      demoModeNote: 'Opens a fictional 3-month statement instantly — no AI call needed.',
      trySample: 'Try with a sample PDF',
      sampleNote: 'Sends a test November statement PDF through the same private reader.',
      privacyLine: 'Never stored or logged. Your statement is read once and cleared when you leave.',
      readingTitle: 'Reading your PDF statement',
      readingSubtitle: 'Usually takes 15 to 35 seconds for a monthly statement.',
      readingStep1: 'Extracting date, description, debit, credit, and balance',
      readingStep2: 'Counting all totals in code and checking closing balance',
      readingStep3: 'Separating SIPs as savings and spotting leaks',
      tryAgain: 'Try again',
      tryAnother: 'Try another PDF',
      backToUpload: 'Back to upload',
      onlyPdfError: 'PDF only. Please choose a bank or UPI statement ending in .pdf.',
      tooLargeError: 'This file is over 15 MB. Please upload a smaller PDF statement.',
      howTitle: 'How it works',
      how1Title: '01. Upload a PDF only',
      how1Body:
        'Works with unlocked PDF statements from Indian banks and UPI apps. No bank login or cloud drive needed.',
      how2Title: '02. Every rupee checked in code',
      how2Body:
        'AI reads each row from the PDF. Our code calculates all totals, keeps SIPs under savings, and checks the closing balance.',
      how3Title: '03. Plain-language coach',
      how3Body:
        'Test a savings goal and ask questions in English, Hindi, or Marathi. Clear, friendly answers with zero product pitches.',
      privacyTitle: 'Built for privacy',
      privacy1Title: 'Nothing saved',
      privacy1Body: 'Your raw PDF is never written to disk, a database, or browser storage.',
      privacy2Title: 'Nothing logged',
      privacy2Body: 'Statements, transaction text, and chat questions are never logged on the server.',
      privacy3Title: 'No product sales',
      privacy3Body: 'The coach explains your own numbers and never recommends specific funds, stocks, or apps.',
      footerNote: 'PaisaPilot · For learning and personal budgeting, not investment advice.',
    },
    workspace: {
      sampleLabel: 'Sample file',
      demoBadge: 'Demo data',
      entries: (n) => (n === 1 ? '1 entry' : `${n} entries`),
      months: (n) => (n === 1 ? '1 month' : `${n} months`),
      moneyIn: 'Money in',
      spent: 'Spent',
      spentHint: 'Excludes SIPs',
      sipsAndSavings: 'SIPs & savings',
      sipsHint: (sip, surplus) => `${sip} SIP · ${surplus} left in bank`,
      closingBalance: 'Closing balance',
      savingsRate: (pct) => `${pct} of money in`,
      whereMoneyWent: 'Where your money went',
      whereMoneyWentSub: 'Click any row to inspect or change its category.',
      sipsSeparateLabel: 'SIP & savings (not spending)',
      sipsSeparateNote: 'Counted in your savings total above.',
      noSpending: 'No debit spending entries found in this statement.',
      watchOuts: 'Quick watch-outs',
      seeAllLeaks: 'Inspect leaks',
      foodDelivery: 'Food delivery',
      subscriptions: 'Subscriptions',
      orders: (n) => (n === 1 ? '1 order' : `${n} orders`),
      avgOrder: (amt) => `avg ${amt}`,
      perMonth: '/month',
      perYear: '/year',
      balanceCheck: 'Balance check',
      openingBalance: 'Opening balance',
      inferredLabel: 'from first row',
      plusMoneyIn: 'Plus money in',
      minusMoneyOut: 'Minus all money out',
      expectedClosing: 'Expected closing',
      printedClosing: 'Closing in PDF',
      difference: 'Difference',
      balanceMatched: 'Matches closing balance',
      balanceMismatch: (diff) => `Off by ${diff}`,
      balanceMismatchHint:
        'A row near a page break or an opening entry may have been missed. Check the Entries tab.',
      balanceUnavailable: 'No closing balance in PDF',
      balanceUnavailableHint:
        'Some UPI app statements do not print a running bank balance. Totals below are still exact from the rows shown.',
      rowJumpWarning: (n) => (n === 1 ? '1 row has a balance jump.' : `${n} rows have a balance jump.`),
      askStripTitle: 'Have a question about these numbers?',
      askStripPlaceholder: 'e.g. How did I do this month?',
      askStripButton: 'Ask coach',
    },
    overview: {
      savedThisPeriod: 'Saved this period',
      rateBadge: (pct) => `${pct} rate`,
      savedOfIncome: (saved, income) => `${saved} saved out of ${income} received.`,
      shortfallHint: (amount) => `Spending exceeded money in by ${amount}.`,
      noIncomeHint: 'No money-in entries were found in this statement.',
      moneyFlowHeading: 'Your money flow',
      moneyOut: 'Money out',
      excludesSipsAmount: (sipAmount) => `Excludes ${sipAmount} in SIPs`,
      spendingHeading: 'Spending by category',
      totalLabel: (amount) => `${amount} total`,
      servicesCount: (n) => (n === 1 ? '1 service' : `${n} services`),
      waysToSaveHeading: 'Ways to save',
      waysToSaveEmpty: 'No repeat discretionary spending patterns stood out in this statement.',
      savePerMonth: (amount) => `+${amount}/month`,
      saveAmountShort: (amount) => `+${amount}`,
      tipFoodTitle: 'Cut food delivery orders in half',
      tipFoodDesc: (count, total, avg, months) =>
        months > 1
          ? `${count} orders across ${months} months totalled ${total} (avg ${avg}). Halving them saves this amount each month.`
          : `${count} orders totalled ${total} (avg ${avg} each). Halving them saves this amount each month.`,
      tipSubTitle: (merchant) => `Review ${merchant}`,
      tipSubDesc: (serviceCount, subMonthlyTotal, yearly) =>
        serviceCount === 1
          ? `Recurring charge in your statement (${yearly}/year pace). Pausing or cancelling saves this each month.`
          : `Part of ${serviceCount} subscriptions totalling ${subMonthlyTotal}/month. Pausing or cancelling saves this each month.`,
      tipCategoryTitle: (categoryName) => `Trim 25% from ${categoryName}`,
      tipCategoryDesc: (count, total, months) =>
        months > 1
          ? `${count} entries across ${months} months totalled ${total}. Cutting a quarter frees this amount each month.`
          : `${count} entries totalled ${total}. Cutting a quarter frees this amount each month.`,
      showBalanceDetails: 'Show balance check',
      hideBalanceDetails: 'Hide balance check',
      askCoach: 'Ask coach',
    },
    leaks: {
      title: 'Leaks to watch',
      subtitle: 'Small repeat spends add up quietly. Here is what went to food delivery and subscriptions.',
      foodTitle: 'Food delivery',
      foodCutTip: (save) => `Cutting half your orders frees up about ${save}/month.`,
      foodEmpty: 'No food delivery orders found in this statement.',
      subsTitle: 'Subscriptions & memberships',
      subsEmpty: 'No subscriptions found in this statement.',
      subsSipNote: 'Only recurring auto-pay merchants are counted here. SIPs stay under savings and ATM withdrawals stay under Cash & ATM.',
      periodTotal: (total, months, entries) =>
        `${total} for ${months} ${months === 1 ? 'month' : 'months'} (${entries} ${entries === 1 ? 'entry' : 'entries'})`,
      yearlyPace: (amt) => `At this pace: ${amt}/year`,
      times: (n) => (n === 1 ? '1 charge' : `${n} charges`),
      severity: {
        high: 'High leak',
        watch: 'Worth watching',
        ok: 'Under control',
      },
    },
    transactions: {
      title: 'All entries',
      subtitle: 'Change a category if a SIP or payment was labelled wrong. Totals update right away.',
      searchPlaceholder: 'Search merchant or note...',
      allCategories: 'All categories',
      sortDateDesc: 'Newest first',
      sortDateAsc: 'Oldest first',
      sortAmountDesc: 'Largest first',
      colDate: 'Date',
      colDescription: 'Description',
      colCategory: 'Category',
      colDebit: 'Debit',
      colCredit: 'Credit',
      colBalance: 'Balance',
      balanceJump: 'Balance jump',
      sipTag: 'Counted as saving',
      recurringTag: 'Monthly repeat',
      emptyFilter: 'No entries match your search or category filter.',
      showingCount: (shown, total) => `Showing ${shown} of ${total}`,
      resetCategories: 'Reset edits',
    },
    plan: {
      title: 'Goal planner',
      subtitle: 'Pick a target and timeline. We compare it against your actual leftover cash in code.',
      presetsLabel: 'Quick ideas',
      presets: ['Emergency fund', 'New laptop', 'Goa trip', 'Bike down payment'],
      goalNameLabel: 'Goal name',
      goalNamePlaceholder: 'e.g. Emergency fund',
      goalAmountLabel: 'Goal amount (₹)',
      monthsLabel: 'Months to save',
      incomeOverrideToggle: 'Use a different monthly take-home',
      incomeMissingTitle: 'No salary or money-in found in this PDF',
      incomeMissingHint: 'Enter your monthly take-home pay so we can tell you if this goal is realistic.',
      incomeOverrideLabel: 'Monthly take-home salary (₹)',
      incomeOverridePlaceholder: 'e.g. 45000',
      monthlyNeeded: 'Monthly saving needed',
      ofIncome: (pct) => `${pct} of monthly income`,
      leftoverCash: 'Leftover cash / month',
      afterGoalBuffer: 'Left after this goal',
      shortfallLabel: 'Short each month',
      verdicts: {
        realistic: 'Realistic',
        tight: 'Tight — needs small cuts',
        stretch: 'Stretch goal',
        needs_income: 'Add monthly income to check',
      },
      verdictBody: {
        realistic: (buffer, sip) =>
          `This fits inside your current leftover cash, leaving about ${buffer}/month free without pausing your ${sip}/month SIPs.`,
        tight: (gap, cut, foodSave, subSave) =>
          `You are short by ${gap}/month. Trimming leaks can free about ${cut}/month (${foodSave} from halving food delivery and ${subSave} from subscriptions).`,
        stretch: (gap, cut, hasCut) =>
          hasCut
            ? `You are short by ${gap}/month. Even after trimming about ${cut}/month from leaks, this needs more time or a smaller target.`
            : `You are short by ${gap}/month based on current leftover cash. Giving yourself more months makes it much easier.`,
        needs_income:
          'We calculated the monthly saving needed, but your PDF had no salary credit. Add your monthly take-home pay on the left to check if it fits.',
      },
      suggestedTimeline: (m) => `Comfortable pace (no cuts): ${m} months`,
      suggestedWithCuts: (m) => `With small leak cuts: ${m} months`,
      useMonths: (m) => `Use ${m} months`,
      askCoachAboutGoal: 'Ask coach about this goal',
      enterValues: 'Enter a goal amount and number of months to see your plan.',
    },
    goalPlan: {
      monthlySavingLabel: 'Monthly saving',
      toReachInMonths: (months) =>
        months === 1 ? 'to reach your goal in 1 month' : `to reach your goal in ${months} months`,
      ringAriaLabel: (pct) => `Your real monthly savings cover ${pct}% of this goal`,
      ringEmptyAriaLabel: 'Enter a goal amount to calculate comfort',
      verdictAriaLabel: 'Goal feasibility',
      steps: {
        comfortable: 'Comfortable',
        stretch: 'Stretch',
        too_tight: 'Too tight',
      },
      explanation: {
        comfortable: (savings, buffer) =>
          `Fits easily inside your ${savings}/month average savings, leaving about ${buffer}/month spare.`,
        stretchTightBuffer: (savings, usedPct, buffer) =>
          `Uses ${usedPct}% of your ${savings}/month average savings, leaving a ${buffer}/month buffer.`,
        stretchShortfall: (shortfall, savings) =>
          `Needs ${shortfall}/month more than your ${savings}/month average savings, so small trims or extra months can help.`,
        tooTightNeedsIncome:
          'No money-in was found in this statement, so add your monthly take-home below to check comfort.',
        tooTightNoSavings: (deficit) =>
          `Spending exceeded money in by ${deficit}/month in this statement, leaving no monthly savings yet.`,
        tooTightShortfall: (shortfall, savings) =>
          `Needs ${shortfall}/month more than your ${savings}/month average savings, so a longer timeline or smaller goal fits better.`,
      },
      goalAmountShort: 'Goal amount',
      monthsShort: 'Months',
      planMyGoal: 'Plan my goal',
      chartTitle: 'Month-by-month savings',
      goalPill: (amount) => `Goal: ${amount}`,
      chartAriaLabel: (goalAmount, months) =>
        `Cumulative monthly savings chart reaching ${goalAmount} in ${months} ${months === 1 ? 'month' : 'months'}`,
      monthTick: (month) => `M${month}`,
      howToGetThere: 'How to get there',
      perMonthBadge: (amount) => `+${amount}/mo`,
      cardFoodDesc: (total, count) =>
        `Cut food delivery in half (${total}/mo across ${count === 1 ? '1 order' : `${count} orders`})`,
      cardSubDesc: (serviceCount) =>
        serviceCount === 1
          ? 'Your 1 recurring subscription in this statement'
          : `Your total across ${serviceCount} subscriptions in this statement`,
      cardLeftoverDesc: (hasSips) =>
        hasSips
          ? 'Your average leftover cash after spending and SIPs'
          : 'Your average leftover cash after spending',
      askCoach: 'Ask coach',
    },
    coach: {
      title: 'PaisaPilot Coach',
      subtitle: 'Ask in simple words. Switch languages any time.',
      disclaimer: 'Explains your numbers only · Does not recommend specific investment products',
      starterLabel: 'Try asking',
      starters: [
        'How did I do this month?',
        'Where can I cut back without feeling miserable?',
        'Is my goal plan realistic?',
        'How are my SIPs and savings looking?',
      ],
      inputPlaceholder: 'Ask about your spending, leaks, or goal...',
      send: 'Send',
      thinking: 'Thinking...',
      userModeLabel: 'Who is this for?',
      userModes: {
        single_salaried: 'Single salaried',
        couple: 'Couple',
        family: 'Family',
        freelancer: 'Freelancer',
        business: 'Business',
      },
      sharedTitle: 'Shared with coach',
      sharedNote: 'Only these totals are sent — never your raw PDF, account number, or full transaction lines.',
      sharedItems: {
        userMode: 'Mode',
        income: 'Money in',
        spending: 'Spending',
        sips: 'SIPs',
        foodDelivery: 'Food delivery',
        subscriptions: 'Subscriptions',
        balanceCheck: 'Balance check',
        activeGoal: 'Goal plan',
      },
      clearChat: 'Clear chat',
      retry: 'Retry',
    },
    errorBoundary: {
      title: 'This view ran into a problem',
      description: 'Your data stays in memory only. Reload this view to keep going.',
      reload: 'Reload view',
    },
    categories: {
      income: 'Salary & Income',
      savings_sip: 'SIP & Savings',
      housing: 'Rent & Home',
      food_delivery: 'Food Delivery',
      groceries: 'Groceries',
      dining: 'Eating Out & Chai',
      subscriptions: 'Subscriptions',
      transport: 'Travel & Commute',
      bills: 'Phone & Bills',
      shopping: 'Shopping',
      health: 'Health',
      cash: 'Cash & ATM',
      other: 'Other & Transfers',
    },
    errors: {
      quota_exceeded:
        'The free-tier AI quota or rate limit has been reached. Please wait a minute and try again. For higher limits, you can select a billing-enabled API key in Settings > Secrets.',
      service_unavailable:
        'The AI service is temporarily busy due to high demand. We retried automatically, but it is still unavailable. Please try again in a minute.',
      timeout:
        'Reading this PDF took too long because the AI service was slow to respond. Please try again in a moment.',
      upstream_error:
        'We hit a temporary problem with the AI service while reading your PDF. Please try again in a moment.',
      api_key_missing:
        'No API key is configured on the server yet. Please add one in Settings > Secrets.',
      api_key_invalid:
        'The configured API key could not be verified. Please check your key in Settings > Secrets.',
      model_unavailable:
        'The free-tier AI reader is temporarily unavailable. Please try again shortly.',
      pdf_unreadable:
        'This PDF could not be read. If it is password-protected or scanned poorly, unlock it or download a fresh statement PDF.',
      pdf_empty_text:
        'We could not find readable text in this PDF. Make sure it is not password-protected or blank.',
      pdf_no_transactions:
        'No transactions were found in this PDF. If it is password-protected, unlock it first and try again.',
      pdf_invalid_type: 'PDF only. Please choose a bank or UPI statement ending in .pdf.',
      pdf_invalid_file:
        'This file does not look like a valid PDF. Please upload a real bank or UPI statement PDF.',
      pdf_empty_file: 'This PDF file is empty. Please choose a valid statement PDF.',
      pdf_too_large: 'This file is over 10 MB. Please upload a smaller PDF statement.',
      coach_empty_reply: 'PaisaPilot Coach returned an empty reply. Please try asking again.',
      network_error: 'Could not reach the server. Please check your connection and try again.',
      invalid_request: 'We could not process that request. Please try again.',
      server_error:
        'Something went wrong on the server while processing your request. Please try again.',
      coachTimeout: 'PaisaPilot Coach took too long to reply. Please try asking again.',
      coachUpstream:
        'PaisaPilot Coach hit a temporary problem and could not reply right now. Please try again in a moment.',
      dismiss: 'Dismiss',
    },
  },

  hi: {
    brand: 'PaisaPilot',
    nav: {
      howItWorks: 'कैसे काम करता है',
      privacy: 'प्राइवेसी',
      overview: 'सारांश',
      leaks: 'फालतू खर्च',
      transactions: 'लेन-देन',
      plan: 'गोल प्लान',
      coach: 'कोच',
      uploadPdf: 'PDF अपलोड करें',
      newPdf: 'नया PDF',
      clearData: 'डेटा हटाएँ',
      clearSession: 'सत्र साफ़ करें',
    },
    landing: {
      headline: 'जानें आपकी सैलरी सच में कहाँ जा रही है।',
      subtitle:
        'अपना बैंक या UPI स्टेटमेंट PDF अपलोड करें। PaisaPilot SIP को बचत मानता है, फूड डिलीवरी और सब्सक्रिप्शन खर्च पकड़ता है, हर जोड़ कोड में जाँचता है, और सरल अंग्रेज़ी, हिन्दी या मराठी में समझाता है।',
      stepsLine: '1. PDF अपलोड करें  ·  2. हिसाब और खर्च देखें  ·  3. गोल बनाएँ और कोच से पूछें',
      dropTitle: 'बैंक या UPI का PDF यहाँ डालें',
      dropSubtitle: 'सिर्फ़ PDF · अधिकतम 10 MB · पासवर्ड वाली फाइल पहले अनलॉक करें',
      chooseFile: 'PDF फाइल चुनें',
      demoMode: 'डेमो मोड (सेव किया सैंपल डेटा)',
      demoModeNote: '3 महीने का काल्पनिक स्टेटमेंट तुरंत खोलता है — बिना AI कॉल के।',
      trySample: 'सैंपल PDF से आज़माएँ',
      sampleNote: 'एक टेस्ट नवंबर स्टेटमेंट PDF को उसी प्राइवेट रीडर से पढ़ा जाता है।',
      privacyLine: 'कोई फाइल सेव या लॉग नहीं होती। पेज बंद करते ही डेटा हट जाता है।',
      readingTitle: 'आपका PDF स्टेटमेंट पढ़ा जा रहा है',
      readingSubtitle: 'एक महीने के स्टेटमेंट में आमतौर पर 15 से 35 सेकंड लगते हैं।',
      readingStep1: 'तारीख, विवरण, डेबिट, क्रेडिट और बैलेंस निकाला जा रहा है',
      readingStep2: 'सभी जोड़ कोड में गिनकर क्लोज़िंग बैलेंस से मिलाए जा रहे हैं',
      readingStep3: 'SIP को बचत में अलग करके सब्सक्रिप्शन और फूड खर्च जाँचे जा रहे हैं',
      tryAgain: 'फिर से कोशिश करें',
      tryAnother: 'दूसरा PDF चुनें',
      backToUpload: 'वापस जाएँ',
      onlyPdfError: 'सिर्फ़ PDF चलेगा। कृपया .pdf बैंक या UPI स्टेटमेंट चुनें।',
      tooLargeError: 'फाइल 15 MB से बड़ी है। कृपया छोटा PDF अपलोड करें।',
      howTitle: 'यह कैसे काम करता है',
      how1Title: '01. सिर्फ़ PDF अपलोड करें',
      how1Body:
        'भारतीय बैंकों और UPI ऐप्स के अनलॉक PDF स्टेटमेंट पर काम करता है। न बैंक लॉगिन, न किसी क्लाउड अकाउंट की ज़रूरत।',
      how2Title: '02. हर रुपये का हिसाब कोड में',
      how2Body:
        'AI हर लाइन पढ़ता है। सारा जोड़ हमारा कोड करता है, SIP को बचत मानता है और क्लोज़िंग बैलेंस मिलाता है।',
      how3Title: '03. आसान भाषा में कोच',
      how3Body:
        'बचत का लक्ष्य तय करें और अंग्रेज़ी, हिन्दी या मराठी में सवाल पूछें। कोई प्रोडक्ट बेचने की सलाह नहीं।',
      privacyTitle: 'प्राइवेसी सबसे पहले',
      privacy1Title: 'कुछ सेव नहीं होता',
      privacy1Body: 'आपका PDF कभी डिस्क, डेटाबेस या ब्राउज़र स्टोरेज में सेव नहीं होता।',
      privacy2Title: 'कुछ लॉग नहीं होता',
      privacy2Body: 'स्टेटमेंट, लेन-देन की लाइनें या चैट सवाल सर्वर पर लॉग नहीं किए जाते।',
      privacy3Title: 'कोई प्रोडक्ट सलाह नहीं',
      privacy3Body: 'कोच सिर्फ़ आपके नंबर समझाता है — किसी खास फंड, शेयर या ऐप की सिफारिश नहीं करता।',
      footerNote: 'PaisaPilot · व्यक्तिगत बजट और समझ के लिए, निवेश सलाह नहीं।',
    },
    workspace: {
      sampleLabel: 'सैंपल फाइल',
      demoBadge: 'डेमो डेटा',
      entries: (n) => `${n} एंट्री`,
      months: (n) => (n === 1 ? '1 महीना' : `${n} महीने`),
      moneyIn: 'पैसा आया',
      spent: 'खर्च हुआ',
      spentHint: 'SIP छोड़कर',
      sipsAndSavings: 'SIP और बचत',
      sipsHint: (sip, surplus) => `${sip} SIP · ${surplus} खाते में बचे`,
      closingBalance: 'क्लोज़िंग बैलेंस',
      savingsRate: (pct) => `आमदनी का ${pct}`,
      whereMoneyWent: 'पैसा कहाँ खर्च हुआ',
      whereMoneyWentSub: 'किसी भी कैटेगरी पर क्लिक करके लेन-देन देखें या बदलें।',
      sipsSeparateLabel: 'SIP और बचत (खर्च नहीं)',
      sipsSeparateNote: 'यह ऊपर आपकी कुल बचत में गिना गया है।',
      noSpending: 'इस स्टेटमेंट में कोई डेबिट खर्च नहीं मिला।',
      watchOuts: 'ध्यान देने वाली बातें',
      seeAllLeaks: 'पूरा विवरण देखें',
      foodDelivery: 'फूड डिलीवरी',
      subscriptions: 'सब्सक्रिप्शन',
      orders: (n) => `${n} ऑर्डर`,
      avgOrder: (amt) => `औसत ${amt}`,
      perMonth: '/महीना',
      perYear: '/साल',
      balanceCheck: 'बैलेंस मिलान',
      openingBalance: 'ओपनिंग बैलेंस',
      inferredLabel: 'पहली लाइन से',
      plusMoneyIn: 'जोड़: पैसा आया',
      minusMoneyOut: 'घटाएँ: कुल पैसा गया',
      expectedClosing: 'अनुमानित क्लोज़िंग',
      printedClosing: 'PDF में क्लोज़िंग',
      difference: 'अंतर',
      balanceMatched: 'क्लोज़िंग बैलेंस बिल्कुल मिला',
      balanceMismatch: (diff) => `${diff} का अंतर`,
      balanceMismatchHint:
        'पेज ब्रेक के पास की कोई एंट्री छूट सकती है। कृपया लेन-देन टैब जाँचें।',
      balanceUnavailable: 'PDF में क्लोज़िंग बैलेंस नहीं है',
      balanceUnavailableHint:
        'कई UPI स्टेटमेंट में बैंक बैलेंस नहीं छपा होता। नीचे के सभी जोड़ दी गई लाइनों से सटीक हैं।',
      rowJumpWarning: (n) => `${n} एंट्री में बैलेंस का अंतर दिखा।`,
      askStripTitle: 'इन नंबरों के बारे में कुछ पूछना है?',
      askStripPlaceholder: 'जैसे: इस महीने मेरा हिसाब कैसा रहा?',
      askStripButton: 'कोच से पूछें',
    },
    overview: {
      savedThisPeriod: 'इस अवधि में बचत',
      rateBadge: (pct) => `${pct} दर`,
      savedOfIncome: (saved, income) => `मिले ${income} में से ${saved} की बचत हुई।`,
      shortfallHint: (amount) => `खर्च आमदनी से ${amount} ज़्यादा रहा।`,
      noIncomeHint: 'इस स्टेटमेंट में पैसा आने की कोई एंट्री नहीं मिली।',
      moneyFlowHeading: 'पैसों का हिसाब',
      moneyOut: 'पैसा गया',
      excludesSipsAmount: (sipAmount) => `${sipAmount} SIP छोड़कर`,
      spendingHeading: 'श्रेणी के अनुसार खर्च',
      totalLabel: (amount) => `कुल ${amount}`,
      servicesCount: (n) => (n === 1 ? '1 सेवा' : `${n} सेवाएँ`),
      waysToSaveHeading: 'बचत के तरीके',
      waysToSaveEmpty: 'इस स्टेटमेंट में कोई बार-बार होने वाला अतिरिक्त खर्च अलग से नहीं दिखा।',
      savePerMonth: (amount) => `+${amount}/महीना`,
      saveAmountShort: (amount) => `+${amount}`,
      tipFoodTitle: 'फूड डिलीवरी ऑर्डर आधे करें',
      tipFoodDesc: (count, total, avg, months) =>
        months > 1
          ? `${months} महीनों में ${count} ऑर्डर पर कुल ${total} खर्च हुए (औसत ${avg})। आधे ऑर्डर कम करने से हर महीने इतनी बचत होगी।`
          : `${count} ऑर्डर पर कुल ${total} खर्च हुए (औसत ${avg})। इन्हें आधा करने से हर महीने इतनी बचत होगी।`,
      tipSubTitle: (merchant) => `${merchant} की समीक्षा करें`,
      tipSubDesc: (serviceCount, subMonthlyTotal, yearly) =>
        serviceCount === 1
          ? `आपके स्टेटमेंट में नियमित शुल्क (${yearly}/साल की रफ़्तार)। इसे रोकने से हर महीने इतनी बचत होगी।`
          : `${serviceCount} सब्सक्रिप्शन (कुल ${subMonthlyTotal}/महीना) का हिस्सा। इसे रोकने से हर महीने इतनी बचत होगी।`,
      tipCategoryTitle: (categoryName) => `${categoryName} में 25% कटौती करें`,
      tipCategoryDesc: (count, total, months) =>
        months > 1
          ? `${months} महीनों में ${count} एंट्री पर कुल ${total} खर्च हुए। एक चौथाई कम करने से हर महीने इतनी बचत होगी।`
          : `${count} एंट्री पर कुल ${total} खर्च हुए। एक चौथाई कम करने से हर महीने इतनी बचत होगी।`,
      showBalanceDetails: 'बैलेंस मिलान देखें',
      hideBalanceDetails: 'बैलेंस मिलान छिपाएँ',
      askCoach: 'कोच से पूछें',
    },
    leaks: {
      title: 'बढ़ते छोटे खर्च',
      subtitle: 'बार-बार के छोटे खर्च चुपचाप बढ़ जाते हैं। फूड डिलीवरी और सब्सक्रिप्शन का हिसाब देखें।',
      foodTitle: 'फूड डिलीवरी',
      foodCutTip: (save) => `आधे ऑर्डर कम करने से लगभग ${save}/महीना बच सकते हैं।`,
      foodEmpty: 'इस स्टेटमेंट में फूड डिलीवरी का कोई ऑर्डर नहीं मिला।',
      subsTitle: 'सब्सक्रिप्शन और मेंबरशिप',
      subsEmpty: 'इस स्टेटमेंट में कोई सब्सक्रिप्शन नहीं मिला।',
      subsSipNote: 'यहाँ सिर्फ़ हर महीने कटने वाले ऑटो-पे मर्चेंट गिने जाते हैं। SIP बचत में और ATM निकासी नकद और ATM में रहती है।',
      periodTotal: (total, months, entries) => `${months} महीने में ${total} (${entries} एंट्री)`,
      yearlyPace: (amt) => `इस रफ़्तार से: ${amt}/साल`,
      times: (n) => `${n} बार`,
      severity: {
        high: 'ज़्यादा खर्च',
        watch: 'ध्यान रखें',
        ok: 'काबू में',
      },
    },
    transactions: {
      title: 'सभी लेन-देन',
      subtitle: 'कोई SIP या खर्च गलत कैटेगरी में हो तो बदल दें। सभी जोड़ तुरंत अपडेट हो जाएँगे।',
      searchPlaceholder: 'नाम या नोट खोजें...',
      allCategories: 'सभी कैटेगरी',
      sortDateDesc: 'नया पहले',
      sortDateAsc: 'पुराना पहले',
      sortAmountDesc: 'बड़ी रकम पहले',
      colDate: 'तारीख',
      colDescription: 'विवरण',
      colCategory: 'कैटेगरी',
      colDebit: 'डेबिट',
      colCredit: 'क्रेडिट',
      colBalance: 'बैलेंस',
      balanceJump: 'बैलेंस अंतर',
      sipTag: 'बचत में गिना गया',
      recurringTag: 'हर महीने',
      emptyFilter: 'इस खोज या फ़िल्टर से कोई एंट्री नहीं मिली।',
      showingCount: (shown, total) => `${total} में से ${shown} दिख रहे हैं`,
      resetCategories: 'बदलाव रीसेट करें',
    },
    plan: {
      title: 'गोल प्लानर',
      subtitle: 'अपना लक्ष्य और महीने डालें। हम इसे आपकी असली बची हुई रकम से मिलाकर बताते हैं।',
      presetsLabel: 'आम लक्ष्य',
      presets: ['इमरजेंसी फंड', 'नया लैपटॉप', 'गोवा ट्रिप', 'बाइक डाउन पेमेंट'],
      goalNameLabel: 'लक्ष्य का नाम',
      goalNamePlaceholder: 'जैसे: इमरजेंसी फंड',
      goalAmountLabel: 'कितने रुपये चाहिए (₹)',
      monthsLabel: 'कितने महीने',
      incomeOverrideToggle: 'अलग मासिक सैलरी डालें',
      incomeMissingTitle: 'इस PDF में सैलरी की एंट्री नहीं मिली',
      incomeMissingHint: 'अपनी मासिक इन-हैंड सैलरी डालें ताकि हम बता सकें कि यह लक्ष्य आसान है या नहीं।',
      incomeOverrideLabel: 'मासिक इन-हैंड सैलरी (₹)',
      incomeOverridePlaceholder: 'जैसे: 45000',
      monthlyNeeded: 'हर महीने बचानी होगी',
      ofIncome: (pct) => `मासिक आमदनी का ${pct}`,
      leftoverCash: 'हर महीने बची रकम',
      afterGoalBuffer: 'गोल के बाद बचेगा',
      shortfallLabel: 'हर महीने कम पड़ेंगे',
      verdicts: {
        realistic: 'आसानी से संभव है',
        tight: 'थोड़ा टाइट — हल्की कटौती चाहिए',
        stretch: 'काफ़ी बड़ा लक्ष्य',
        needs_income: 'जाँचने के लिए सैलरी डालें',
      },
      verdictBody: {
        realistic: (buffer, sip) =>
          `यह आपकी अभी की बची रकम में आराम से आ जाएगा। आपकी ${sip}/महीना SIP चलते हुए भी लगभग ${buffer}/महीना बचेंगे।`,
        tight: (gap, cut, foodSave, subSave) =>
          `हर महीने ${gap} कम पड़ रहे हैं। छोटे खर्च कम करके लगभग ${cut}/महीना बच सकते हैं (फूड डिलीवरी से ${foodSave} और सब्सक्रिप्शन से ${subSave})।`,
        stretch: (gap, cut, hasCut) =>
          hasCut
            ? `हर महीने ${gap} कम पड़ रहे हैं। छोटे खर्च से लगभग ${cut}/महीना बचाने के बाद भी इसमें थोड़ा ज़्यादा समय या छोटा लक्ष्य बेहतर रहेगा।`
            : `अभी की बची रकम के हिसाब से हर महीने ${gap} कम पड़ रहे हैं। कुछ महीने बढ़ाने से यह लक्ष्य आसान हो जाएगा।`,
        needs_income:
          'हमने हर महीने की ज़रूरी बचत निकाल दी है, लेकिन PDF में सैलरी क्रेडिट नहीं था। सही जाँच के लिए बाईं तरफ़ अपनी मासिक सैलरी डालें।',
      },
      suggestedTimeline: (m) => `आरामदायक समय (बिना कटौती): ${m} महीने`,
      suggestedWithCuts: (m) => `हल्की कटौती के साथ: ${m} महीने`,
      useMonths: (m) => `${m} महीने चुनें`,
      askCoachAboutGoal: 'इस गोल पर कोच से पूछें',
      enterValues: 'प्लान देखने के लिए लक्ष्य की रकम और महीने डालें।',
    },
    goalPlan: {
      monthlySavingLabel: 'मासिक बचत',
      toReachInMonths: (months) =>
        months === 1 ? '1 महीने में लक्ष्य पाने के लिए' : `${months} महीनों में लक्ष्य पाने के लिए`,
      ringAriaLabel: (pct) => `आपकी असली मासिक बचत इस लक्ष्य का ${pct}% पूरा करती है`,
      ringEmptyAriaLabel: 'आकलन देखने के लिए लक्ष्य की रकम डालें',
      verdictAriaLabel: 'लक्ष्य की व्यवहार्यता',
      steps: {
        comfortable: 'आसान',
        stretch: 'थोड़ा खिंचाव',
        too_tight: 'बहुत टाइट',
      },
      explanation: {
        comfortable: (savings, buffer) =>
          `यह आपकी ${savings}/महीना औसत बचत में आराम से आ जाता है और लगभग ${buffer}/महीना बच जाते हैं।`,
        stretchTightBuffer: (savings, usedPct, buffer) =>
          `इसमें आपकी ${savings}/महीना औसत बचत का ${usedPct}% लगेगा और केवल ${buffer}/महीना बचेंगे।`,
        stretchShortfall: (shortfall, savings) =>
          `यह आपकी ${savings}/महीना औसत बचत से ${shortfall}/महीना ज़्यादा है, हल्की कटौती या थोड़े और महीने मदद करेंगे।`,
        tooTightNeedsIncome:
          'इस स्टेटमेंट में कोई आमदनी नहीं मिली, जाँचने के लिए नीचे अपनी मासिक सैलरी डालें।',
        tooTightNoSavings: (deficit) =>
          `इस स्टेटमेंट में खर्च आमदनी से ${deficit}/महीना ज़्यादा रहा, इसलिए अभी मासिक बचत नहीं है।`,
        tooTightShortfall: (shortfall, savings) =>
          `यह आपकी ${savings}/महीना औसत बचत से ${shortfall}/महीना ज़्यादा है, ज़्यादा समय या छोटा लक्ष्य बेहतर रहेगा।`,
      },
      goalAmountShort: 'लक्ष्य राशि',
      monthsShort: 'महीने',
      planMyGoal: 'गोल प्लान करें',
      chartTitle: 'महीने-दर-महीने बचत',
      goalPill: (amount) => `लक्ष्य: ${amount}`,
      chartAriaLabel: (goalAmount, months) =>
        `${months} महीनों में ${goalAmount} तक पहुँचने वाली कुल मासिक बचत का चार्ट`,
      monthTick: (month) => `M${month}`,
      howToGetThere: 'यहाँ तक कैसे पहुँचें',
      perMonthBadge: (amount) => `+${amount}/माह`,
      cardFoodDesc: (total, count) =>
        `फूड डिलीवरी खर्च आधा करें (${count} ऑर्डर पर ${total}/माह)`,
      cardSubDesc: (serviceCount) =>
        serviceCount === 1
          ? 'इस स्टेटमेंट में आपका 1 नियमित सब्सक्रिप्शन'
          : `इस स्टेटमेंट में ${serviceCount} सब्सक्रिप्शन का कुल खर्च`,
      cardLeftoverDesc: (hasSips) =>
        hasSips
          ? 'खर्च और SIP के बाद बची औसत मासिक रकम'
          : 'खर्च के बाद बची औसत मासिक रकम',
      askCoach: 'कोच से पूछें',
    },
    coach: {
      title: 'PaisaPilot कोच',
      subtitle: 'आसान शब्दों में पूछें। कभी भी भाषा बदलें।',
      disclaimer: 'सिर्फ़ आपके नंबर समझाता है · किसी खास निवेश प्रोडक्ट की सलाह नहीं देता',
      starterLabel: 'यह पूछ सकते हैं',
      starters: [
        'इस महीने मेरा हिसाब कैसा रहा?',
        'मैं बिना ज़्यादा परेशान हुए कहाँ बचत कर सकता हूँ?',
        'क्या मेरा गोल प्लान सही है?',
        'मेरी SIP और कुल बचत कैसी है?',
      ],
      inputPlaceholder: 'खर्च, फूड डिलीवरी, SIP या गोल के बारे में पूछें...',
      send: 'भेजें',
      thinking: 'सोच रहा हूँ...',
      userModeLabel: 'यह किसके लिए है?',
      userModes: {
        single_salaried: 'अकेले नौकरीपेशा',
        couple: 'कपल',
        family: 'परिवार',
        freelancer: 'फ़्रीलांसर',
        business: 'बिज़नेस',
      },
      sharedTitle: 'कोच को भेजे गए नंबर',
      sharedNote: 'सिर्फ़ ये कुल आँकड़े भेजे जाते हैं — आपका PDF, अकाउंट नंबर या पूरी लाइनें कभी नहीं।',
      sharedItems: {
        userMode: 'मोड',
        income: 'पैसा आया',
        spending: 'खर्च',
        sips: 'SIP',
        foodDelivery: 'फूड डिलीवरी',
        subscriptions: 'सब्सक्रिप्शन',
        balanceCheck: 'बैलेंस मिलान',
        activeGoal: 'गोल प्लान',
      },
      clearChat: 'चैट साफ़ करें',
      retry: 'फिर से कोशिश करें',
    },
    errorBoundary: {
      title: 'इस पेज को दिखाने में दिक्कत आई',
      description: 'आपका डेटा सिर्फ़ इसी पेज की मेमोरी में है। जारी रखने के लिए यह व्यू फिर से लोड करें।',
      reload: 'व्यू फिर से लोड करें',
    },
    categories: {
      income: 'सैलरी और आमदनी',
      savings_sip: 'SIP और बचत',
      housing: 'किराया और घर',
      food_delivery: 'फूड डिलीवरी',
      groceries: 'राशन और किराना',
      dining: 'बाहर खाना और चाय',
      subscriptions: 'सब्सक्रिप्शन',
      transport: 'आना-जाना',
      bills: 'फ़ोन और बिल',
      shopping: 'शॉपिंग',
      health: 'सेहत और दवा',
      cash: 'नकद और ATM',
      other: 'अन्य और ट्रांसफ़र',
    },
    errors: {
      quota_exceeded:
        'फ़्री-टियर AI कोटा या रेट लिमिट पूरी हो गई है। कृपया एक मिनट रुककर फिर कोशिश करें। ज़्यादा लिमिट के लिए Settings > Secrets में बिलिंग वाली API की चुन सकते हैं।',
      service_unavailable:
        'ज़्यादा ट्रैफ़िक के कारण AI सेवा अभी व्यस्त है। हमने अपने आप दोबारा कोशिश की, लेकिन सेवा अभी उपलब्ध नहीं है। कृपया एक मिनट बाद फिर प्रयास करें।',
      timeout:
        'AI सेवा से जवाब आने में ज़्यादा समय लग गया। कृपया थोड़ी देर बाद फिर कोशिश करें।',
      upstream_error:
        'आपका PDF पढ़ते समय AI सेवा में अस्थायी दिक्कत आ गई। कृपया थोड़ी देर बाद फिर कोशिश करें।',
      api_key_missing:
        'सर्वर पर अभी API की सेट नहीं है। कृपया Settings > Secrets में API की जोड़ें।',
      api_key_invalid:
        'API की की पुष्टि नहीं हो सकी। कृपया Settings > Secrets में अपनी की जाँचें।',
      model_unavailable:
        'फ़्री-टियर AI रीडर अभी अस्थायी रूप से उपलब्ध नहीं है। कृपया थोड़ी देर बाद फिर कोशिश करें।',
      pdf_unreadable:
        'यह PDF पढ़ा नहीं जा सका। अगर इसमें पासवर्ड है या स्कैन साफ़ नहीं है, तो इसे अनलॉक करें या नया स्टेटमेंट PDF डाउनलोड करें।',
      pdf_empty_text:
        'इस PDF में पढ़ने लायक टेक्स्ट नहीं मिला। सुनिश्चित करें कि फाइल खाली या पासवर्ड-लॉक नहीं है।',
      pdf_no_transactions:
        'इस PDF में कोई लेन-देन नहीं मिला। अगर फाइल पासवर्ड से बंद है, तो पहले अनलॉक करके फिर अपलोड करें।',
      pdf_invalid_type: 'सिर्फ़ PDF चलेगा। कृपया .pdf बैंक या UPI स्टेटमेंट चुनें।',
      pdf_invalid_file:
        'यह फाइल सही PDF नहीं लग रही। कृपया असली बैंक या UPI स्टेटमेंट PDF अपलोड करें।',
      pdf_empty_file: 'यह PDF फाइल खाली है। कृपया सही स्टेटमेंट PDF चुनें।',
      pdf_too_large: 'फाइल 10 MB से बड़ी है। कृपया छोटा PDF अपलोड करें।',
      coach_empty_reply: 'PaisaPilot कोच से खाली जवाब आया। कृपया अपना सवाल दोबारा पूछें।',
      network_error: 'सर्वर से संपर्क नहीं हो सका। कृपया अपना इंटरनेट जाँचें और फिर कोशिश करें।',
      invalid_request: 'यह अनुरोध पूरा नहीं हो सका। कृपया फिर कोशिश करें।',
      server_error: 'अनुरोध प्रोसेस करते समय सर्वर में दिक्कत आई। कृपया फिर कोशिश करें।',
      coachTimeout: 'PaisaPilot कोच को जवाब देने में ज़्यादा समय लग गया। कृपया दोबारा पूछें।',
      coachUpstream:
        'PaisaPilot कोच में अस्थायी दिक्कत आ गई। कृपया थोड़ी देर बाद दोबारा पूछें।',
      dismiss: 'बंद करें',
    },
  },

  mr: {
    brand: 'PaisaPilot',
    nav: {
      howItWorks: 'कसे काम करते',
      privacy: 'गोपनीयता',
      overview: 'आढावा',
      leaks: 'छोटे खर्च',
      transactions: 'व्यवहार',
      plan: 'गोल प्लॅन',
      coach: 'कोच',
      uploadPdf: 'PDF अपलोड करा',
      newPdf: 'नवीन PDF',
      clearData: 'डेटा काढा',
      clearSession: 'सत्र साफ करा',
    },
    landing: {
      headline: 'तुमचा पगार नेमका कुठे जातो ते पहा.',
      subtitle:
        'तुमचे बँक किंवा UPI स्टेटमेंट PDF अपलोड करा. PaisaPilot SIP ला बचत मानतो, फूड डिलिव्हरी आणि सबस्क्रिप्शन खर्च शोधतो, सर्व बेरीज कोडमध्ये तपासतो आणि सोप्या इंग्रजी, हिंदी किंवा मराठीत समजावतो.',
      stepsLine: '1. PDF अपलोड करा  ·  2. हिशोब आणि खर्च पहा  ·  3. ध्येय ठरवा आणि कोचला विचारा',
      dropTitle: 'बँक किंवा UPI चे PDF येथे टाका',
      dropSubtitle: 'फक्त PDF · कमाल 10 MB · पासवर्ड असलेली फाईल आधी अनलॉक करा',
      chooseFile: 'PDF फाईल निवडा',
      demoMode: 'डेमो मोड (जतन केलेला नमुना डेटा)',
      demoModeNote: '3 महिन्यांचे काल्पनिक स्टेटमेंट लगेच उघडते — AI कॉलशिवाय.',
      trySample: 'नमुना PDF वापरून पहा',
      sampleNote: 'एक चाचणी नोव्हेंबर स्टेटमेंट PDF त्याच खासगी रीडरमधून वाचले जाते.',
      privacyLine: 'काहीही सेव्ह किंवा लॉग होत नाही. पान बंद करताच माहिती निघून जाते.',
      readingTitle: 'तुमचे PDF स्टेटमेंट वाचले जात आहे',
      readingSubtitle: 'एका महिन्याच्या स्टेटमेंटला सहसा 15 ते 35 सेकंद लागतात.',
      readingStep1: 'तारीख, तपशील, डेबिट, क्रेडिट आणि शिल्लक काढली जात आहे',
      readingStep2: 'सर्व बेरीज कोडमध्ये मोजून क्लोजिंग बॅलन्सशी तपासली जात आहे',
      readingStep3: 'SIP बचतीत वेगळे करून फूड डिलिव्हरी व सबस्क्रिप्शन शोधले जात आहेत',
      tryAgain: 'पुन्हा प्रयत्न करा',
      tryAnother: 'दुसरे PDF निवडा',
      backToUpload: 'मागे जा',
      onlyPdfError: 'फक्त PDF चालेल. कृपया .pdf बँक किंवा UPI स्टेटमेंट निवडा.',
      tooLargeError: 'फाईल 15 MB पेक्षा मोठी आहे. कृपया छोटे PDF अपलोड करा.',
      howTitle: 'हे कसे काम करते',
      how1Title: '01. फक्त PDF अपलोड करा',
      how1Body:
        'भारतीय बँका आणि UPI अ‍ॅप्सच्या अनलॉक PDF स्टेटमेंटवर चालते. बँक लॉगिन किंवा क्लाउड खात्याची गरज नाही.',
      how2Title: '02. प्रत्येक रुपयाचा हिशोब कोडमध्ये',
      how2Body:
        'AI प्रत्येक ओळ वाचतो. सर्व बेरीज आमचा कोड करतो, SIP बचतीत मोजतो आणि क्लोजिंग बॅलन्स तपासतो.',
      how3Title: '03. सोप्या भाषेत कोच',
      how3Body:
        'बचतीचे ध्येय तपासा आणि इंग्रजी, हिंदी किंवा मराठीत प्रश्न विचारा. कोणत्याही प्रोडक्टची विक्री नाही.',
      privacyTitle: 'गोपनीयता आधी',
      privacy1Title: 'काहीही सेव्ह नाही',
      privacy1Body: 'तुमचे PDF कधीही डिस्क, डेटाबेस किंवा ब्राउझर स्टोरेजमध्ये ठेवले जात नाही.',
      privacy2Title: 'काहीही लॉग नाही',
      privacy2Body: 'स्टेटमेंट, व्यवहाराच्या ओळी किंवा चॅट प्रश्न सर्व्हरवर लॉग होत नाहीत.',
      privacy3Title: 'प्रोडक्ट सल्ला नाही',
      privacy3Body: 'कोच फक्त तुमचे आकडे समजावतो — कोणत्याही विशिष्ट फंड, शेअर किंवा अ‍ॅपची शिफारस करत नाही.',
      footerNote: 'PaisaPilot · वैयक्तिक बजेट आणि माहितीसाठी, गुंतवणूक सल्ला नाही.',
    },
    workspace: {
      sampleLabel: 'नमुना फाईल',
      demoBadge: 'डेमो डेटा',
      entries: (n) => `${n} नोंदी`,
      months: (n) => (n === 1 ? '1 महिना' : `${n} महिने`),
      moneyIn: 'पैसे आले',
      spent: 'खर्च झाले',
      spentHint: 'SIP वगळून',
      sipsAndSavings: 'SIP आणि बचत',
      sipsHint: (sip, surplus) => `${sip} SIP · ${surplus} खात्यात शिल्लक`,
      closingBalance: 'क्लोजिंग बॅलन्स',
      savingsRate: (pct) => `उत्पन्नाच्या ${pct}`,
      whereMoneyWent: 'पैसे कुठे खर्च झाले',
      whereMoneyWentSub: 'कोणत्याही प्रकारावर क्लिक करून नोंदी पहा किंवा बदला.',
      sipsSeparateLabel: 'SIP आणि बचत (खर्च नाही)',
      sipsSeparateNote: 'हे वर तुमच्या एकूण बचतीत मोजले आहे.',
      noSpending: 'या स्टेटमेंटमध्ये कोणताही डेबिट खर्च सापडला नाही.',
      watchOuts: 'लक्ष देण्यासारख्या गोष्टी',
      seeAllLeaks: 'सर्व खर्च पहा',
      foodDelivery: 'फूड डिलिव्हरी',
      subscriptions: 'सबस्क्रिप्शन',
      orders: (n) => `${n} ऑर्डर`,
      avgOrder: (amt) => `सरासरी ${amt}`,
      perMonth: '/महिना',
      perYear: '/वर्ष',
      balanceCheck: 'बॅलन्स तपासणी',
      openingBalance: 'ओपनिंग बॅलन्स',
      inferredLabel: 'पहिल्या ओळीवरून',
      plusMoneyIn: 'अधिक: पैसे आले',
      minusMoneyOut: 'वजा: एकूण पैसे गेले',
      expectedClosing: 'अपेक्षित क्लोजिंग',
      printedClosing: 'PDF मधील क्लोजिंग',
      difference: 'फरक',
      balanceMatched: 'क्लोजिंग बॅलन्स अचूक जुळला',
      balanceMismatch: (diff) => `${diff} चा फरक`,
      balanceMismatchHint:
        'पेज ब्रेकजवळची एखादी नोंद सुटलेली असू शकते. कृपया व्यवहार टॅब तपासा.',
      balanceUnavailable: 'PDF मध्ये क्लोजिंग बॅलन्स नाही',
      balanceUnavailableHint:
        'काही UPI स्टेटमेंटमध्ये बँक शिल्लक छापलेली नसते. खालील सर्व बेरीज दिलेल्या नोंदींवरून अचूक आहेत.',
      rowJumpWarning: (n) => `${n} नोंदीत शिलकेचा फरक दिसला.`,
      askStripTitle: 'या आकड्यांबद्दल काही विचारायचे आहे का?',
      askStripPlaceholder: 'उदा. या महिन्यात माझा हिशोब कसा राहिला?',
      askStripButton: 'कोचला विचारा',
    },
    overview: {
      savedThisPeriod: 'या कालावधीतील बचत',
      rateBadge: (pct) => `${pct} दर`,
      savedOfIncome: (saved, income) => `मिळालेल्या ${income} पैकी ${saved} बचत झाली.`,
      shortfallHint: (amount) => `खर्च उत्पन्नापेक्षा ${amount} जास्त झाला.`,
      noIncomeHint: 'या स्टेटमेंटमध्ये पैसे आल्याची कोणतीही नोंद सापडली नाही.',
      moneyFlowHeading: 'पैशांचा ओघ',
      moneyOut: 'पैसे गेले',
      excludesSipsAmount: (sipAmount) => `${sipAmount} SIP वगळून`,
      spendingHeading: 'वर्गवारीनुसार खर्च',
      totalLabel: (amount) => `एकूण ${amount}`,
      servicesCount: (n) => (n === 1 ? '1 सेवा' : `${n} सेवा`),
      waysToSaveHeading: 'बचतीचे मार्ग',
      waysToSaveEmpty: 'या स्टेटमेंटमध्ये कोणताही वारंवार होणारा अतिरिक्त खर्च वेगळा दिसला नाही.',
      savePerMonth: (amount) => `+${amount}/महिना`,
      saveAmountShort: (amount) => `+${amount}`,
      tipFoodTitle: 'फूड डिलिव्हरी ऑर्डर निम्म्यावर आणा',
      tipFoodDesc: (count, total, avg, months) =>
        months > 1
          ? `${months} महिन्यांत ${count} ऑर्डरवर एकूण ${total} खर्च झाले (सरासरी ${avg}). निम्मे ऑर्डर कमी केल्यास दरमहा एवढी बचत होईल.`
          : `${count} ऑर्डरवर एकूण ${total} खर्च झाले (सरासरी ${avg}). हे निम्मे केल्यास दरमहा एवढी बचत होईल.`,
      tipSubTitle: (merchant) => `${merchant} चा आढावा घ्या`,
      tipSubDesc: (serviceCount, subMonthlyTotal, yearly) =>
        serviceCount === 1
          ? `तुमच्या स्टेटमेंटमधील नियमित शुल्क (${yearly}/वर्ष वेगाने). हे थांबवल्यास दरमहा एवढी बचत होईल.`
          : `${serviceCount} सबस्क्रिप्शन (एकूण ${subMonthlyTotal}/महिना) पैकी एक. हे थांबवल्यास दरमहा एवढी बचत होईल.`,
      tipCategoryTitle: (categoryName) => `${categoryName} मध्ये 25% कपात करा`,
      tipCategoryDesc: (count, total, months) =>
        months > 1
          ? `${months} महिन्यांत ${count} नोंदींवर एकूण ${total} खर्च झाले. एक चतुर्थांश कमी केल्यास दरमहा एवढी बचत होईल.`
          : `${count} नोंदींवर एकूण ${total} खर्च झाले. एक चतुर्थांश कमी केल्यास दरमहा एवढी बचत होईल.`,
      showBalanceDetails: 'बॅलन्स तपासणी पहा',
      hideBalanceDetails: 'बॅलन्स तपासणी लपवा',
      askCoach: 'कोचला विचारा',
    },
    leaks: {
      title: 'वाढणारे छोटे खर्च',
      subtitle: 'वारंवार होणारे छोटे खर्च हळूहळू वाढतात. फूड डिलिव्हरी आणि सबस्क्रिप्शनचा हिशोब पहा.',
      foodTitle: 'फूड डिलिव्हरी',
      foodCutTip: (save) => `निम्म्या ऑर्डर कमी केल्यास महिन्याला सुमारे ${save} वाचतील.`,
      foodEmpty: 'या स्टेटमेंटमध्ये फूड डिलिव्हरीची कोणतीही ऑर्डर नाही.',
      subsTitle: 'सबस्क्रिप्शन आणि मेंबरशिप',
      subsEmpty: 'या स्टेटमेंटमध्ये कोणतेही सबस्क्रिप्शन सापडले नाही.',
      subsSipNote: 'येथे फक्त दरमहा कटणारे ऑटो-पे मर्चंट मोजले जातात. SIP बचतीत आणि ATM पैसे काढणे रोख आणि ATM मध्ये राहते.',
      periodTotal: (total, months, entries) => `${months} महिन्यांत ${total} (${entries} नोंदी)`,
      yearlyPace: (amt) => `या वेगाने: ${amt}/वर्ष`,
      times: (n) => `${n} वेळा`,
      severity: {
        high: 'जास्त खर्च',
        watch: 'लक्ष ठेवा',
        ok: 'नियंत्रणात',
      },
    },
    transactions: {
      title: 'सर्व व्यवहार',
      subtitle: 'एखादी SIP किंवा नोंद चुकीच्या प्रकारात असल्यास बदला. सर्व बेरीज लगेच अपडेट होईल.',
      searchPlaceholder: 'नाव किंवा टीप शोधा...',
      allCategories: 'सर्व प्रकार',
      sortDateDesc: 'नवीन आधी',
      sortDateAsc: 'जुने आधी',
      sortAmountDesc: 'मोठी रक्कम आधी',
      colDate: 'तारीख',
      colDescription: 'तपशील',
      colCategory: 'प्रकार',
      colDebit: 'डेबिट',
      colCredit: 'क्रेडिट',
      colBalance: 'शिल्लक',
      balanceJump: 'शिल्लक फरक',
      sipTag: 'बचतीत मोजले',
      recurringTag: 'दरमहा',
      emptyFilter: 'या शोधाशी किंवा फिल्टरशी कोणतीही नोंद जुळली नाही.',
      showingCount: (shown, total) => `${total} पैकी ${shown} दिसत आहेत`,
      resetCategories: 'बदल पूर्ववत करा',
    },
    plan: {
      title: 'गोल प्लॅनर',
      subtitle: 'तुमचे ध्येय आणि महिने टाका. आम्ही ते तुमच्या खऱ्या उरलेल्या पैशांशी जोडून पाहतो.',
      presetsLabel: 'सोपी उदाहरणे',
      presets: ['इमर्जन्सी फंड', 'नवीन लॅपटॉप', 'गोवा ट्रिप', 'बाईक डाऊन पेमेंट'],
      goalNameLabel: 'ध्येयाचे नाव',
      goalNamePlaceholder: 'उदा. इमर्जन्सी फंड',
      goalAmountLabel: 'किती रुपये हवेत (₹)',
      monthsLabel: 'किती महिने',
      incomeOverrideToggle: 'वेगळा मासिक पगार टाका',
      incomeMissingTitle: 'या PDF मध्ये पगाराची नोंद सापडली नाही',
      incomeMissingHint: 'तुमचा मासिक इन-हँड पगार टाका म्हणजे हे ध्येय शक्य आहे का ते कळेल.',
      incomeOverrideLabel: 'मासिक इन-हँड पगार (₹)',
      incomeOverridePlaceholder: 'उदा. 45000',
      monthlyNeeded: 'दरमहा लागणारी बचत',
      ofIncome: (pct) => `मासिक उत्पन्नाच्या ${pct}`,
      leftoverCash: 'दरमहा उरलेली रक्कम',
      afterGoalBuffer: 'ध्येयानंतर शिल्लक',
      shortfallLabel: 'दरमहा कमी पडतील',
      verdicts: {
        realistic: 'सहज शक्य आहे',
        tight: 'थोडे घट्ट — लहान कपात हवी',
        stretch: 'मोठे ध्येय',
        needs_income: 'तपासण्यासाठी पगार टाका',
      },
      verdictBody: {
        realistic: (buffer, sip) =>
          `हे तुमच्या सध्याच्या उरलेल्या पैशांत सहज बसते. तुमची ${sip}/महिना SIP सुरू ठेवूनही सुमारे ${buffer}/महिना उरतील.`,
        tight: (gap, cut, foodSave, subSave) =>
          `दरमहा ${gap} कमी पडत आहेत. छोटे खर्च कमी केल्यास सुमारे ${cut}/महिना वाचतील (फूड डिलिव्हरीतून ${foodSave} आणि सबस्क्रिप्शनमधून ${subSave}).`,
        stretch: (gap, cut, hasCut) =>
          hasCut
            ? `दरमहा ${gap} कमी पडत आहेत. छोट्या खर्चातून सुमारे ${cut}/महिना वाचवूनही यासाठी जास्त वेळ किंवा लहान ध्येय बरे राहील.`
            : `सध्याच्या उरलेल्या रकमेनुसार दरमहा ${gap} कमी पडत आहेत. काही महिने वाढवल्यास हे ध्येय सोपे होईल.`,
        needs_income:
          'दरमहा लागणारी बचत मोजली आहे, पण PDF मध्ये पगार क्रेडिट नव्हता. अचूक तपासणीसाठी डावीकडे तुमचा मासिक पगार टाका.',
      },
      suggestedTimeline: (m) => `आरामशीर वेग (कपात न करता): ${m} महिने`,
      suggestedWithCuts: (m) => `थोड्या कपातीसह: ${m} महिने`,
      useMonths: (m) => `${m} महिने घ्या`,
      askCoachAboutGoal: 'या ध्येयाबद्दल कोचला विचारा',
      enterValues: 'प्लॅन पाहण्यासाठी रक्कम आणि महिने टाका.',
    },
    goalPlan: {
      monthlySavingLabel: 'मासिक बचत',
      toReachInMonths: (months) =>
        months === 1 ? '1 महिन्यात ध्येय गाठण्यासाठी' : `${months} महिन्यांत ध्येय गाठण्यासाठी`,
      ringAriaLabel: (pct) => `तुमची खरी मासिक बचत या ध्येयाचा ${pct}% भाग पूर्ण करते`,
      ringEmptyAriaLabel: 'अंदाज पाहण्यासाठी ध्येयाची रक्कम टाका',
      verdictAriaLabel: 'ध्येयाची शक्यता',
      steps: {
        comfortable: 'सोपे',
        stretch: 'थोडे कठीण',
        too_tight: 'खूप घट्ट',
      },
      explanation: {
        comfortable: (savings, buffer) =>
          `हे तुमच्या ${savings}/महिना सरासरी बचतीत सहज बसते आणि सुमारे ${buffer}/महिना शिल्लक राहतात.`,
        stretchTightBuffer: (savings, usedPct, buffer) =>
          `यासाठी तुमच्या ${savings}/महिना सरासरी बचतीचा ${usedPct}% भाग लागेल आणि ${buffer}/महिना शिल्लक राहतील.`,
        stretchShortfall: (shortfall, savings) =>
          `हे तुमच्या ${savings}/महिना सरासरी बचतीपेक्षा ${shortfall}/महिना जास्त आहे, थोडी कपात किंवा अधिक महिने मदत करतील.`,
        tooTightNeedsIncome:
          'या स्टेटमेंटमध्ये उत्पन्न सापडले नाही, तपासण्यासाठी खाली तुमचा मासिक पगार टाका.',
        tooTightNoSavings: (deficit) =>
          `या स्टेटमेंटमध्ये खर्च उत्पन्नापेक्षा ${deficit}/महिना जास्त झाला, त्यामुळे सध्या मासिक बचत नाही.`,
        tooTightShortfall: (shortfall, savings) =>
          `हे तुमच्या ${savings}/महिना सरासरी बचतीपेक्षा ${shortfall}/महिना जास्त आहे, जास्त वेळ किंवा लहान ध्येय सोयीचे ठरेल.`,
      },
      goalAmountShort: 'ध्येय रक्कम',
      monthsShort: 'महिने',
      planMyGoal: 'ध्येय आखा',
      chartTitle: 'महिना-दर-महिना बचत',
      goalPill: (amount) => `ध्येय: ${amount}`,
      chartAriaLabel: (goalAmount, months) =>
        `${months} महिन्यांत ${goalAmount} पर्यंत पोहोचणारा एकूण मासिक बचतीचा तक्ता`,
      monthTick: (month) => `M${month}`,
      howToGetThere: 'इथपर्यंत कसे पोहोचायचे',
      perMonthBadge: (amount) => `+${amount}/महिना`,
      cardFoodDesc: (total, count) =>
        `फूड डिलिव्हरी खर्च निम्मा करा (${count} ऑर्डरवर ${total}/महिना)`,
      cardSubDesc: (serviceCount) =>
        serviceCount === 1
          ? 'या स्टेटमेंटमधील तुमचे 1 नियमित सबस्क्रिप्शन'
          : `या स्टेटमेंटमधील ${serviceCount} सबस्क्रिप्शनची एकूण रक्कम`,
      cardLeftoverDesc: (hasSips) =>
        hasSips
          ? 'खर्च आणि SIP नंतर उरलेली सरासरी मासिक रक्कम'
          : 'खर्चानंतर उरलेली सरासरी मासिक रक्कम',
      askCoach: 'कोचला विचारा',
    },
    coach: {
      title: 'PaisaPilot कोच',
      subtitle: 'सोप्या शब्दांत विचारा. कधीही भाषा बदला.',
      disclaimer: 'फक्त तुमचे आकडे समजावतो · विशिष्ट गुंतवणूक प्रोडक्टची शिफारस करत नाही',
      starterLabel: 'हे विचारू शकता',
      starters: [
        'या महिन्यात माझा हिशोब कसा राहिला?',
        'जास्त त्रास न घेता मी कुठे बचत करू शकतो?',
        'माझा गोल प्लॅन शक्य आहे का?',
        'माझी SIP आणि एकूण बचत कशी आहे?',
      ],
      inputPlaceholder: 'खर्च, फूड डिलिव्हरी, SIP किंवा ध्येयाबद्दल विचारा...',
      send: 'पाठवा',
      thinking: 'विचार करत आहे...',
      userModeLabel: 'हे कोणासाठी आहे?',
      userModes: {
        single_salaried: 'एकटे नोकरदार',
        couple: 'जोडपे',
        family: 'कुटुंब',
        freelancer: 'फ्रीलांसर',
        business: 'व्यवसाय',
      },
      sharedTitle: 'कोचसोबत शेअर केलेले आकडे',
      sharedNote: 'फक्त ही एकूण माहिती पाठवली जाते — तुमचे PDF, खाते क्रमांक किंवा पूर्ण ओळी कधीच नाहीत.',
      sharedItems: {
        userMode: 'मोड',
        income: 'पैसे आले',
        spending: 'खर्च',
        sips: 'SIP',
        foodDelivery: 'फूड डिलिव्हरी',
        subscriptions: 'सबस्क्रिप्शन',
        balanceCheck: 'बॅलन्स तपासणी',
        activeGoal: 'गोल प्लॅन',
      },
      clearChat: 'चॅट साफ करा',
      retry: 'पुन्हा प्रयत्न करा',
    },
    errorBoundary: {
      title: 'हे पान दाखवताना अडचण आली',
      description: 'तुमचा डेटा फक्त मेमरीत आहे. पुढे जाण्यासाठी हे व्ह्यू पुन्हा लोड करा.',
      reload: 'व्ह्यू पुन्हा लोड करा',
    },
    categories: {
      income: 'पगार आणि उत्पन्न',
      savings_sip: 'SIP आणि बचत',
      housing: 'भाडे आणि घर',
      food_delivery: 'फूड डिलिव्हरी',
      groceries: 'किराणा आणि भाजीपाला',
      dining: 'बाहेर खाणे आणि चहा',
      subscriptions: 'सबस्क्रिप्शन',
      transport: 'प्रवास',
      bills: 'फोन आणि बिले',
      shopping: 'शॉपिंग',
      health: 'आरोग्य',
      cash: 'रोख आणि ATM',
      other: 'इतर आणि ट्रान्सफर',
    },
    errors: {
      quota_exceeded:
        'फ्री-टियर AI कोटा किंवा रेट लिमिट पूर्ण झाली आहे. कृपया एक मिनिट थांबून पुन्हा प्रयत्न करा. जास्त लिमिटसाठी Settings > Secrets मध्ये बिलिंग असलेली API की निवडू शकता.',
      service_unavailable:
        'जास्त मागणीमुळे AI सेवा सध्या तात्पुरती व्यस्त आहे. आम्ही आपोआप पुन्हा प्रयत्न केला, पण सेवा अद्याप उपलब्ध नाही. कृपया एका मिनिटाने पुन्हा प्रयत्न करा.',
      timeout:
        'AI सेवेकडून प्रतिसाद येण्यास जास्त वेळ लागला. कृपया थोड्या वेळाने पुन्हा प्रयत्न करा.',
      upstream_error:
        'तुमचे PDF वाचताना AI सेवेत तात्पुरती अडचण आली. कृपया थोड्या वेळाने पुन्हा प्रयत्न करा.',
      api_key_missing:
        'सर्व्हरवर अजून API की सेट केलेली नाही. कृपया Settings > Secrets मध्ये API की जोडा.',
      api_key_invalid:
        'API की ची पडताळणी होऊ शकली नाही. कृपया Settings > Secrets मध्ये तुमची की तपासा.',
      model_unavailable:
        'फ्री-टियर AI रीडर सध्या तात्पुरता उपलब्ध नाही. कृपया थोड्या वेळाने पुन्हा प्रयत्न करा.',
      pdf_unreadable:
        'हे PDF वाचता आले नाही. त्याला पासवर्ड असल्यास किंवा स्कॅन अस्पष्ट असल्यास ते अनलॉक करा किंवा नवीन स्टेटमेंट PDF डाउनलोड करा.',
      pdf_empty_text:
        'या PDF मध्ये वाचण्याजोगा मजकूर सापडला नाही. फाईल रिकामी किंवा पासवर्ड-लॉक नाही ना याची खात्री करा.',
      pdf_no_transactions:
        'या PDF मध्ये कोणतेही व्यवहार सापडले नाहीत. फाईल पासवर्डने बंद असल्यास आधी अनलॉक करून पुन्हा अपलोड करा.',
      pdf_invalid_type: 'फक्त PDF चालेल. कृपया .pdf बँक किंवा UPI स्टेटमेंट निवडा.',
      pdf_invalid_file:
        'ही फाईल वैध PDF वाटत नाही. कृपया खरे बँक किंवा UPI स्टेटमेंट PDF अपलोड करा.',
      pdf_empty_file: 'ही PDF फाईल रिकामी आहे. कृपया वैध स्टेटमेंट PDF निवडा.',
      pdf_too_large: 'फाईल 10 MB पेक्षा मोठी आहे. कृपया छोटे PDF अपलोड करा.',
      coach_empty_reply: 'PaisaPilot कोचकडून रिकामा प्रतिसाद आला. कृपया प्रश्न पुन्हा विचारा.',
      network_error: 'सर्व्हरशी संपर्क होऊ शकला नाही. कृपया तुमचे इंटरनेट तपासा आणि पुन्हा प्रयत्न करा.',
      invalid_request: 'ही विनंती पूर्ण करता आली नाही. कृपया पुन्हा प्रयत्न करा.',
      server_error: 'विनंतीवर प्रक्रिया करताना सर्व्हरमध्ये अडचण आली. कृपया पुन्हा प्रयत्न करा.',
      coachTimeout: 'PaisaPilot कोचला उत्तर देण्यास जास्त वेळ लागला. कृपया पुन्हा विचारा.',
      coachUpstream:
        'PaisaPilot कोचमध्ये तात्पुरती अडचण आली. कृपया थोड्या वेळाने पुन्हा विचारा.',
      dismiss: 'बंद करा',
    },
  },
};
