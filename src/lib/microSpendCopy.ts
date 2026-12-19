import type { Language } from '@shared/types';

export interface MicroSpendCopy {
  title: string;
  subtitle: string;
  totalLabel: string;
  countLabel: (n: number) => string;
  dailyAvgLabel: (amt: string) => string;
  annualPaceLabel: (amt: string) => string;
  bucketAuto: string;
  bucketChai: string;
  bucketMisc: string;
  hiddenWalletNote: (amt: string) => string;
  encouragingTip: (dailyAmt: string, annualAmt: string) => string;
  reviewClustersCta: (n: number) => string;
  allSorted: string;
  clusters: {
    stripTitle: string;
    stripSubtitle: string;
    memoryBadge: string;
    recurringPrompt: (payee: string, count: number, total: string, avg: string) => string;
    tagAllAs: string;
    chipChai: string;
    chipAuto: string;
    chipGroceries: string;
    chipOther: string;
    autoClusterTitle: string;
    autoClusterPrompt: (count: number, total: string) => string;
    confirmAllAuto: string;
    reviewList: string;
    hideList: string;
    walletTitle: string;
    walletKinds: {
      upi_lite: string;
      paytm_wallet: string;
      atm_cash: string;
    };
    walletPrompt: (kindLabel: string, amt: string) => string;
    presetBalanced: string;
    presetMostlyAuto: string;
    presetMostlyChai: string;
    splitApplied: string;
    undoSplit: string;
  };
}

export const MICRO_SPEND_COPY: Record<Language, MicroSpendCopy> = {
  en: {
    title: 'Small Spends, Big Picture',
    subtitle: 'Under-₹200 UPI & cash spends — chai, auto rides, snacks, and daily habits.',
    totalLabel: 'Total micro-spends',
    countLabel: (n) => `${n} payments`,
    dailyAvgLabel: (amt) => `${amt}/day`,
    annualPaceLabel: (amt) => `${amt}/year pace`,
    bucketAuto: 'Auto & Commute',
    bucketChai: 'Breakfast & Chai',
    bucketMisc: 'Quick Impulse / Misc',
    hiddenWalletNote: (amt) =>
      `${amt} in UPI Lite / Wallet / ATM cash loads hasn’t been split yet — split it in Transactions to make small spends visible.`,
    encouragingTip: (dailyAmt, annualAmt) =>
      `Small daily payments feel invisible in the moment — trimming just half of ${dailyAmt}/day quietly frees up around ${annualAmt}/year without changing your lifestyle.`,
    reviewClustersCta: (n) => `Sort ${n} smart cluster${n === 1 ? '' : 's'}`,
    allSorted: 'All micro-spend clusters sorted',
    clusters: {
      stripTitle: 'Needs Your Help · Smart Clusters',
      stripSubtitle: 'Tag a whole group in one tap — PaisaPilot remembers it locally for next time.',
      memoryBadge: 'Saved locally',
      recurringPrompt: (payee, count, total, avg) =>
        `Paid ${payee} ${count} times (${total}, avg ${avg}). Tag all as:`,
      tagAllAs: 'Tag all as',
      chipChai: 'Breakfast / Chai',
      chipAuto: 'Auto / Commute',
      chipGroceries: 'Groceries',
      chipOther: 'Other',
      autoClusterTitle: 'Suspected Auto-Rickshaw Rides',
      autoClusterPrompt: (count, total) =>
        `Found ${count} small one-time UPI payments (₹30–₹180) to different people totaling ${total}. Are these mostly Auto / Commute rides?`,
      confirmAllAuto: 'Confirm All as Auto',
      reviewList: 'Review List',
      hideList: 'Hide List',
      walletTitle: 'UPI Lite / Cash Split Helper',
      walletKinds: {
        upi_lite: 'UPI Lite top-up',
        paytm_wallet: 'Wallet load',
        atm_cash: 'ATM cash withdrawal',
      },
      walletPrompt: (kindLabel, amt) =>
        `${kindLabel} of ${amt} — split where this lump sum usually goes in two taps:`,
      presetBalanced: '50% Auto · 30% Chai · 20% Misc',
      presetMostlyAuto: '70% Auto · 15% Chai · 15% Misc',
      presetMostlyChai: '25% Auto · 55% Chai · 20% Misc',
      splitApplied: 'Split applied to micro-spend analytics',
      undoSplit: 'Undo',
    },
  },
  hi: {
    title: 'छोटे खर्च, बड़ी तस्वीर',
    subtitle: '₹200 से कम के UPI और कैश खर्च — चाय, ऑटो, नाश्ता और रोज़ाना की आदतें।',
    totalLabel: 'कुल छोटे खर्च',
    countLabel: (n) => `${n} भुगतान`,
    dailyAvgLabel: (amt) => `${amt}/दिन`,
    annualPaceLabel: (amt) => `${amt}/साल अनुमान`,
    bucketAuto: 'ऑटो और आना-जाना',
    bucketChai: 'नाश्ता और चाय',
    bucketMisc: 'अन्य छोटे खर्च',
    hiddenWalletNote: (amt) =>
      `${amt} UPI Lite / वॉलेट / ATM कैश अभी अलग नहीं किए गए हैं — इन्हें ट्रांज़ैक्शन टैब में आसानी से बाँटें।`,
    encouragingTip: (dailyAmt, annualAmt) =>
      `रोज़ के छोटे पेमेंट तुरंत महसूस नहीं होते — बस ${dailyAmt}/दिन में से थोड़ा बचाने पर साल के करीब ${annualAmt} आसानी से जुड़ सकते हैं।`,
    reviewClustersCta: (n) => `${n} स्मार्ट ग्रुप टैग करें`,
    allSorted: 'सभी छोटे खर्च ग्रुप सेट हो गए',
    clusters: {
      stripTitle: 'आपकी मदद चाहिए · स्मार्ट ग्रुप',
      stripSubtitle: 'पूरे ग्रुप को एक टैप में टैग करें — PaisaPilot इसे अगली बार के लिए याद रखेगा।',
      memoryBadge: 'लोकली सेव',
      recurringPrompt: (payee, count, total, avg) =>
        `${payee} को ${count} बार भुगतान (${total}, औसत ${avg})। सबको क्या टैग करें:`,
      tagAllAs: 'सबको टैग करें',
      chipChai: 'नाश्ता / चाय',
      chipAuto: 'ऑटो / सफ़र',
      chipGroceries: 'राशन',
      chipOther: 'अन्य',
      autoClusterTitle: 'संभावित ऑटो-रिक्शा राइड्स',
      autoClusterPrompt: (count, total) =>
        `अलग-अलग लोगों को ₹30–₹180 के ${count} छोटे UPI पेमेंट मिले (कुल ${total})। क्या ये ज़्यादातर ऑटो / सफ़र के हैं?`,
      confirmAllAuto: 'सभी को ऑटो मानें',
      reviewList: 'लिस्ट देखें',
      hideList: 'लिस्ट छिपाएँ',
      walletTitle: 'UPI Lite / कैश बाँटने में मदद',
      walletKinds: {
        upi_lite: 'UPI Lite टॉप-अप',
        paytm_wallet: 'वॉलेट लोड',
        atm_cash: 'ATM कैश निकासी',
      },
      walletPrompt: (kindLabel, amt) =>
        `${amt} का ${kindLabel} — यह पैसा आम तौर पर कहाँ खर्च होता है, दो टैप में चुनें:`,
      presetBalanced: '50% ऑटो · 30% चाय · 20% अन्य',
      presetMostlyAuto: '70% ऑटो · 15% चाय · 15% अन्य',
      presetMostlyChai: '25% ऑटो · 55% चाय · 20% अन्य',
      splitApplied: 'छोटे खर्चों के विश्लेषण में जुड़ गया',
      undoSplit: 'वापस लें',
    },
  },
  mr: {
    title: 'लहान खर्च, मोठे चित्र',
    subtitle: '₹200 पेक्षा कमीचे UPI आणि रोख खर्च — चहा, रिक्षा, नाश्ता आणि दैनंदिन सवयी.',
    totalLabel: 'एकूण लहान खर्च',
    countLabel: (n) => `${n} व्यवहार`,
    dailyAvgLabel: (amt) => `${amt}/दिवस`,
    annualPaceLabel: (amt) => `${amt}/वर्ष वेग`,
    bucketAuto: 'रिक्षा आणि प्रवास',
    bucketChai: 'नाश्ता आणि चहा',
    bucketMisc: 'इतर लहान खर्च',
    hiddenWalletNote: (amt) =>
      `${amt} UPI Lite / वॉलेट / ATM रोख अजून विभागलेले नाहीत — व्यवहारांमध्ये जाऊन ते सहज विभागा.`,
    encouragingTip: (dailyAmt, annualAmt) =>
      `दररोजचे लहान पेमेंट तेव्हा जाणवत नाहीत — ${dailyAmt}/दिवस मधून थोडी बचत केली तरी वर्षाला सुमारे ${annualAmt} सहज जमतात.`,
    reviewClustersCta: (n) => `${n} स्मार्ट गट टॅग करा`,
    allSorted: 'सर्व लहान खर्चांचे गट लावले गेले',
    clusters: {
      stripTitle: 'तुमची मदत हवी आहे · स्मार्ट गट',
      stripSubtitle: 'एकाच टॅपमध्ये संपूर्ण गट टॅग करा — PaisaPilot हे पुढच्या वेळी लक्षात ठेवेल.',
      memoryBadge: 'स्थानिक सेव्ह',
      recurringPrompt: (payee, count, total, avg) =>
        `${payee} यांना ${count} वेळा पेमेंट (${total}, सरासरी ${avg}). सर्वांना काय टॅग करायचे:`,
      tagAllAs: 'सर्वांना टॅग करा',
      chipChai: 'नाश्ता / चहा',
      chipAuto: 'रिक्षा / प्रवास',
      chipGroceries: 'किराणा',
      chipOther: 'इतर',
      autoClusterTitle: 'संभाव्य रिक्षा प्रवास',
      autoClusterPrompt: (count, total) =>
        `वेगवेगळ्या व्यक्तींना ₹30–₹180 चे ${count} लहान UPI पेमेंट्स मिळाले (एकूण ${total}). हे बहुतेक रिक्षा / प्रवासाचे आहेत का?`,
      confirmAllAuto: 'सर्व रिक्षा म्हणून पक्के करा',
      reviewList: 'यादी पहा',
      hideList: 'यादी लपवा',
      walletTitle: 'UPI Lite / रोख विभागणी मदतनीस',
      walletKinds: {
        upi_lite: 'UPI Lite टॉप-अप',
        paytm_wallet: 'वॉलेट लोड',
        atm_cash: 'ATM रोख रक्कम',
      },
      walletPrompt: (kindLabel, amt) =>
        `${amt} चे ${kindLabel} — ही रक्कम सहसा कुठे जाते हे दोन टॅपमध्ये विभागा:`,
      presetBalanced: '50% रिक्षा · 30% चहा · 20% इतर',
      presetMostlyAuto: '70% रिक्षा · 15% चहा · 15% इतर',
      presetMostlyChai: '25% रिक्षा · 55% चहा · 20% इतर',
      splitApplied: 'लहान खर्च विश्लेषणात जोडले गेले',
      undoSplit: 'रद्द करा',
    },
  },
};
