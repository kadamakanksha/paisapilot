import {
  SPENDING_CATEGORIES,
  type CategorisedTransaction,
  type CategoryId,
  type CategoryOverrides,
  type CategorySummary,
  type CoachSummaryContext,
  type ExtractedStatement,
  type ExtractedTransaction,
  type GoalInput,
  type GoalPlanResult,
  type GoalVerdict,
  type LeakSeverity,
  type ReconciliationResult,
  type RecurringMerchant,
  type StatementAnalysis,
} from './types.js';

export function toPaise(amount: number): number {
  if (!Number.isFinite(amount)) return 0;
  return Math.round(amount * 100);
}

export function fromPaise(paise: number): number {
  return Math.round(paise) / 100;
}

/**
 * Mask long sequences of digits (account numbers, card numbers, Aadhaar/ref IDs)
 * so sensitive identifiers never persist in displayed labels or summaries.
 */
export function maskSensitiveDigits(text: string): string {
  return text.replace(/\b(\d{4})\d{5,}(\d{2})\b/g, 'XXXX$2').replace(/\b\d{10,}\b/g, 'XXXXXXXX');
}

function titleCase(str: string): string {
  return str
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean)
    .map((word) => {
      if (word.length <= 2 && /^[a-z]+$/.test(word)) return word.toUpperCase();
      return word.charAt(0).toUpperCase() + word.slice(1);
    })
    .join(' ');
}

const KNOWN_MERCHANT_LABELS: Array<[RegExp, string]> = [
  [
    /\b(atw|nwd|eaw|cwdr|cwl|mat|iccw)[\s/:-]|^(atw|nwd|eaw|cwdr|cwl|iccw)\b|\batmcash\b|\bupi[\s/:-]*atm\b|\bnfs[\s/:-]*(cash|wdl|withdr)|\batm[\s/:-]*(cash|wdl|w\/d|withdr|withdrawal|debit|txn|pos|self|\d)?\b(?![\s/:-]*(amc|annual|fee|chg|charge|dep|deposit|cr))/i,
    'ATM Cash Withdrawal',
  ],
  [
    /\b(cash|csh)[\s/:-]*(wdl|w\/d|withdr|withdrawal|dispense|out|self)\b|\bcardless[\s/:-]*cash\b|\bcdm[\s/:-]*(wdl|withdr|cash)\b|\b(self[\s/:-]*(cash|chq|cheque|wdl|withdr)|branch[\s/:-]*cash[\s/:-]*(wdl|withdr)|counter[\s/:-]*cash)\b/i,
    'Cash Withdrawal',
  ],
  [/swiggy[\s._-]*instamart|\binstamart\b/i, 'Swiggy Instamart'],
  [/swiggy[\s._-]*one/i, 'Swiggy One'],
  [/\bswiggy\b/i, 'Swiggy'],
  [/zomato[\s._-]*gold/i, 'Zomato Gold'],
  [/\bzomato\b/i, 'Zomato'],
  [/\bblinkit\b/i, 'Blinkit'],
  [/\bzepto\b/i, 'Zepto'],
  [/\bbigbasket\b|\bbbnow\b/i, 'BigBasket'],
  [/\bdmart\b|\bd-mart\b/i, 'DMart'],
  [/\beatures?\b|\beatsure\b/i, 'EatSure'],
  [/\bbox8\b/i, 'BOX8'],
  [/\bfaasos\b/i, 'Faasos'],
  [/\bbehrouz\b/i, 'Behrouz Biryani'],
  [/\boven\s*story\b/i, 'Oven Story'],
  [/\bdomino'?s\b|\bjubilant\s*food/i, "Domino's"],
  [/\bmcdonald'?s\b|\bmcdelivery\b/i, "McDonald's"],
  [/\bkfc\b/i, 'KFC'],
  [/\bburger\s*king\b/i, 'Burger King'],
  [/\bsubway\b/i, 'Subway'],
  [/\bmagicpin\b/i, 'Magicpin'],
  [/\bstarbucks\b/i, 'Starbucks'],
  [/\bthird\s*wave\b/i, 'Third Wave Coffee'],
  [/\bblue\s*tokai\b/i, 'Blue Tokai'],
  [/\bchai\s*point\b/i, 'Chai Point'],
  [/\bchaayos\b/i, 'Chaayos'],
  [/\bnetflix\b/i, 'Netflix'],
  [/\bspotify\b/i, 'Spotify'],
  [/amazon[\s._-]*prime|prime[\s._-]*video/i, 'Amazon Prime'],
  [/\bamazon\s*fresh\b/i, 'Amazon Fresh'],
  [/\bamazon\b|\bamzn\b/i, 'Amazon'],
  [/\bflipkart\b/i, 'Flipkart'],
  [/\bmyntra\b/i, 'Myntra'],
  [/\bajio\b/i, 'AJIO'],
  [/\bnykaa\b/i, 'Nykaa'],
  [/\bmeesho\b/i, 'Meesho'],
  [/\bzudio\b/i, 'Zudio'],
  [/\bwestside\b/i, 'Westside'],
  [/\bdecathlon\b/i, 'Decathlon'],
  [/\blenskart\b/i, 'Lenskart'],
  [/\bcroma\b/i, 'Croma'],
  [/jio[\s._-]*hotstar|\bhotstar\b|disney\+?\s*hotstar|novi\s*digital/i, 'JioHotstar'],
  [/\bjio[\s._-]*cinema\b/i, 'JioCinema'],
  [/\bjio[\s._-]*saavn\b/i, 'JioSaavn'],
  [/\bsony[\s._-]*liv\b|culver\s*max/i, 'SonyLIV'],
  [/\bzee5\b/i, 'ZEE5'],
  [/youtube[\s*._-]*(premium|music|india)|google[\s*._-]*youtube|\byt[\s._-]*premium\b/i, 'YouTube Premium'],
  [/apple\.com\/bill|apple[\s._-]*(music|one|tv\+?|arcade|services|media|icloud|bill)|\bicloud\+?\b/i, 'Apple Subscription'],
  [/google[\s*._-]*(one|storage|play\s*pass)/i, 'Google One'],
  [/\bchat[\s._-]*gpt\b|\bopen[\s._-]*ai\b/i, 'ChatGPT'],
  [/\bclaude\b|\banthropic\b/i, 'Claude'],
  [/\bperplexity\b/i, 'Perplexity'],
  [/\bcursor\b/i, 'Cursor'],
  [/\bgithub\b/i, 'GitHub'],
  [/\bcanva\b/i, 'Canva'],
  [/\bnotion\b/i, 'Notion'],
  [/\bfigma\b/i, 'Figma'],
  [/\bdropbox\b/i, 'Dropbox'],
  [/\bgrammarly\b/i, 'Grammarly'],
  [/linkedin[\s._-]*premium|\blinkedin\b/i, 'LinkedIn Premium'],
  [/\bcult[\s._-]*fit\b|\bcure[\s._-]*fit\b/i, 'Cult.fit'],
  [/\bfitpass\b/i, 'Fitpass'],
  [/\baudible\b/i, 'Audible'],
  [/\badobe\b/i, 'Adobe'],
  [/microsoft[\s._-]*365/i, 'Microsoft 365'],
  [/\btimes[\s._-]*prime\b/i, 'Times Prime'],
  [/\bet[\s._-]*prime\b/i, 'ET Prime'],
  [/moneycontrol[\s._-]*pro/i, 'Moneycontrol Pro'],
  [/\btruecaller\b/i, 'Truecaller'],
  [/\bcrunchyroll\b/i, 'Crunchyroll'],
  [/\bkuku[\s._-]*fm\b/i, 'Kuku FM'],
  [/\bstorytel\b/i, 'Storytel'],
  [/\bduolingo\b/i, 'Duolingo'],
  [/\bdiscovery\s*\+/i, 'Discovery+'],
  [/lionsgate[\s._-]*play/i, 'Lionsgate Play'],
  [/\bsun[\s._-]*nxt\b/i, 'Sun NXT'],
  [/\bheadspace\b/i, 'Headspace'],
  [/\bcalm\.com\b|\bcalm\s*app\b/i, 'Calm'],
  [/\bnordvpn\b/i, 'NordVPN'],
  [/\b1password\b/i, '1Password'],
  [/\bgroww\b/i, 'Groww'],
  [/zerodha\s*coin|\bcoin\s*zerodha\b|\bzerodha\b/i, 'Zerodha'],
  [/\bkuvera\b/i, 'Kuvera'],
  [/paytm\s*money/i, 'Paytm Money'],
  [/et\s*money|\betmoney\b/i, 'ET Money'],
  [/\bupstox\b/i, 'Upstox'],
  [/\bangel\s*one\b/i, 'Angel One'],
  [/\bindmoney\b/i, 'INDmoney'],
  [/\bsmallcase\b/i, 'smallcase'],
  [/indian\s*clearing\s*corp|\biccl\b|bse\s*star/i, 'ICCL (SIP)'],
  [/\bnse\s*clearing\b|\bnmfi\b/i, 'NSE Clearing (SIP)'],
  [/\bcams\b/i, 'CAMS (Mutual Fund)'],
  [/\bkfintech\b/i, 'KFintech (Mutual Fund)'],
  [/\buber\b/i, 'Uber'],
  [/\bola\b|\bani\s*tech/i, 'Ola'],
  [/\brapido\b/i, 'Rapido'],
  [/\bnamma\s*yatri\b/i, 'Namma Yatri'],
  [/\bblu\s*smart\b|\bblusmart\b/i, 'BluSmart'],
  [/\birctc\b/i, 'IRCTC'],
  [/\bredbus\b/i, 'redBus'],
  [/\bmakemytrip\b|\bmmt\b/i, 'MakeMyTrip'],
  [/\bgoibibo\b/i, 'Goibibo'],
  [/\bindigo\b|\binterglobe\b/i, 'IndiGo'],
  [/\bair\s*india\b/i, 'Air India'],
  [/\bdmrc\b|delhi\s*metro/i, 'Delhi Metro'],
  [/\bbmrcl\b|namma\s*metro/i, 'Namma Metro'],
  [/\bmmrc\b|mumbai\s*metro|pune\s*metro/i, 'Metro'],
  [/\bfastag\b/i, 'FASTag'],
  [/\bjiofiber\b|jio\s*fiber/i, 'JioFiber'],
  [/airtel\s*xstream/i, 'Airtel Xstream'],
  [/\bact\s*fibernet\b|\bact\s*corp/i, 'ACT Fibernet'],
  [/\bjio\b|\breliance\s*jio\b/i, 'Jio'],
  [/\bairtel\b|\bbharti\s*airtel\b/i, 'Airtel'],
  [/\bvodafone\b|\bvi\s*(prepaid|postpaid|bill|recharge)/i, 'Vi'],
  [/\btata\s*play\b/i, 'Tata Play'],
  [/\bbescom\b/i, 'BESCOM Electricity'],
  [/\bmahadiscom\b|\bmsedcl\b/i, 'MSEDCL Electricity'],
  [/\btata\s*power\b/i, 'Tata Power'],
  [/\badani\s*elec/i, 'Adani Electricity'],
  [/\bbses\b/i, 'BSES Electricity'],
  [/\bnobroker\b/i, 'NoBroker'],
  [/\burban\s*company\b|\burbanclap\b/i, 'Urban Company'],
  [/\bcountry\s*delight\b/i, 'Country Delight'],
  [/\blicious\b/i, 'Licious'],
  [/\b1mg\b|tata\s*1mg/i, 'Tata 1mg'],
  [/\bpharmeasy\b/i, 'PharmEasy'],
  [/\bnetmeds\b/i, 'Netmeds'],
  [/\bapollo\s*(pharm|hosp|clinic|24)/i, 'Apollo'],
  [/\bmedplus\b/i, 'MedPlus'],
  [/\bpracto\b/i, 'Practo'],
  [/\bbookmyshow\b/i, 'BookMyShow'],
  [/\bpvr\b|\binox\b/i, 'PVR INOX'],
  [/\bcred\b/i, 'CRED'],
  [/\bpolicybazaar\b/i, 'PolicyBazaar'],
  [/\backo\b/i, 'Acko'],
  [/\blic\b|life\s*insurance/i, 'LIC'],
];

const UPI_NOISE_TOKEN =
  /^(UPI|DR|CR|DB|P2M|P2A|P2P|P2U|REV|INT|INB|MOB|IB|DEBIT|CREDIT|AUTOPAY|AUTO|MANDATE|EMANDATE|SI|ECS|ACH|NACH|BILLPAY|BBPS|PAY|PAYMENT|PAYMENTS|SUB|SUBSCRIPTION|RECURRING|MANDATEEXEC|NA|NULL|XXXXXXXX|AUTO[- ]?PAY|E[- ]?MANDATE|AUTO[- ]?DEBIT|AUTO[- ]?RENEW)$/i;
const IFSC_TOKEN = /^[A-Z]{4}0[A-Z0-9]{6}$/;
const BANK_CODE_TOKEN =
  /^(HDFC|SBIN|ICIC|UTIB|KKBK|YESB|BARB|CNRB|PUNB|IDIB|PYTM|AIRP|FDRL|UBIN|IOBA|BKID|CBIN|INDB|IDFB|MAHB|RATN|SCBL|CITI|HSBC|DBSS|SIBL|KVBL|TMBL|CIUB)$/i;

export function extractMerchantName(rawDescription: string): string {
  const cleaned = maskSensitiveDigits(rawDescription.replace(/\s+/g, ' ').trim());
  if (!cleaned) return 'Transaction';

  for (const [pattern, label] of KNOWN_MERCHANT_LABELS) {
    if (pattern.test(cleaned)) {
      return label;
    }
  }

  // Common Indian UPI formats: UPI/DR/123456/MERCHANT/BANK/handle@upi, UPI/AUTOPAY/123456/MERCHANT, UPI-MERCHANT-...
  if (/^UPI[\s/:-]/i.test(cleaned)) {
    const slashParts = cleaned.includes('/')
      ? cleaned.split('/').map((p) => p.trim()).filter(Boolean)
      : cleaned.split(/[-/]+/).map((p) => p.trim()).filter(Boolean);
    for (const part of slashParts.slice(1)) {
      const normalized = part.replace(/[@._-]+/g, ' ').trim();
      if (!normalized || normalized.length < 2) continue;
      if (part.includes('@')) continue;
      if (/^\d+$/.test(part) || /^X+\d*$/i.test(part)) continue;
      if (IFSC_TOKEN.test(part)) continue;
      if (UPI_NOISE_TOKEN.test(part) || UPI_NOISE_TOKEN.test(normalized)) continue;
      if (BANK_CODE_TOKEN.test(part)) continue;
      return titleCase(normalized.slice(0, 36));
    }
  }

  // Strip banking prefixes like NEFT CR-, IMPS-, ACH D-, NACH-, POS
  const stripped = cleaned
    .replace(/^(NEFT|RTGS|IMPS|ACH\s*[DC]?|NACH|POS|ATM|EBA|MMT|BIL|ECS|SI)[\s/:-]+/i, '')
    .replace(/^(DR|CR|DB|INB|MOB|IB|AUTOPAY|AUTO[- ]?PAY|MANDATE|E[- ]?MANDATE)[\s/:-]+/i, '')
    .replace(/^[A-Z]{4}0[A-Z0-9]{6}[\s/:-]+/, '')
    .replace(/\s*-\s*XXXXXXXX.*$/, '')
    .trim();

  const firstSegment = stripped
    .split(/[/-]/)
    .map((s) => s.trim())
    .find(
      (s) =>
        s.length >= 3 &&
        !/^\d+$/.test(s) &&
        !/^X+\d*$/i.test(s) &&
        !UPI_NOISE_TOKEN.test(s) &&
        !IFSC_TOKEN.test(s)
    );
  const finalName = (firstSegment || stripped || cleaned).slice(0, 36).trim();
  return titleCase(finalName);
}

const SIP_PATTERNS: RegExp[] = [
  /\bsip\b/i,
  /\bmutual\s*fund\b/i,
  /\bmf\s*(sip|purchase|inv|order)\b/i,
  /\b(sbi|hdfc|icici|axis|kotak|nippon|mirae|parag\s*parikh|ppfas|quant|canara|uti|dsp|motilal|tata|aditya\s*birla|bandhan|franklin|edelweiss)\s*(mf|mutual|amc|asset)/i,
  /indian\s*clearing\s*corp|\biccl\b|bse\s*star\s*mf|\bnse\s*clearing\b|\bnmfi\b/i,
  /\bcams\b|\bkfintech\b|\bkarvy\b/i,
  /\bgroww\b/i,
  /zerodha\s*coin|\bcoin\s*by\s*zerodha\b|\bzerodha\s*broking\b/i,
  /\bkuvera\b|paytm\s*money|et\s*money|\betmoney\b|\bscripbox\b|\bsmallcase\b|\bindmoney\b/i,
  /\bupstox\b|\bangel\s*one\b|\bfyers\b|\bdhan\s*hq\b/i,
  /\bppf\b|public\s*provident|\bnps\b|national\s*pension|\bepf\b|\bvpf\b|\bssy\b|sukanya/i,
  /\brecurring\s*deposit\b|\brd\s*(installment|debit|auto|a\/c|account)\b/i,
  /\bfixed\s*deposit\b|\bfd\s*(booking|open|creation)\b|sovereign\s*gold|\bsgb\b/i,
  /\bnach[-/:\s].*(sip|mf|groww|iccl|cams|kfintech|zerodha|kuvera|mutual)/i,
  /\bach[-/:\s].*(sip|mf|groww|iccl|cams|kfintech|zerodha|kuvera|mutual)/i,
];

const CASH_PATTERNS: RegExp[] = [
  /\b(atw|nwd|eaw|cwdr|cwl|mat|iccw)[\s/:-]/i,
  /^(atw|nwd|eaw|cwdr|cwl|iccw)\b/i,
  /\batm[\s/:-]*(cash|wdl|w\/d|withdr|withdrawal|debit|txn|pos|self|\d)?\b(?![\s/:-]*(amc|annual|fee|chg|charge|dep|deposit|cr))/i,
  /\batmcash\b|\bupi[\s/:-]*atm\b/i,
  /\bnfs[\s/:-]*(cash|wdl|withdr)/i,
  /\b(cash|csh)[\s/:-]*(wdl|w\/d|withdr|withdrawal|dispense|out|self)\b/i,
  /\bcardless[\s/:-]*cash\b|\bcdm[\s/:-]*(wdl|withdr|cash)\b/i,
  /\b(self[\s/:-]*(cash|chq|cheque|wdl|withdr)|branch[\s/:-]*cash[\s/:-]*(wdl|withdr)|counter[\s/:-]*cash)\b/i,
];

const FOOD_DELIVERY_PATTERNS: RegExp[] = [
  /\bswiggy\b(?![\s._-]*(instamart|one|genie))/i,
  /\bzomato\b(?![\s._-]*gold)/i,
  /\beatsure\b|\bbox8\b|\bfaasos\b|\bbehrouz\b|\boven\s*story\b|\bmojo\s*pizza\b|\brebel\s*foods\b/i,
  /\bmagicpin\b|\bfoodpanda\b|\buber\s*eats\b|\bmcdelivery\b/i,
  /\bdomino'?s\b|\bjubilant\s*food|\bpizza\s*hut\b|\bkfc\b|\bburger\s*king\b|\bsubway\b|\btaco\s*bell\b/i,
];

const GROCERY_PATTERNS: RegExp[] = [
  /swiggy\s*instamart|\binstamart\b/i,
  /\bblinkit\b|\bgrofers\b|\bzepto\b|\bbigbasket\b|\bbbnow\b|\bbbdaily\b/i,
  /\bdmart\b|\bd-mart\b|avenue\s*supermart|reliance\s*(smart|fresh)|\bjiomart\b/i,
  /more\s*supermarket|star\s*bazaar|nature'?s\s*basket|spencer'?s|spar\s*hyper/i,
  /amazon\s*fresh|flipkart\s*grocery|country\s*delight|supr\s*daily|\blicious\b|freshtohome/i,
  /\bkirana\b|\bsuper\s*market\b|\bgrocery\b|\bgroceries\b|\bvegetable\b|\bfruit\b|\bdairy\b|\bmilk\b|\bmart\b|\bprovision\b/i,
];

const SUBSCRIPTION_PATTERNS: RegExp[] = [
  /\bnetflix\b|\bspotify\b|amazon[\s._-]*prime|prime[\s._-]*video/i,
  /jio[\s._-]*hotstar|\bhotstar\b|disney\+?\s*hotstar|novi\s*digital|\bjio[\s._-]*cinema\b|\bsony[\s._-]*liv\b|culver\s*max|\bzee5\b|\baha\s*video\b|\bhoichoi\b|\bmubi\b|\bdiscovery\s*\+|lionsgate[\s._-]*play|\bsun[\s._-]*nxt\b/i,
  /youtube[\s*._-]*(premium|music|india)|google[\s*._-]*youtube|\byt[\s._-]*premium\b/i,
  /apple\.com\/bill|apple[\s._-]*(music|one|tv\+?|arcade|services|media|icloud|bill)|\bicloud\+?\b|google[\s*._-]*(one|storage|play\s*pass)/i,
  /\bchat[\s._-]*gpt\b|\bopen[\s._-]*ai\b|\bclaude\b|\banthropic\b|\bperplexity\b|\bcursor\b|\bgithub\b|\bcanva\b|\bnotion\b|\bfigma\b/i,
  /linkedin[\s._-]*premium|\badobe\b|microsoft[\s._-]*365|\bdropbox\b|\bgrammarly\b|\baudible\b|\bkindle\s*unlimited\b|\bkuku[\s._-]*fm\b|\bstorytel\b/i,
  /\bcult[\s._-]*fit\b|\bcure[\s._-]*fit\b|\bfitpass\b|\bgym\b|\bfitness[\s._-]*(club|pass|member)|gold'?s[\s._-]*gym|\banytime[\s._-]*fitness\b/i,
  /swiggy[\s._-]*one|zomato[\s._-]*gold|\btimes[\s._-]*prime\b|\bet[\s._-]*prime\b|moneycontrol[\s._-]*pro|\btruecaller\b|\bcrunchyroll\b|\bmedium\b|\bsubstack\b/i,
  /\bxbox\b|playstation[\s._-]*plus|\bgaana\b|\bwynk\b|\bjio[\s._-]*saavn\b|\bduolingo\b|\bheadspace\b|\bcalm\.com\b|\bcalm\s*app\b|\bnordvpn\b|\b1password\b|\bmembership\b|\bsubscription\b/i,
  /\b(si|standing\s*inst|autopay|auto-pay|mandate)\b.*(netflix|spotify|prime|apple|google|ott|gym|music|cloud)/i,
];

const AUTOPAY_PATTERNS: RegExp[] = [
  /\bauto[\s._-]*(pay|debit|renew|bill)\b/i,
  /\be?[\s._-]*mandate\b|\bmandate[\s._-]*exec/i,
  /\bstanding[\s._-]*inst(?:ruction)?\b/i,
  /^(?:si|s\.i\.)[\s/:-]|[\s/:-]si(?:[\s/:-]+(?:dr|db|debit|exec|rec|txn|chg|pay|\d))|\b(?:card|upi)[\s/:-]+si\b|\bsi[\s._-]*debit\b/i,
  /\bnach\b|\bach[\s/:-]*d(?:r|b)?\b|\becs\b/i,
  /\brecurring\b|\bsubscription\b|\bmembership\b/i,
  /\bgoogle\s*\*|\bgoogle\s*play\b|\bapple\.com\/bill\b|\brazorpay\s*sub|\bstripe\b/i,
];

const NON_SUBSCRIPTION_AUTOPAY_PATTERNS: RegExp[] = [
  /\bemi\b|\bloan\b|\bfinserv\b|\bfinance\b|\bcredit[\s._-]*card\b|\bcc[\s._-]*bill\b|\bcred\b|\bcheq\b|\blazypay\b|\bsimpl\b|\bpostpe\b|\bslice\b|\buni[\s._-]*card\b|\bpay[\s._-]*later\b|\bbnpl\b/i,
  /\brent\b|\blandlord\b|\bmaintenance\b|\bsociety\b|\bhostel\b|\bpg\b/i,
  /\binsurance\b|\blic\b|\backo\b|\bpolicybazaar\b|\bhdfc[\s._-]*ergo\b|\bicici[\s._-]*lombard\b|\bstar[\s._-]*health\b|\bterm[\s._-]*plan\b/i,
  /\bsip\b|\bmutual[\s._-]*fund\b|\bmf\b|\bppf\b|\bnps\b|\brd\b|\bfd\b|\biccl\b|\bcams\b|\bkfintech\b/i,
  /\belectricity\b|\bpower[\s._-]*bill\b|\bwater[\s._-]*bill\b|\bgas[\s._-]*bill\b|\blpg\b|\bbroadband\b|\bfiber\b|\bfibernet\b|\bwifi\b|\bpostpaid\b|\bprepaid\b|\brecharge\b|\bdth\b|\bfastag\b|\btelecom\b/i,
  /\btax\b|\bincome[\s._-]*tax\b|\bgst\b|\bchallan\b|\bdonation\b|\bcharity\b|\bngo\b|\bketto\b|\bmilaap\b/i,
  /\batm\b|\bcash\b|\bwdl\b|\bwithdraw(?:al)?\b|\bself\b/i,
  /\btiffin\b|\bmess\b|\bmaid\b|\bcook\b|\bmilk\b|\bdairy\b|\bschool\b|\btuition\b|\bcollege\b|\bcoaching\b|\bdaycare\b|\bfee\b|\bfees\b|\bcharges\b|\bsalary\b|\btransfer\b|\bwallet\b/i,
  /\bfurlenco\b|\brentomojo\b|\bcasaone\b|\bbike[\s._-]*rent|\bcar[\s._-]*rent/i,
];

function isAutopayDescription(desc: string): boolean {
  return AUTOPAY_PATTERNS.some((p) => p.test(desc));
}

function isNonSubscriptionAutopay(desc: string): boolean {
  return NON_SUBSCRIPTION_AUTOPAY_PATTERNS.some((p) => p.test(desc));
}

const HOUSING_PATTERNS: RegExp[] = [
  /\brent\b|\blandlord\b|\bhouse\s*rent\b|\bflat\s*rent\b|\bpg\s*(rent|fee|stay|charges)\b|\bhostel\b|\bstanza\s*living\b|\bzolo\b|\bcolive\b|\bnobroker\b/i,
  /\bmaintenance\b|\bsociety\s*(bill|fee|maint)|\bmygate\b|\badda\b/i,
  /\belectricity\b|\bbescom\b|\bmahadiscom\b|\bmsedcl\b|\btata\s*power\b|\badani\s*elec|\bbses\b|\btorrent\s*power\b|\bcesc\b|\bpower\s*bill\b/i,
  /\bwater\s*bill\b|\bjal\s*board\b|\bbwssb\b|\bindane\b|\bhp\s*gas\b|\bbharat\s*gas\b|\bmahanagar\s*gas\b|\bigl\b|\bpiped\s*gas\b|\blpg\b/i,
  /\bjiofiber\b|jio\s*fiber|airtel\s*xstream|\bact\s*fibernet\b|\bhathway\b|\bexcitel\b|\btikona\b|\bbroadband\b|\bwifi\b/i,
  /\bmaid\b|\bcook\b|\bhousehelp\b|\blaundry\b|\burban\s*company\b|\bfurlenco\b|\brentomojo\b|\bcasaone\b/i,
];

const DINING_PATTERNS: RegExp[] = [
  /\bcafe\b|\bcoffee\b|\bstarbucks\b|\bthird\s*wave\b|\bblue\s*tokai\b|\bchai\b|\bchaayos\b|\btea\b|\bbakery\b|\bdessert\b|\bice\s*cream\b|\bnaturals\b|\bbaskin\b/i,
  /\brestaurant\b|\bdhaba\b|\bkitchen\b|\bbistro\b|\bdiner\b|\bcanteen\b|\btiffin\b|\bmess\b|\bsweets\b|\bhaldiram\b|\bbikanervala\b/i,
  /\bbar\b|\bpub\b|\bbrewery\b|\blounge\b|\bhotel\b|\bfood\s*court\b|\bstar\s*biryani\b|\bbiryani\b|\bdosa\b|\budupi\b/i,
  /\bbookmyshow\b|\bpvr\b|\binox\b|\bcinema\b|\bmovie\b/i,
];

const TRANSPORT_PATTERNS: RegExp[] = [
  /\buber\b|\bola\b|\bani\s*tech|\brapido\b|\bnamma\s*yatri\b|\bindrive\b|\bblusmart\b|\bblu\s*smart\b|\bauto\b(?![\s._-]*(?:pay|debit|renew|sweep|transfer|bill|mandate|invest|top|reload|save))|\bcab\b|\btaxi\b/i,
  /\bmetro\b|\bdmrc\b|\bbmrcl\b|\bmmrc\b|\blocal\s*train\b|\buts\b|\bchalo\b|\bbest\s*bus\b|\bbmtc\b|\bdtc\b|\bpmpml\b/i,
  /\birctc\b|\bindian\s*rail|\bredbus\b|\babhibus\b|\bmakemytrip\b|\bgoibibo\b|\bcleartrip\b|\beasemytrip\b|\bixigo\b|\bagoda\b/i,
  /\bindigo\b|\bair\s*india\b|\bakasa\b|\bspicejet\b|\bvistara\b|\bflight\b|\bairline\b/i,
  /\bpetrol\b|\bdiesel\b|\bfuel\b|\bhpcl\b|\bbpcl\b|\biocl\b|indian\s*oil|bharat\s*petroleum|hindustan\s*petroleum|\bshell\b|\bnyara\b|\bnayara\b/i,
  /\bfastag\b|\btoll\b|\bparking\b|\bbike\s*service\b|\bcar\s*wash\b|\byulu\b|\bbounce\b/i,
];

const BILLS_PATTERNS: RegExp[] = [
  /\brecharge\b|\bprepaid\b|\bpostpaid\b|\bmobile\s*bill\b|\bjio\b|\bairtel\b|\bvodafone\b|\bvi\s*(bill|plan|pack|prepaid|postpaid)|\bbsnl\b/i,
  /\bdth\b|\btata\s*play\b|\bdish\s*tv\b|\bsun\s*direct\b|\bvideocon\s*d2h\b/i,
  /\binsurance\b|\blic\b|\backo\b|\bpolicybazaar\b|\bhdfc\s*ergo\b|\bicici\s*lombard\b|\bstar\s*health\b|\bterm\s*plan\b/i,
  /\bemi\b|\bloan\b|\bbajaj\s*finserv\b|\beducation\s*loan\b|\bcredit\s*card\b|\bcc\s*bill\b|\bcred\b|\bcheq\b/i,
  /\btax\b|\bincome\s*tax\b|\bgst\b|\bchallan\b|\bbbps\b|\bbilldesk\b/i,
];

const SHOPPING_PATTERNS: RegExp[] = [
  /\bamazon\b|\bamzn\b|\bflipkart\b|\bmyntra\b|\bajio\b|\bnykaa\b|\bmeesho\b|\btata\s*cliq\b|\bsnapdeal\b|\bshopclues\b/i,
  /\bcroma\b|reliance\s*digital|vijay\s*sales|\bapple\s*store\b|\bsamsung\b|\bboat\b|\bnoise\b|\boneplus\b/i,
  /\bdecathlon\b|\bzara\b|\bh&m\b|\buniqlo\b|\bwestside\b|\bzudio\b|\bmax\s*fashion\b|\bpantaloons\b|\blifestyle\b|\bshoppers\s*stop\b|\bmarks\s*&\s*spencer\b/i,
  /\bpuma\b|\bnike\b|\badidas\b|\bskechers\b|\bbata\b|\blenskart\b|\bminiso\b|\bikea\b|\bpepperfry\b|\btitan\b|\bfastrack\b|\bfirstcry\b/i,
  /\bsalon\b|\bbarber\b|\bhaircut\b|\bgrooming\b|\bapparel\b|\bclothing\b|\bfootwear\b|\belectronics\b|\bfashion\b|\bshopping\b/i,
];

const HEALTH_PATTERNS: RegExp[] = [
  /\bpharmacy\b|\bchemist\b|\bmedical\b|\bmedicine\b|\bpharma\b|\bpharmeasy\b|\b1mg\b|\bnetmeds\b|\bmedplus\b|\bapollo\b/i,
  /\bhospital\b|\bclinic\b|\bdoctor\b|\bdr\.\s|\bpracto\b|\bdiagnostic\b|\bpathology\b|\blab\b|\blal\s*path\b|\bthyrocare\b|\bmetropolis\b|\bdental\b|\bdentist\b|\bhealth\b|\bcare\b/i,
];

export function classifyTransaction(tx: ExtractedTransaction): CategoryId {
  const desc = tx.description || '';
  const isCreditOnly = tx.credit > 0 && tx.debit === 0;

  if (isCreditOnly) {
    return 'income';
  }

  // SIP & savings check runs first so auto-pay/NACH SIPs are never treated as spending leaks.
  if (SIP_PATTERNS.some((p) => p.test(desc))) {
    return 'savings_sip';
  }

  // ATM & cash withdrawals stay in cash (never subscriptions, dining, or landmark health/shopping matches).
  if (CASH_PATTERNS.some((p) => p.test(desc))) {
    return 'cash';
  }

  // Subscriptions before shopping/food delivery so "Amazon Prime", "Swiggy One", "Zomato Gold" stay subscriptions.
  if (SUBSCRIPTION_PATTERNS.some((p) => p.test(desc))) {
    return 'subscriptions';
  }

  // Groceries before food delivery so "Swiggy Instamart" and "Amazon Fresh" stay groceries.
  if (GROCERY_PATTERNS.some((p) => p.test(desc))) {
    return 'groceries';
  }

  if (FOOD_DELIVERY_PATTERNS.some((p) => p.test(desc))) {
    return 'food_delivery';
  }

  if (HOUSING_PATTERNS.some((p) => p.test(desc))) {
    return 'housing';
  }

  if (HEALTH_PATTERNS.some((p) => p.test(desc))) {
    return 'health';
  }

  if (TRANSPORT_PATTERNS.some((p) => p.test(desc))) {
    return 'transport';
  }

  if (BILLS_PATTERNS.some((p) => p.test(desc))) {
    return 'bills';
  }

  if (DINING_PATTERNS.some((p) => p.test(desc))) {
    return 'dining';
  }

  if (SHOPPING_PATTERNS.some((p) => p.test(desc))) {
    return 'shopping';
  }

  return 'other';
}

function parseIsoDayMs(iso: string): number | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return null;
  const ms = Date.parse(`${iso}T00:00:00Z`);
  return Number.isFinite(ms) ? ms : null;
}

function scoreRunningBalanceOrder(rows: ExtractedTransaction[]): number {
  let score = 0;
  let checked = 0;
  for (let i = 1; i < rows.length; i++) {
    const prev = rows[i - 1]!;
    const curr = rows[i]!;
    if (prev.balance === null || curr.balance === null) continue;
    checked++;
    const expected = toPaise(prev.balance) + toPaise(curr.credit) - toPaise(curr.debit);
    if (Math.abs(toPaise(curr.balance) - expected) <= 100) {
      score++;
    }
  }
  return checked === 0 ? -1 : score;
}

/**
 * Normalize transactions into oldest-first chronological order while keeping
 * original intra-day order intact whenever possible.
 */
function ensureChronological(rows: ExtractedTransaction[]): ExtractedTransaction[] {
  if (rows.length <= 1) return [...rows];

  const validDates = rows.map((r) => parseIsoDayMs(r.date)).filter((v): v is number => v !== null);
  const firstDate = validDates[0];
  const lastDate = validDates[validDates.length - 1];

  const reversed = [...rows].reverse();
  const fwdScore = scoreRunningBalanceOrder(rows);
  const revScore = scoreRunningBalanceOrder(reversed);

  if (fwdScore >= 0 && revScore >= 0 && revScore !== fwdScore) {
    return revScore > fwdScore ? reversed : [...rows];
  }

  if (firstDate !== undefined && lastDate !== undefined && firstDate > lastDate) {
    return reversed;
  }

  return [...rows];
}

const PERIOD_MONTHS: Record<string, number> = {
  jan: 1,
  january: 1,
  feb: 2,
  february: 2,
  mar: 3,
  march: 3,
  apr: 4,
  april: 4,
  may: 5,
  jun: 6,
  june: 6,
  jul: 7,
  july: 7,
  aug: 8,
  august: 8,
  sep: 9,
  sept: 9,
  september: 9,
  oct: 10,
  october: 10,
  nov: 11,
  november: 11,
  dec: 12,
  december: 12,
};

function parsePeriodSpanDays(period: string): number | null {
  const text = period.trim();
  if (!text) return null;

  const fullDates: number[] = [];
  const addUtc = (y: number, m: number, d: number) => {
    if (m < 1 || m > 12 || d < 1 || d > 31 || y < 1990 || y > 2100) return;
    const ms = Date.UTC(y, m - 1, d);
    if (Number.isFinite(ms)) fullDates.push(ms);
  };

  for (const match of text.matchAll(/\b(\d{4})-(\d{2})-(\d{2})\b/g)) {
    addUtc(Number(match[1]), Number(match[2]), Number(match[3]));
  }
  for (const match of text.matchAll(/\b(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})\b/g)) {
    const yRaw = match[3]!;
    const y = yRaw.length === 2 ? 2000 + Number(yRaw) : Number(yRaw);
    addUtc(y, Number(match[2]), Number(match[1]));
  }
  for (const match of text.matchAll(/\b(\d{1,2})[\s/-]+([A-Za-z]+)[\s,/-]+(\d{2,4})\b/g)) {
    const m = PERIOD_MONTHS[match[2]!.toLowerCase()];
    if (!m) continue;
    const yRaw = match[3]!;
    const y = yRaw.length === 2 ? 2000 + Number(yRaw) : Number(yRaw);
    addUtc(y, m, Number(match[1]));
  }

  const dayMs = 86_400_000;
  if (fullDates.length >= 2) {
    fullDates.sort((a, b) => a - b);
    const diff = Math.round((fullDates[fullDates.length - 1]! - fullDates[0]!) / dayMs) + 1;
    return diff >= 1 ? diff : null;
  }

  const monthYear: Array<{ y: number; m: number }> = [];
  for (const match of text.matchAll(/\b([A-Za-z]+)[\s,-]+(20\d{2})\b/g)) {
    const m = PERIOD_MONTHS[match[1]!.toLowerCase()];
    if (m) monthYear.push({ y: Number(match[2]), m });
  }
  if (monthYear.length >= 2) {
    monthYear.sort((a, b) => a.y * 12 + a.m - (b.y * 12 + b.m));
    const first = monthYear[0]!;
    const last = monthYear[monthYear.length - 1]!;
    const startMs = Date.UTC(first.y, first.m - 1, 1);
    const endMs = Date.UTC(last.y, last.m, 0);
    const diff = Math.round((endMs - startMs) / dayMs) + 1;
    return diff >= 1 ? diff : null;
  }

  return null;
}

function normalizeRecurringMerchantKey(merchant: string): string {
  return merchant
    .toLowerCase()
    .replace(
      /\b(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\b/g,
      ' '
    )
    .replace(/\b20\d{2}\b/g, ' ')
    .replace(/\b(q[1-4]|fy\d{2,4})\b/g, ' ')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

interface RecurringCandidate {
  id: string;
  merchant: string;
  description: string;
  debitPaise: number;
  date: string;
  baseCategory: CategoryId;
}

const EXCLUDED_FROM_SUBSCRIPTION_DETECTION: ReadonlySet<CategoryId> = new Set([
  'savings_sip',
  'income',
  'cash',
  'housing',
  'food_delivery',
  'groceries',
  'bills',
  'health',
  'transport',
  'dining',
]);

function detectRecurringSubscriptionIds(txns: RecurringCandidate[]): Set<string> {
  const byMerchant = new Map<
    string,
    Array<{ id: string; debitPaise: number; ms: number; ym: string }>
  >();

  for (const t of txns) {
    if (t.debitPaise <= 0) continue;
    if (EXCLUDED_FROM_SUBSCRIPTION_DETECTION.has(t.baseCategory)) continue;

    const isKnownSub = t.baseCategory === 'subscriptions';
    const isAutopay = isAutopayDescription(t.description);
    const isBlocked = isNonSubscriptionAutopay(t.description);
    const eligible =
      isKnownSub ||
      (isAutopay && !isBlocked && (t.baseCategory === 'other' || t.baseCategory === 'shopping'));
    if (!eligible) continue;

    const ms = parseIsoDayMs(t.date);
    if (ms === null) continue;
    const key = normalizeRecurringMerchantKey(t.merchant);
    if (!key) continue;

    const list = byMerchant.get(key) ?? [];
    list.push({ id: t.id, debitPaise: t.debitPaise, ms, ym: t.date.slice(0, 7) });
    byMerchant.set(key, list);
  }

  const recurringIds = new Set<string>();
  const dayMs = 86_400_000;
  for (const list of byMerchant.values()) {
    if (list.length < 2) continue;
    const sorted = [...list].sort((a, b) => a.ms - b.ms);
    for (let i = 1; i < sorted.length; i++) {
      const curr = sorted[i]!;
      for (let j = i - 1; j >= 0; j--) {
        const prev = sorted[j]!;
        if (curr.ym === prev.ym) continue;
        const gapDays = (curr.ms - prev.ms) / dayMs;
        if (gapDays > 45) break;
        if (gapDays < 18) continue;
        const maxPaise = Math.max(curr.debitPaise, prev.debitPaise);
        const tolerance = Math.max(500, Math.round(maxPaise * 0.05));
        if (Math.abs(curr.debitPaise - prev.debitPaise) <= tolerance) {
          recurringIds.add(prev.id);
          recurringIds.add(curr.id);
        }
      }
    }
  }
  return recurringIds;
}

export function analyzeStatement(
  statement: ExtractedStatement,
  overrides: CategoryOverrides = {}
): StatementAnalysis {
  const ordered = ensureChronological(statement.transactions);

  // First pass: sanitize and classify
  const provisional = ordered.map((raw, idx) => {
    const id = `tx_${idx + 1}`;
    const debitPaise = Math.max(0, toPaise(raw.debit));
    const creditPaise = Math.max(0, toPaise(raw.credit));
    const balancePaise = raw.balance !== null && Number.isFinite(raw.balance) ? toPaise(raw.balance) : null;
    const description = maskSensitiveDigits(raw.description.replace(/\s+/g, ' ').trim());
    const merchant = extractMerchantName(description);
    const baseCategory = classifyTransaction({
      ...raw,
      description,
      debit: fromPaise(debitPaise),
      credit: fromPaise(creditPaise),
      balance: balancePaise !== null ? fromPaise(balancePaise) : null,
    });
    return {
      id,
      index: idx,
      date: raw.date.trim(),
      description,
      merchant,
      debitPaise,
      creditPaise,
      balancePaise,
      baseCategory,
    };
  });

  // Statement date span & whole months covered (computed before finalising subscriptions)
  const parsedDates = provisional
    .map((p) => ({ iso: p.date, ms: parseIsoDayMs(p.date) }))
    .filter((d): d is { iso: string; ms: number } => d.ms !== null)
    .sort((a, b) => a.ms - b.ms);

  const dateFrom = parsedDates[0]?.iso ?? null;
  const dateTo = parsedDates[parsedDates.length - 1]?.iso ?? null;
  const txSpanDays =
    parsedDates.length >= 2
      ? Math.max(1, Math.round((parsedDates[parsedDates.length - 1]!.ms - parsedDates[0]!.ms) / 86_400_000) + 1)
      : provisional.length > 0
        ? 1
        : 0;
  const periodSpanDays = parsePeriodSpanDays(statement.statementPeriod ?? '');
  const spanDays = Math.max(txSpanDays, periodSpanDays ?? 0);
  const monthsCovered = spanDays <= 35 ? 1 : Math.max(1, Math.round(spanDays / 30.4375));

  // Detect recurring monthly subscription/autopay transactions across distinct months
  const recurringSubTxIds = detectRecurringSubscriptionIds(
    provisional.map((p) => ({
      id: p.id,
      merchant: p.merchant,
      description: p.description,
      debitPaise: p.debitPaise,
      date: p.date,
      baseCategory: overrides[p.id] ?? p.baseCategory,
    }))
  );

  let rowMismatchCount = 0;
  let totalCreditsPaise = 0;
  let totalDebitsPaise = 0;
  let totalSipPaise = 0;

  const transactions: CategorisedTransaction[] = provisional.map((p, idx) => {
    const isRecurringDetected = recurringSubTxIds.has(p.id);
    const isEligibleAutopay =
      p.debitPaise > 0 &&
      isAutopayDescription(p.description) &&
      !isNonSubscriptionAutopay(p.description) &&
      (p.baseCategory === 'other' || p.baseCategory === 'shopping');

    let defaultCategory: CategoryId = p.baseCategory;
    if (monthsCovered >= 2) {
      if (isRecurringDetected) {
        defaultCategory = 'subscriptions';
      } else if (p.baseCategory === 'subscriptions') {
        // Non-recurring one-off charge from a subscription-like merchant on a multi-month statement
        defaultCategory = 'other';
      }
    } else if (isEligibleAutopay) {
      defaultCategory = 'subscriptions';
    }
    const category = overrides[p.id] ?? defaultCategory;

    let balanceMismatch = false;
    if (idx > 0 && p.balancePaise !== null) {
      const prev = provisional[idx - 1]!;
      if (prev.balancePaise !== null) {
        const expected = prev.balancePaise + p.creditPaise - p.debitPaise;
        if (Math.abs(p.balancePaise - expected) > 100) {
          balanceMismatch = true;
          rowMismatchCount++;
        }
      }
    }

    totalCreditsPaise += p.creditPaise;
    totalDebitsPaise += p.debitPaise;
    if (category === 'savings_sip' && p.debitPaise > 0) {
      totalSipPaise += p.debitPaise;
    }

    return {
      id: p.id,
      index: p.index,
      date: p.date,
      description: p.description,
      merchant: p.merchant,
      debit: fromPaise(p.debitPaise),
      credit: fromPaise(p.creditPaise),
      debitPaise: p.debitPaise,
      creditPaise: p.creditPaise,
      balance: p.balancePaise !== null ? fromPaise(p.balancePaise) : null,
      balancePaise: p.balancePaise,
      category,
      isSip: category === 'savings_sip' && p.debitPaise > 0,
      isSubscription: category === 'subscriptions' && p.debitPaise > 0,
      isFoodDelivery: category === 'food_delivery' && p.debitPaise > 0,
      isRecurringDetected,
      balanceMismatch,
    };
  });

  // Totals in integer paise
  const totalSpendingPaise = totalDebitsPaise - totalSipPaise;
  const netCashFlowPaise = totalCreditsPaise - totalDebitsPaise;
  const totalSavedPaise = totalSipPaise + netCashFlowPaise; // === totalCreditsPaise - totalSpendingPaise
  const savingsRatePct =
    totalCreditsPaise > 0 ? Math.round((totalSavedPaise / totalCreditsPaise) * 1000) / 10 : null;

  const totalCredits = fromPaise(totalCreditsPaise);
  const totalDebits = fromPaise(totalDebitsPaise);
  const totalSipSavings = fromPaise(totalSipPaise);
  const totalSpending = fromPaise(totalSpendingPaise);
  const netCashFlow = fromPaise(netCashFlowPaise);
  const totalSaved = fromPaise(totalSavedPaise);

  const monthlyIncome = Math.round(totalCredits / monthsCovered);
  const monthlySpending = Math.round(totalSpending / monthsCovered);
  const monthlySipSavings = Math.round(totalSipSavings / monthsCovered);
  const monthlyCashSurplus = Math.round(netCashFlow / monthsCovered);
  const monthlyTotalSaved = Math.round(totalSaved / monthsCovered);

  // Category breakdown (spending categories only; SIPs stay separated as savings)
  const catTotals = new Map<CategoryId, { paise: number; count: number }>();
  for (const cat of SPENDING_CATEGORIES) {
    catTotals.set(cat, { paise: 0, count: 0 });
  }
  for (const t of transactions) {
    if (t.debitPaise <= 0) continue;
    if (t.category === 'savings_sip' || t.category === 'income') continue;
    const entry = catTotals.get(t.category) ?? { paise: 0, count: 0 };
    entry.paise += t.debitPaise;
    entry.count += 1;
    catTotals.set(t.category, entry);
  }

  const categories: CategorySummary[] = SPENDING_CATEGORIES.map((id) => {
    const entry = catTotals.get(id)!;
    const total = fromPaise(entry.paise);
    return {
      id,
      total,
      monthlyAvg: Math.round(total / monthsCovered),
      sharePct: totalSpendingPaise > 0 ? Math.round((entry.paise / totalSpendingPaise) * 1000) / 10 : 0,
      count: entry.count,
    };
  })
    .filter((c) => c.count > 0 && c.total > 0)
    .sort((a, b) => b.total - a.total);

  const sipTransactions = transactions.filter((t) => t.isSip);

  // Leaks: Food delivery
  const foodTxns = transactions.filter((t) => t.isFoodDelivery);
  const foodPaise = foodTxns.reduce((sum, t) => sum + t.debitPaise, 0);
  const foodTotal = fromPaise(foodPaise);
  const foodMonthly = Math.round(foodTotal / monthsCovered);
  const foodOrdersPerMonth = foodTxns.length / monthsCovered;
  const foodSharePct = totalSpendingPaise > 0 ? Math.round((foodPaise / totalSpendingPaise) * 1000) / 10 : 0;
  let foodSeverity: LeakSeverity = 'ok';
  if (foodOrdersPerMonth >= 8 || foodMonthly >= 3000 || foodSharePct >= 15) {
    foodSeverity = 'high';
  } else if (foodOrdersPerMonth >= 4 || foodMonthly >= 1500 || foodSharePct >= 8) {
    foodSeverity = 'watch';
  }

  // Leaks: Subscriptions
  const subTxns = transactions.filter((t) => t.isSubscription);
  const subPaise = subTxns.reduce((sum, t) => sum + t.debitPaise, 0);
  const subTotal = fromPaise(subPaise);
  const subMonthly = Math.round(subTotal / monthsCovered);
  const subYearly = subMonthly * 12;

  const subMerchantMap = new Map<string, RecurringMerchant>();
  for (const t of subTxns) {
    const key = normalizeRecurringMerchantKey(t.merchant) || t.merchant.toLowerCase();
    const prev = subMerchantMap.get(key);
    if (prev) {
      prev.total = fromPaise(toPaise(prev.total) + t.debitPaise);
      prev.count += 1;
      prev.latestAmount = t.debit;
    } else {
      const displayMerchant =
        t.merchant
          .replace(
            /\s+\b(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?|20\d{2})\b/gi,
            ''
          )
          .trim() || t.merchant;
      subMerchantMap.set(key, {
        merchant: displayMerchant,
        total: t.debit,
        count: 1,
        latestAmount: t.debit,
      });
    }
  }
  const recurringMerchants = Array.from(subMerchantMap.values()).sort((a, b) => b.total - a.total);
  let subSeverity: LeakSeverity = 'ok';
  if (recurringMerchants.length >= 5 || subMonthly >= 2500) {
    subSeverity = 'high';
  } else if (recurringMerchants.length >= 3 || subMonthly >= 1000) {
    subSeverity = 'watch';
  }

  const potentialMonthlyCut = Math.round(foodMonthly * 0.5 + subMonthly * 0.3);

  // Closing balance reconciliation (in integer paise)
  const firstWithBalance = transactions[0];
  let openingPaise: number | null = null;
  let openingSource: ReconciliationResult['openingSource'] = 'none';
  if (statement.openingBalance !== null && Number.isFinite(statement.openingBalance)) {
    openingPaise = toPaise(statement.openingBalance);
    openingSource = 'statement';
  } else if (firstWithBalance && firstWithBalance.balancePaise !== null) {
    openingPaise =
      firstWithBalance.balancePaise + firstWithBalance.debitPaise - firstWithBalance.creditPaise;
    openingSource = 'inferred_first_row';
  }

  const lastWithBalance = [...transactions].reverse().find((t) => t.balancePaise !== null);
  let reportedClosingPaise: number | null = null;
  let closingSource: ReconciliationResult['closingSource'] = 'none';
  if (statement.closingBalance !== null && Number.isFinite(statement.closingBalance)) {
    reportedClosingPaise = toPaise(statement.closingBalance);
    closingSource = 'statement';
  } else if (lastWithBalance && lastWithBalance.balancePaise !== null) {
    reportedClosingPaise = lastWithBalance.balancePaise;
    closingSource = 'last_row';
  }

  let reconciliation: ReconciliationResult;
  if (openingPaise !== null && reportedClosingPaise !== null) {
    const expectedPaise = openingPaise + totalCreditsPaise - totalDebitsPaise;
    const diffPaise = reportedClosingPaise - expectedPaise;
    reconciliation = {
      status: Math.abs(diffPaise) <= 100 ? 'matched' : 'mismatch',
      openingBalance: fromPaise(openingPaise),
      openingSource,
      expectedClosingBalance: fromPaise(expectedPaise),
      reportedClosingBalance: fromPaise(reportedClosingPaise),
      closingSource,
      difference: fromPaise(diffPaise),
      rowMismatchCount,
    };
  } else {
    reconciliation = {
      status: 'unavailable',
      openingBalance: openingPaise !== null ? fromPaise(openingPaise) : null,
      openingSource,
      expectedClosingBalance: null,
      reportedClosingBalance: reportedClosingPaise !== null ? fromPaise(reportedClosingPaise) : null,
      closingSource,
      difference: null,
      rowMismatchCount,
    };
  }

  const fallbackPeriod =
    dateFrom && dateTo ? `${dateFrom} – ${dateTo}` : statement.statementPeriod || '';

  return {
    bankName: statement.bankName.trim(),
    statementPeriod: statement.statementPeriod.trim() || fallbackPeriod,
    dateFrom,
    dateTo,
    spanDays,
    monthsCovered,
    transactionCount: transactions.length,
    transactions,
    totals: {
      totalCredits,
      totalDebits,
      totalSipSavings,
      totalSpending,
      netCashFlow,
      totalSaved,
      savingsRatePct,
      monthlyIncome,
      monthlySpending,
      monthlySipSavings,
      monthlyCashSurplus,
      monthlyTotalSaved,
    },
    categories,
    sipTransactions,
    leaks: {
      foodDelivery: {
        total: foodTotal,
        monthlyAvg: foodMonthly,
        count: foodTxns.length,
        avgOrder: foodTxns.length > 0 ? Math.round(foodTotal / foodTxns.length) : 0,
        shareOfSpendingPct: foodSharePct,
        severity: foodSeverity,
        transactions: foodTxns,
      },
      subscriptions: {
        total: subTotal,
        monthlyAvg: subMonthly,
        yearlyEstimate: subYearly,
        count: subTxns.length,
        severity: subSeverity,
        transactions: subTxns,
        recurringMerchants,
      },
      potentialMonthlyCut,
    },
    reconciliation,
  };
}

export function calculateGoalPlan(analysis: StatementAnalysis, input: GoalInput): GoalPlanResult {
  const goalAmount = Math.max(0, Math.round(input.goalAmount));
  const months = Math.max(1, Math.round(input.months));
  const monthlyNeeded = goalAmount > 0 ? Math.ceil(goalAmount / months) : 0;

  const hasOverride =
    input.monthlyIncomeOverride !== null &&
    Number.isFinite(input.monthlyIncomeOverride) &&
    input.monthlyIncomeOverride > 0;

  const effectiveMonthlyIncome = hasOverride
    ? Math.round(input.monthlyIncomeOverride!)
    : analysis.totals.monthlyIncome;

  const availableMonthlySurplus = hasOverride
    ? effectiveMonthlyIncome - analysis.totals.monthlySpending - analysis.totals.monthlySipSavings
    : analysis.totals.monthlyCashSurplus;

  const totalMonthlySavedWithSip = availableMonthlySurplus + analysis.totals.monthlySipSavings;
  const foodDeliveryHalfSave = Math.round(analysis.leaks.foodDelivery.monthlyAvg * 0.5);
  const subscriptionsTrimSave = Math.round(analysis.leaks.subscriptions.monthlyAvg * 0.3);
  const potentialMonthlyCut = foodDeliveryHalfSave + subscriptionsTrimSave;

  const shortfall = Math.max(0, monthlyNeeded - Math.max(0, availableMonthlySurplus));
  const bufferAfterGoal = Math.max(0, availableMonthlySurplus - monthlyNeeded);
  const percentOfIncome =
    effectiveMonthlyIncome > 0
      ? Math.round((monthlyNeeded / effectiveMonthlyIncome) * 1000) / 10
      : null;

  let verdict: GoalVerdict;
  if (effectiveMonthlyIncome <= 0) {
    verdict = 'needs_income';
  } else if (monthlyNeeded <= availableMonthlySurplus) {
    verdict = 'realistic';
  } else if (
    potentialMonthlyCut > 0 &&
    monthlyNeeded <= Math.max(0, availableMonthlySurplus) + potentialMonthlyCut
  ) {
    verdict = 'tight';
  } else {
    verdict = 'stretch';
  }

  const suggestedMonths =
    goalAmount > 0 && availableMonthlySurplus > 0
      ? Math.ceil(goalAmount / availableMonthlySurplus)
      : null;

  const capacityWithCuts = Math.max(0, availableMonthlySurplus) + potentialMonthlyCut;
  const suggestedMonthsWithCuts =
    goalAmount > 0 && capacityWithCuts > 0 && potentialMonthlyCut > 0
      ? Math.ceil(goalAmount / capacityWithCuts)
      : null;

  return {
    goalName: input.goalName.trim(),
    goalAmount,
    months,
    monthlyNeeded,
    availableMonthlySurplus,
    totalMonthlySavedWithSip,
    shortfall,
    bufferAfterGoal,
    verdict,
    suggestedMonths,
    suggestedMonthsWithCuts,
    potentialMonthlyCut,
    foodDeliveryHalfSave,
    subscriptionsTrimSave,
    effectiveMonthlyIncome,
    usedIncomeOverride: hasOverride,
    percentOfIncome,
  };
}

/**
 * Build a strictly anonymised, aggregate-only payload for the AI Coach.
 * Never includes the raw PDF, raw descriptions, account numbers, or transaction lines.
 */
export function buildCoachSummary(
  analysis: StatementAnalysis,
  goalPlan?: GoalPlanResult | null
): CoachSummaryContext {
  return {
    bankName: analysis.bankName,
    statementPeriod: analysis.statementPeriod,
    monthsCovered: analysis.monthsCovered,
    transactionCount: analysis.transactionCount,
    totals: analysis.totals,
    reconciliation: analysis.reconciliation,
    categories: analysis.categories,
    sipSummary: {
      count: analysis.sipTransactions.length,
      total: analysis.totals.totalSipSavings,
      monthlyAvg: analysis.totals.monthlySipSavings,
    },
    foodDelivery: {
      count: analysis.leaks.foodDelivery.count,
      total: analysis.leaks.foodDelivery.total,
      monthlyAvg: analysis.leaks.foodDelivery.monthlyAvg,
      avgOrder: analysis.leaks.foodDelivery.avgOrder,
      shareOfSpendingPct: analysis.leaks.foodDelivery.shareOfSpendingPct,
      severity: analysis.leaks.foodDelivery.severity,
    },
    subscriptions: {
      count: analysis.leaks.subscriptions.count,
      total: analysis.leaks.subscriptions.total,
      monthlyAvg: analysis.leaks.subscriptions.monthlyAvg,
      yearlyEstimate: analysis.leaks.subscriptions.yearlyEstimate,
      severity: analysis.leaks.subscriptions.severity,
      merchants: analysis.leaks.subscriptions.recurringMerchants.map((m) => m.merchant).slice(0, 12),
    },
    ...(goalPlan && goalPlan.goalAmount > 0
      ? {
          activeGoal: {
            goalName: goalPlan.goalName,
            goalAmount: goalPlan.goalAmount,
            months: goalPlan.months,
            monthlyNeeded: goalPlan.monthlyNeeded,
            verdict: goalPlan.verdict,
            shortfall: goalPlan.shortfall,
            availableMonthlySurplus: goalPlan.availableMonthlySurplus,
            suggestedMonths: goalPlan.suggestedMonths,
          },
        }
      : {}),
  };
}
