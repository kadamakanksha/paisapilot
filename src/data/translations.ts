import type { Language } from '@shared/types';

export interface SyncHubCopy {
  tabs: {
    autopilot: string;
    smsPaste: string;
    oneTimePdf: string;
  };
  badge: string;
  heading: string;
  subheading: string;
  aa: {
    title: string;
    badge: string;
    subtitle: string;
    handleLabel: string;
    handlePlaceholder: string;
    bankLabel: string;
    consentTitle: string;
    consentBullet1: string;
    consentBullet2: string;
    consentBullet3: string;
    connectCta: string;
    connecting: string;
    sandboxNote: string;
    connectedToast: (count: number) => string;
    invalidHandle: string;
    activePill: (timeText: string) => string;
    refreshNow: string;
    refreshing: string;
    disconnect: string;
    refreshedToast: (added: number, skipped: number) => string;
  };
  email: {
    title: string;
    badge: string;
    subtitle: string;
    addressLabel: string;
    copy: string;
    copied: string;
    step1: string;
    step2: string;
    step3: string;
    unlockLabel: string;
    unlockPlaceholder: string;
    unlockHint: string;
    testWebhookCta: string;
    testingWebhook: string;
    webhookSuccess: (added: number, skipped: number) => string;
  };
  sms: {
    title: string;
    subtitle: string;
    openButton: string;
    inputLabel: string;
    placeholder: string;
    loadSample: string;
    parsePreview: string;
    parsing: string;
    mergeCta: (count: number) => string;
    emptyInput: string;
    noMatches: string;
    previewSummary: (parsed: number, skipped: number) => string;
    mergedToast: (added: number, skipped: number) => string;
    privacyNote: string;
    close: string;
  };
  merge: {
    addedBanner: (added: number, skipped: number) => string;
    dismiss: string;
    quickSmsButton: string;
  };
  oneTime: {
    title: string;
    badge: string;
    privacyPromise: string;
  };
}

export const SYNC_HUB_COPY: Record<Language, SyncHubCopy> = {
  en: {
    tabs: {
      autopilot: 'Auto-Pilot Sync',
      smsPaste: 'Quick SMS / UPI Paste',
      oneTimePdf: 'One-Time PDF Upload',
    },
    badge: 'Set once, auto-pilot forever',
    heading: 'Bring your statements in — zero monthly hassle',
    subheading:
      'Pick the style that fits you best: link once via Account Aggregator, auto-forward bank e-statements, paste a quick SMS, or drop a single PDF anytime.',
    aa: {
      title: 'Link Bank via Account Aggregator',
      badge: 'Setu / Finvu Sandbox Ready',
      subtitle:
        'Connect securely through RBI’s Account Aggregator framework so new transactions flow in automatically without downloading PDFs.',
      handleLabel: 'Mobile number or AA handle',
      handlePlaceholder: '9876543210 or name@finvu',
      bankLabel: 'Primary bank',
      consentTitle: 'Exact read-only consent terms',
      consentBullet1: 'Read transactions only — never see your password or PIN',
      consentBullet2: 'Revoke anytime with one tap from your AA app or here',
      consentBullet3: 'Never moves money — strictly view-only access',
      connectCta: 'Connect securely (read-only)',
      connecting: 'Setting up read-only consent...',
      sandboxNote:
        'Sandbox preview active out of the box so you can test the dashboard anytime.',
      connectedToast: (count) =>
        `Auto-sync connected. Loaded ${count} verified transactions into your workspace.`,
      invalidHandle:
        'Please enter a 10-digit Indian mobile number or an AA handle like name@finvu.',
      activePill: (timeText) => `Auto-sync active • Last synced ${timeText}`,
      refreshNow: 'Refresh now',
      refreshing: 'Syncing...',
      disconnect: 'Pause sync',
      refreshedToast: (added, skipped) =>
        added > 0
          ? `Synced ${added} new transaction${added === 1 ? '' : 's'} (${skipped} already up to date).`
          : `Already up to date (${skipped} checked, no duplicates added).`,
    },
    email: {
      title: 'Auto-Forward Bank E-Statement',
      badge: 'Set once in Gmail',
      subtitle:
        'Let your monthly bank PDF arrive here automatically the moment your bank emails it. Attachments are read in memory and discarded right away.',
      addressLabel: 'Your unique inbound sync email',
      copy: 'Copy',
      copied: 'Copied',
      step1: 'Copy your PaisaPilot sync email above.',
      step2: 'Add an auto-forward filter in Gmail for your bank’s monthly statement email.',
      step3: 'Optional: save your PDF unlock format locally (like NAME+DDMM).',
      unlockLabel: 'Optional local PDF unlock format',
      unlockPlaceholder: 'e.g. NAME+DDMM or PAN uppercase',
      unlockHint: 'Kept only in your current browser session for convenience — never saved to a server.',
      testWebhookCta: 'Test email sync now',
      testingWebhook: 'Simulating inbound email...',
      webhookSuccess: (added, skipped) =>
        `Email alert parsed in memory: ${added} new added, ${skipped} duplicates skipped.`,
    },
    sms: {
      title: 'Quick SMS / UPI Alert Paste',
      subtitle:
        'Mid-month check-in? Paste copied bank SMS alerts or UPI notification lines below. We parse amounts, VPAs, and 12-digit RRNs instantly.',
      openButton: 'Paste SMS alerts',
      inputLabel: 'Bank SMS or UPI alert lines (one or more)',
      placeholder:
        'Rs.45.00 debited from A/c XX1234 on 19-12-26 to VPA paytmqr2810@paytm (UPI Ref 609812345678)',
      loadSample: 'Try sample SMS lines',
      parsePreview: 'Preview parsed entries',
      parsing: 'Reading alerts...',
      mergeCta: (count) =>
        `Merge ${count} transaction${count === 1 ? '' : 's'} into my month`,
      emptyInput: 'Paste at least one bank SMS or UPI alert line first.',
      noMatches:
        'No transaction amounts found yet. Include lines like "Rs.45 debited..." or "INR 350 spent...".',
      previewSummary: (parsed, skipped) =>
        skipped > 0
          ? `Found ${parsed} transaction${parsed === 1 ? '' : 's'} (${skipped} line${skipped === 1 ? '' : 's'} ignored).`
          : `Found ${parsed} ready-to-merge transaction${parsed === 1 ? '' : 's'}.`,
      mergedToast: (added, skipped) =>
        `Added ${added} new transaction${added === 1 ? '' : 's'} • ${skipped} duplicate${skipped === 1 ? '' : 's'} skipped automatically.`,
      privacyNote:
        'Parsed deterministically with account and phone numbers masked. Nothing is stored externally.',
      close: 'Close',
    },
    merge: {
      addedBanner: (added, skipped) =>
        `Incremental sync complete: ${added} new transaction${added === 1 ? '' : 's'} added${skipped > 0 ? `, ${skipped} duplicate${skipped === 1 ? '' : 's'} skipped` : ''}. Your earlier history and merchant rules stayed intact.`,
      dismiss: 'Dismiss',
      quickSmsButton: 'Quick SMS paste',
    },
    oneTime: {
      title: 'One-Time PDF Upload',
      badge: 'No linking required',
      privacyPromise: 'Your statement is read once and never stored.',
    },
  },
  hi: {
    tabs: {
      autopilot: 'ऑटो-पायलट सिंक',
      smsPaste: 'झटपट SMS / UPI पेस्ट',
      oneTimePdf: 'एक बार PDF अपलोड',
    },
    badge: 'एक बार सेट करें, हर महीने आराम',
    heading: 'हर महीने PDF डाउनलोड करने का झंझट खत्म',
    subheading:
      'जो तरीका आसान लगे चुनें — अकाउंट एग्रीगेटर से एक बार जोड़ें, बैंक ईमेल ऑटो-फॉरवर्ड करें, SMS पेस्ट करें, या कभी भी एक PDF डालें।',
    aa: {
      title: 'अकाउंट एग्रीगेटर से बैंक जोड़ें',
      badge: 'Setu / Finvu सैंडबॉक्स तैयार',
      subtitle:
        'RBI के सुरक्षित अकाउंट एग्रीगेटर के ज़रिए अपने आप नए ट्रांज़ैक्शन पाएँ — बार-बार स्टेटमेंट डाउनलोड नहीं करना पड़ेगा।',
      handleLabel: 'मोबाइल नंबर या AA हैंडल',
      handlePlaceholder: '9876543210 या name@finvu',
      bankLabel: 'मुख्य बैंक',
      consentTitle: 'साफ़ रीड-ओनली सहमति नियम',
      consentBullet1: 'सिर्फ़ ट्रांज़ैक्शन पढ़ें — पासवर्ड या PIN कभी नहीं माँगा जाता',
      consentBullet2: 'जब चाहें एक टैप में अनुमति हटाएँ',
      consentBullet3: 'पैसे कभी ट्रांसफ़र नहीं होते — पूरी तरह से व्यू-ओनली',
      connectCta: 'सुरक्षित रूप से जोड़ें (रीड-ओनली)',
      connecting: 'रीड-ओनली कनेक्शन तैयार हो रहा है...',
      sandboxNote:
        'अभी सैंडबॉक्स प्रीव्यू चालू है ताकि आप डैशबोर्ड कभी भी देख सकें।',
      connectedToast: (count) =>
        `ऑटो-सिंक जुड़ गया। ${count} ट्रांज़ैक्शन आपके डैशबोर्ड में आ गए हैं।`,
      invalidHandle:
        'कृपया 10 अंकों का मोबाइल नंबर या name@finvu जैसा AA हैंडल लिखें।',
      activePill: (timeText) => `ऑटो-सिंक चालू • पिछली बार ${timeText}`,
      refreshNow: 'अभी रीफ़्रेश करें',
      refreshing: 'सिंक हो रहा है...',
      disconnect: 'सिंक रोकें',
      refreshedToast: (added, skipped) =>
        added > 0
          ? `${added} नए ट्रांज़ैक्शन जुड़े (${skipped} पहले से मौजूद थे)।`
          : `सब अपडेटेड है (${skipped} जाँचे गए, कोई डुप्लीकेट नहीं जुड़ा)।`,
    },
    email: {
      title: 'बैंक ई-स्टेटमेंट ऑटो-फॉरवर्ड',
      badge: 'Gmail में एक बार सेट करें',
      subtitle:
        'बैंक से हर महीने ईमेल आते ही PDF यहाँ अपने आप पढ़ लिया जाता है और तुरंत मेमोरी से हटा दिया जाता है।',
      addressLabel: 'आपका खास इनबाउंड सिंक ईमेल',
      copy: 'कॉपी करें',
      copied: 'कॉपी हो गया',
      step1: 'ऊपर दिया गया PaisaPilot सिंक ईमेल कॉपी करें।',
      step2: 'Gmail में अपने बैंक के मासिक स्टेटमेंट ईमेल के लिए ऑटो-फॉरवर्ड फ़िल्टर जोड़ें।',
      step3: 'वैकल्पिक: PDF खोलने का फ़ॉर्मैट (जैसे NAME+DDMM) यहाँ नोट कर रखें।',
      unlockLabel: 'वैकल्पिक लोकल PDF अनलॉक फ़ॉर्मैट',
      unlockPlaceholder: 'जैसे NAME+DDMM या बड़ा PAN',
      unlockHint: 'सिर्फ़ आपके मौजूदा ब्राउज़र सेशन में रहता है — किसी सर्वर पर सेव नहीं होता।',
      testWebhookCta: 'ईमेल सिंक टेस्ट करें',
      testingWebhook: 'इनबाउंड ईमेल जाँच रहे हैं...',
      webhookSuccess: (added, skipped) =>
        `ईमेल अलर्ट पढ़ा गया: ${added} नए जुड़े, ${skipped} डुप्लीकेट छोड़ दिए गए।`,
    },
    sms: {
      title: 'झटपट SMS / UPI अलर्ट पेस्ट',
      subtitle:
        'महीने के बीच में हिसाब देखना हो? कॉपी किए हुए बैंक SMS या UPI नोटिफिकेशन पेस्ट करें — हम रकम, VPA और 12-अंकों का RRN तुरंत पहचान लेंगे।',
      openButton: 'SMS अलर्ट पेस्ट करें',
      inputLabel: 'बैंक SMS या UPI अलर्ट की लाइनें',
      placeholder:
        'Rs.45.00 debited from A/c XX1234 on 19-12-26 to VPA paytmqr2810@paytm (UPI Ref 609812345678)',
      loadSample: 'उदाहरण SMS भरें',
      parsePreview: 'प्रीव्यू देखें',
      parsing: 'अलर्ट पढ़ रहे हैं...',
      mergeCta: (count) => `${count} ट्रांज़ैक्शन इस महीने में जोड़ें`,
      emptyInput: 'पहले कम से कम एक बैंक SMS या UPI अलर्ट पेस्ट करें।',
      noMatches: 'कोई रकम नहीं मिली। "Rs.45 debited..." जैसी लाइनें पेस्ट करें।',
      previewSummary: (parsed, skipped) =>
        skipped > 0
          ? `${parsed} ट्रांज़ैक्शन मिले (${skipped} लाइनें छोड़ी गईं)।`
          : `${parsed} ट्रांज़ैक्शन जोड़ने के लिए तैयार हैं।`,
      mergedToast: (added, skipped) =>
        `${added} नए ट्रांज़ैक्शन जुड़े • ${skipped} डुप्लीकेट अपने आप हटा दिए गए।`,
      privacyNote: 'अकाउंट और फ़ोन नंबर मास्क कर दिए जाते हैं। कुछ भी बाहर सेव नहीं होता।',
      close: 'बंद करें',
    },
    merge: {
      addedBanner: (added, skipped) =>
        `नए डेटा जुड़ गए: ${added} नए ट्रांज़ैक्शन जोड़े गए${skipped > 0 ? `, ${skipped} डुप्लीकेट छोड़े गए` : ''}। पिछला इतिहास और आपके सेव नियम सुरक्षित हैं।`,
      dismiss: 'बंद करें',
      quickSmsButton: 'SMS पेस्ट करें',
    },
    oneTime: {
      title: 'एक बार PDF अपलोड',
      badge: 'कनेक्ट करने की ज़रूरत नहीं',
      privacyPromise: 'आपका स्टेटमेंट एक बार पढ़ा जाता है और कभी सेव नहीं होता।',
    },
  },
  mr: {
    tabs: {
      autopilot: 'ऑटो-पायलट सिंक',
      smsPaste: 'झटपट SMS / UPI पेस्ट',
      oneTimePdf: 'एकदा PDF अपलोड',
    },
    badge: 'एकदा सेट करा, दरमहा निश्चिंत रहा',
    heading: 'दरमहा PDF डाउनलोड करण्याची कटकट थांबवा',
    subheading:
      'तुम्हाला सोपा वाटेल तो मार्ग निवडा — अकाउंट अ‍ॅग्रीगेटर जोडा, बँक ईमेल ऑटो-फॉरवर्ड करा, SMS पेस्ट करा, किंवा कधीही एक PDF टाका.',
    aa: {
      title: 'अकाउंट अ‍ॅग्रीगेटरद्वारे बँक जोडा',
      badge: 'Setu / Finvu सँडबॉक्स तयार',
      subtitle:
        'RBI च्या सुरक्षित अकाउंट अ‍ॅग्रीगेटरमुळे नवीन व्यवहार आपोआप येतात — पुन्हा पुन्हा PDF डाउनलोड करायची गरज नाही.',
      handleLabel: 'मोबाईल नंबर किंवा AA हँडल',
      handlePlaceholder: '9876543210 किंवा name@finvu',
      bankLabel: 'मुख्य बँक',
      consentTitle: 'स्पष्ट रीड-ओन्ली संमती अटी',
      consentBullet1: 'फक्त व्यवहार वाचतो — पासवर्ड किंवा PIN कधीही विचारत नाही',
      consentBullet2: 'कधीही एका टॅपमध्ये संमती रद्द करा',
      consentBullet3: 'पैसे कधीही हलवले जात नाहीत — फक्त पाहण्यासाठी',
      connectCta: 'सुरक्षितपणे जोडा (रीड-ओन्ली)',
      connecting: 'रीड-ओन्ली जोडणी होत आहे...',
      sandboxNote:
        'सध्या सँडबॉक्स प्रीव्यू सुरू आहे जेणेकरून तुम्ही डॅशबोर्ड कधीही तपासू शकाल.',
      connectedToast: (count) =>
        `ऑटो-सिंक जोडले गेले. ${count} व्यवहार तुमच्या डॅशबोर्डवर आले आहेत.`,
      invalidHandle:
        'कृपया 10 अंकी मोबाईल नंबर किंवा name@finvu सारखा AA हँडल टाका.',
      activePill: (timeText) => `ऑटो-सिंक सुरू • शेवटचे सिंक ${timeText}`,
      refreshNow: 'आत्ता रिफ्रेश करा',
      refreshing: 'सिंक होत आहे...',
      disconnect: 'सिंक थांबवा',
      refreshedToast: (added, skipped) =>
        added > 0
          ? `${added} नवीन व्यवहार जोडले (${skipped} आधीच अद्ययावत होते).`
          : `सर्व अद्ययावत आहे (${skipped} तपासले, डुप्लीकेट जोडले नाहीत).`,
    },
    email: {
      title: 'बँक ई-स्टेटमेंट ऑटो-फॉरवर्ड',
      badge: 'Gmail मध्ये एकदा सेट करा',
      subtitle:
        'बँकेचे मासिक ईमेल आल्यावर PDF येथे आपोआप मेमरीत वाचले जाते आणि लगेच काढून टाकले जाते.',
      addressLabel: 'तुमचा खास इनबाउंड सिंक ईमेल',
      copy: 'कॉपी करा',
      copied: 'कॉपी झाले',
      step1: 'वर दिलेला PaisaPilot सिंक ईमेल कॉपी करा.',
      step2: 'Gmail मध्ये बँकेच्या मासिक स्टेटमेंट ईमेलसाठी ऑटो-फॉरवर्ड फिल्टर जोडा.',
      step3: 'ऐच्छिक: PDF अनलॉक फॉरमॅट (उदा. NAME+DDMM) लक्षात ठेवा.',
      unlockLabel: 'ऐच्छिक लोकल PDF अनलॉक फॉरमॅट',
      unlockPlaceholder: 'उदा. NAME+DDMM किंवा PAN',
      unlockHint: 'फक्त तुमच्या सध्याच्या ब्राउझर सेशनमध्ये राहतो — सर्व्हरवर सेव्ह होत नाही.',
      testWebhookCta: 'ईमेल सिंक तपासा',
      testingWebhook: 'इनबाउंड ईमेल तपासत आहोत...',
      webhookSuccess: (added, skipped) =>
        `ईमेल अलर्ट वाचला गेला: ${added} नवीन जोडले, ${skipped} डुप्लीकेट वगळले.`,
    },
    sms: {
      title: 'झटपट SMS / UPI अलर्ट पेस्ट',
      subtitle:
        'महिन्याच्या मध्यात हिशोब हवा आहे? कॉपी केलेले बँक SMS किंवा UPI मेसेज पेस्ट करा — रक्कम, VPA आणि 12 अंकी RRN लगेच ओळखले जातात.',
      openButton: 'SMS अलर्ट पेस्ट करा',
      inputLabel: 'बँक SMS किंवा UPI अलर्ट ओळी',
      placeholder:
        'Rs.45.00 debited from A/c XX1234 on 19-12-26 to VPA paytmqr2810@paytm (UPI Ref 609812345678)',
      loadSample: 'उदाहरण SMS भरा',
      parsePreview: 'प्रीव्यू पहा',
      parsing: 'अलर्ट वाचत आहोत...',
      mergeCta: (count) => `${count} व्यवहार या महिन्यात जोडा`,
      emptyInput: 'आधी किमान एक बँक SMS किंवा UPI अलर्ट पेस्ट करा.',
      noMatches: 'कोणतीही रक्कम सापडली नाही. "Rs.45 debited..." सारख्या ओळी पेस्ट करा.',
      previewSummary: (parsed, skipped) =>
        skipped > 0
          ? `${parsed} व्यवहार सापडले (${skipped} ओळी वगळल्या).`
          : `${parsed} व्यवहार जोडण्यासाठी तयार आहेत.`,
      mergedToast: (added, skipped) =>
        `${added} नवीन व्यवहार जोडले • ${skipped} डुप्लीकेट आपोआप वगळले.`,
      privacyNote: 'खाते आणि फोन नंबर मास्क केले जातात. बाहेर काहीही सेव्ह केले जात नाही.',
      close: 'बंद करा',
    },
    merge: {
      addedBanner: (added, skipped) =>
        `नवीन व्यवहार जोडले: ${added} नवीन${skipped > 0 ? `, ${skipped} डुप्लीकेट वगळले` : ''}. आधीचा इतिहास आणि नियम सुरक्षित आहेत.`,
      dismiss: 'बंद करा',
      quickSmsButton: 'SMS पेस्ट करा',
    },
    oneTime: {
      title: 'एकदा PDF अपलोड',
      badge: 'जोडणीची गरज नाही',
      privacyPromise: 'तुमचे स्टेटमेंट एकदाच वाचले जाते आणि कधीही सेव्ह केले जात नाही.',
    },
  },
};

export interface AutopilotOnboardingCopy {
  badge: string;
  headline: string;
  steps: {
    step1: string;
    step2: string;
    step3: string;
  };
  phone: {
    eyebrow: string;
    title: string;
    subtitle: string;
    inputLabel: string;
    inputPlaceholder: string;
    sendOtp: string;
    sendingOtp: string;
    invalidMobile: string;
    otpLabel: string;
    otpPlaceholder: string;
    sandboxOtpHint: (code: string) => string;
    discoveredTitle: string;
    consentTitle: string;
    verifyCta: string;
    verifying: string;
    invalidOtp: string;
    resendOtp: string;
    changeNumber: string;
    linkedBadge: string;
    linkedSummary: (maskedPhone: string, bank: string, count: number) => string;
    sandboxBadge: string;
    errorRetry: string;
  };
  gmail: {
    eyebrow: string;
    title: string;
    subtitle: string;
    emailLabel: string;
    emailPlaceholder: string;
    connectButton: string;
    connecting: string;
    syncing: string;
    liveOAuthToggleLabel: string;
    liveOAuthHintReady: string;
    liveOAuthHintDemo: string;
    instantSyncBadge: string;
    progressStep1: (email: string) => string;
    progressStep2: string;
    progressStep3: string;
    sandboxToggleLabel: string;
    sandboxToggleHint: string;
    sandboxAutoHint: string;
    simulateButton: string;
    allowedSendersLabel: string;
    neverReadsPersonal: string;
    linkedBadge: string;
    linkedSummary: (emailLabel: string, alertsCount: number, scanned: number) => string;
    emptyAlerts: string;
    authCancelled: string;
    reauthPrompt: string;
    disconnectGmail: string;
    retry: string;
  };
  imap: {
    badge: string;
    subtitle: string;
    fetchButton: string;
    step1: string;
    step2: string;
    step3: string;
    foundTitle: (count: number) => string;
    lockedBadge: string;
    passwordLabel: string;
    passwordPlaceholder: string;
    parseButton: string;
    parsingLabel: string;
    emptyTitle: string;
    emptyBody: string;
    retryButton: string;
    sandboxFallback: string;
    clearList: string;
    invalidEmail: string;
    emailHint: string;
    notConfiguredNote: string;
    scannedSummary: (scanned: number) => string;
  };
  actions: {
    openDashboard: string;
    tryDemo: string;
    demoNote: string;
    readyNote: (count: number) => string;
    linkHint: string;
  };
  privacy: {
    footerText: string;
    card1Title: string;
    card1Body: string;
    card2Title: string;
    card2Body: string;
    card3Title: string;
    card3Body: string;
  };
  pill: {
    autoSyncOn: string;
    linkedBoth: (maskedPhone: string) => string;
    linkedPhoneOnly: (maskedPhone: string) => string;
    linkedGmailOnly: string;
    refresh: string;
    refreshing: string;
    disconnect: string;
    disconnectConfirm: string;
    refreshedToast: (added: number, skipped: number) => string;
    disconnectedToast: string;
    balanceVerified: string;
  };
}

export const AUTOPILOT_ONBOARDING_COPY: Record<Language, AutopilotOnboardingCopy> = {
  en: {
    badge: 'Gmail auto-sync • Zero manual PDFs',
    headline: 'Put Your Money on Autopilot',
    steps: {
      step1: 'Connect Gmail',
      step2: 'Auto-Track',
      step3: 'Plan',
    },
    phone: {
      eyebrow: 'Step 1',
      title: 'Bank-Linked Mobile Number',
      subtitle: 'Optional backup.',
      inputLabel: '10-digit mobile number',
      inputPlaceholder: '98765 43210',
      sendOtp: 'Send OTP',
      sendingOtp: 'Sending OTP...',
      invalidMobile: 'Enter a valid 10-digit Indian mobile number starting with 6–9.',
      otpLabel: 'Enter 6-digit OTP',
      otpPlaceholder: '123456',
      sandboxOtpHint: (code) => `Sandbox mode active — use OTP ${code} to verify.`,
      discoveredTitle: 'Discovered bank accounts',
      consentTitle: 'Read-only consent summary',
      verifyCta: 'Verify & Link Bank',
      verifying: 'Verifying...',
      invalidOtp: 'Please enter the 6-digit OTP sent to your number.',
      resendOtp: 'Resend OTP',
      changeNumber: 'Change number',
      linkedBadge: 'Linked',
      linkedSummary: (maskedPhone, bank, count) =>
        `${maskedPhone} · ${bank} · ${count} verified entries`,
      sandboxBadge: 'Sandbox ready',
      errorRetry: 'Could not complete verification. Please try again.',
    },
    gmail: {
      eyebrow: 'Read-only bank alerts',
      title: 'Connect Bank-Linked Gmail',
      subtitle:
        'Automatically captures debit & credit alerts (including ₹15–₹200 auto, chai, and breakfast UPI spends) with exact IST timestamps and verified closing balances.',
      emailLabel: 'Bank-linked Gmail address',
      emailPlaceholder: 'you@gmail.com',
      connectButton: 'Continue with Gmail',
      connecting: 'Connecting Gmail...',
      syncing: 'Scanning bank statements & alerts...',
      liveOAuthToggleLabel: 'Live Google OAuth',
      liveOAuthHintReady:
        'Live Google Cloud OAuth is configured. Turn this on to sign in with your real inbox.',
      liveOAuthHintDemo:
        'Runs in instant preview mode when GOOGLE_CLIENT_ID is not configured—zero popups, ready for live demo.',
      instantSyncBadge: 'Instant sync ready',
      progressStep1: (email) => `Connecting to ${email} (read-only)...`,
      progressStep2:
        'Scanning Indian bank PDF statements & UPI alerts (HDFC, ICICI, SBI, Axis, Kotak, Paytm)...',
      progressStep3:
        'Grouping daily micro-spends (auto, chai, breakfast) & verifying balance...',
      sandboxToggleLabel: 'Preview with sandbox bank alerts',
      sandboxToggleHint:
        'Try realistic HDFC, ICICI, SBI, Kotak, YES Bank & Paytm alerts anytime without signing in.',
      sandboxAutoHint:
        'Instant Demo Sync is ready—click Continue with Gmail to load realistic statements with zero popups.',
      simulateButton: 'Load Sandbox Bank Alerts',
      allowedSendersLabel: 'Strictly scoped to Indian bank statements & UPI alert senders only:',
      neverReadsPersonal: 'Personal emails, chats, and OTPs are never read or stored.',
      linkedBadge: 'Connected',
      linkedSummary: (emailLabel, alertsCount, scanned) =>
        `${emailLabel} · ${alertsCount} bank alerts matched from ${scanned} scanned`,
      emptyAlerts:
        'Gmail connected, but no bank or UPI alert emails were found in the last 60 days from supported senders. You can preview with sandbox alerts or explore demo data below.',
      authCancelled: 'Gmail sign-in was cancelled or blocked. Please allow pop-ups and try again.',
      reauthPrompt: 'Your Gmail permission expired. Please reconnect to refresh alerts.',
      disconnectGmail: 'Disconnect Gmail',
      retry: 'Try again',
    },
    imap: {
      badge: 'Gmail IMAP (read-only)',
      subtitle:
        'Enter your bank-linked Gmail address to scan recent bank statement PDFs in memory. Attachments are read once and never stored.',
      fetchButton: 'Fetch Bank Statements from Gmail',
      step1: 'Connecting to Gmail inbox...',
      step2: 'Scanning for bank statement PDFs...',
      step3: 'Preparing your statements...',
      foundTitle: (count) =>
        `Found ${count} bank statement PDF${count === 1 ? '' : 's'}`,
      lockedBadge: 'Password protected',
      passwordLabel: 'PDF password (optional)',
      passwordPlaceholder: 'Enter unlock password if locked',
      parseButton: 'Parse & Open Dashboard',
      parsingLabel: 'Reading statement & verifying balance...',
      emptyTitle: 'No bank statement PDFs found',
      emptyBody:
        'We scanned your recent inbox (last 365 days) and found no matching PDF attachments from Indian banks. You can retry or load sandbox bank alerts to explore right away.',
      retryButton: 'Retry',
      sandboxFallback: 'Load Sandbox Bank Alerts',
      clearList: 'Use another email',
      invalidEmail: 'Please enter a valid Gmail address (like you@gmail.com).',
      emailHint: 'Read-only access using your server Gmail App Password.',
      notConfiguredNote:
        'Gmail IMAP secrets are not configured in the server environment yet. You can load sandbox bank alerts below to preview the full dashboard immediately.',
      scannedSummary: (scanned) => `Scanned ${scanned} recent emails`,
    },
    actions: {
      openDashboard: 'Open My Dashboard',
      tryDemo: 'Try demo data',
      demoNote: 'Explore immediately with realistic Indian transactions — nothing connected.',
      readyNote: (count) => `${count} deduplicated transactions ready to explore.`,
      linkHint: 'Connect your bank-linked Gmail above, or explore with demo data.',
    },
    privacy: {
      footerText:
        '100% read-only. PaisaPilot only reads bank and UPI alert emails—never personal emails—and you can disconnect in one tap.',
      card1Title: 'Instant UPI & micro-spends',
      card1Body:
        'Extracts ₹15–₹200 chai, breakfast, and auto-rickshaw alerts with exact IST timestamps and UPI VPA handles automatically.',
      card2Title: 'Only bank alert senders',
      card2Body:
        'Queries are locked strictly to Indian bank and UPI domains. Personal emails stay completely untouched.',
      card3Title: 'One-tap disconnect',
      card3Body:
        'Your Google session stays strictly on the server in a secure session cookie and clears immediately when you disconnect.',
    },
    pill: {
      autoSyncOn: 'Auto-sync on',
      linkedBoth: (maskedPhone) => `Linked to ${maskedPhone} & Gmail`,
      linkedPhoneOnly: (maskedPhone) => `Linked to ${maskedPhone}`,
      linkedGmailOnly: 'Linked to Gmail',
      refresh: 'Refresh',
      refreshing: 'Syncing...',
      disconnect: 'Disconnect Gmail',
      disconnectConfirm: 'Disconnect Gmail and clear this session?',
      refreshedToast: (added, skipped) =>
        added > 0
          ? `Synced ${added} new ${added === 1 ? 'entry' : 'entries'} from Gmail (${skipped} already up to date).`
          : `All caught up — ${skipped} Gmail alerts checked, zero duplicates added.`,
      disconnectedToast: 'Gmail disconnected and session tokens cleared.',
      balanceVerified: 'Balance verified',
    },
  },
  hi: {
    badge: 'Gmail ऑटो-सिंक • बिना PDF झंझट के',
    headline: 'अपने पैसों को ऑटोपायलट पर रखें',
    steps: {
      step1: 'Gmail जोड़ें',
      step2: 'ऑटो-ट्रैक',
      step3: 'प्लान',
    },
    phone: {
      eyebrow: 'चरण 1',
      title: 'बैंक से जुड़ा मोबाइल नंबर',
      subtitle: 'वैकल्पिक।',
      inputLabel: '10 अंकों का मोबाइल नंबर',
      inputPlaceholder: '98765 43210',
      sendOtp: 'OTP भेजें',
      sendingOtp: 'OTP भेजा जा रहा है...',
      invalidMobile: 'कृपया 6–9 से शुरू होने वाला सही 10 अंकों का मोबाइल नंबर डालें।',
      otpLabel: '6 अंकों का OTP दर्ज करें',
      otpPlaceholder: '123456',
      sandboxOtpHint: (code) => `सैंडबॉक्स मोड चालू है — OTP ${code} डालें।`,
      discoveredTitle: 'मिले हुए बैंक खाते',
      consentTitle: 'रीड-ओनली सहमति सारांश',
      verifyCta: 'सत्यापित करें',
      verifying: 'जाँच हो रही है...',
      invalidOtp: 'कृपया 6 अंकों का सही OTP दर्ज करें।',
      resendOtp: 'OTP दोबारा भेजें',
      changeNumber: 'नंबर बदलें',
      linkedBadge: 'जुड़ा हुआ',
      linkedSummary: (maskedPhone, bank, count) =>
        `${maskedPhone} · ${bank} · ${count} वेरिफ़ाइड प्रविष्टियाँ`,
      sandboxBadge: 'सैंडबॉक्स तैयार',
      errorRetry: 'सत्यापन पूरा नहीं हो पाया। कृपया फिर कोशिश करें।',
    },
    gmail: {
      eyebrow: 'रीड-ओनली बैंक अलर्ट',
      title: 'बैंक से जुड़ा Gmail जोड़ें',
      subtitle:
        'सुबह के नाश्ते, चाय और शाम के ऑटो जैसे ₹15–₹200 के UPI अलर्ट सही IST समय और वेरिफ़ाइड बैलेंस के साथ अपने आप जोड़ता है।',
      emailLabel: 'बैंक से जुड़ा Gmail पता',
      emailPlaceholder: 'you@gmail.com',
      connectButton: 'Gmail से आगे बढ़ें',
      connecting: 'Gmail जोड़ा जा रहा है...',
      syncing: 'बैंक स्टेटमेंट और अलर्ट पढ़े जा रहे हैं...',
      liveOAuthToggleLabel: 'लाइव Google OAuth',
      liveOAuthHintReady:
        'लाइव Google Cloud OAuth तैयार है। असली इनबॉक्स से जोड़ने के लिए इसे चालू करें।',
      liveOAuthHintDemo:
        'GOOGLE_CLIENT_ID सेट न होने पर इंस्टेंट डेमो सिंक चलता है — बिना किसी पॉप-अप के।',
      instantSyncBadge: 'इंस्टेंट सिंक तैयार',
      progressStep1: (email) => `${email} से रीड-ओनली कनेक्शन बन रहा है...`,
      progressStep2:
        'भारतीय बैंक PDF स्टेटमेंट और UPI अलर्ट स्कैन हो रहे हैं (HDFC, ICICI, SBI, Axis, Kotak, Paytm)...',
      progressStep3:
        'रोज़ के छोटे खर्च (ऑटो, चाय, नाश्ता) ग्रुप कर बैलेंस वेरिफ़ाई हो रहा है...',
      sandboxToggleLabel: 'सैंडबॉक्स बैंक अलर्ट से प्रीव्यू देखें',
      sandboxToggleHint: 'बिना साइन-इन किए असली जैसे HDFC, ICICI, SBI, Kotak, YES Bank और Paytm अलर्ट देखें।',
      sandboxAutoHint:
        'इंस्टेंट डेमो सिंक तैयार है — बिना पॉप-अप के तुरंत डैशबोर्ड खोलने के लिए Gmail से आगे बढ़ें।',
      simulateButton: 'सैंडबॉक्स बैंक अलर्ट लोड करें',
      allowedSendersLabel: 'सिर्फ़ भारतीय बैंक स्टेटमेंट और UPI अलर्ट ईमेल तक सीमित:',
      neverReadsPersonal: 'निजी ईमेल, चैट और OTP कभी नहीं पढ़े या सेव किए जाते।',
      linkedBadge: 'जुड़ा हुआ',
      linkedSummary: (emailLabel, alertsCount, scanned) =>
        `${emailLabel} · ${scanned} में से ${alertsCount} बैंक अलर्ट मिले`,
      emptyAlerts:
        'Gmail जुड़ गया, लेकिन पिछले 60 दिनों में समर्थित बैंकों से कोई अलर्ट ईमेल नहीं मिला। नीचे सैंडबॉक्स अलर्ट या डेमो डेटा देखें।',
      authCancelled: 'Gmail साइन-इन रद्द या ब्लॉक हो गया। कृपया पॉप-अप अनुमति दें और फिर कोशिश करें।',
      reauthPrompt: 'Gmail अनुमति की अवधि समाप्त हो गई है। कृपया फिर से जोड़ें।',
      disconnectGmail: 'Gmail हटाएँ',
      retry: 'फिर कोशिश करें',
    },
    imap: {
      badge: 'Gmail IMAP (रीड-ओनली)',
      subtitle:
        'हाल के बैंक स्टेटमेंट PDF को सीधे मेमोरी में खोजने के लिए अपना बैंक से जुड़ा Gmail पता डालें। फ़ाइलें केवल एक बार पढ़ी जाती हैं और कभी सेव नहीं होतीं।',
      fetchButton: 'Gmail से बैंक स्टेटमेंट लाएँ',
      step1: 'Gmail इनबॉक्स से जुड़ रहे हैं...',
      step2: 'बैंक स्टेटमेंट PDF खोज रहे हैं...',
      step3: 'आपके स्टेटमेंट तैयार कर रहे हैं...',
      foundTitle: (count) => `${count} बैंक स्टेटमेंट PDF मिले`,
      lockedBadge: 'पासवर्ड से सुरक्षित',
      passwordLabel: 'PDF पासवर्ड (वैकल्पिक)',
      passwordPlaceholder: 'अगर लॉक हो तो अनलॉक पासवर्ड डालें',
      parseButton: 'पढ़ें और डैशबोर्ड खोलें',
      parsingLabel: 'स्टेटमेंट पढ़ा जा रहा है और बैलेंस जाँचा जा रहा है...',
      emptyTitle: 'कोई बैंक स्टेटमेंट PDF नहीं मिला',
      emptyBody:
        'पिछले 365 दिनों के ईमेल जाँचे गए, लेकिन भारतीय बैंकों से कोई PDF स्टेटमेंट नहीं मिला। फिर से कोशिश करें या सैंडबॉक्स बैंक अलर्ट लोड करें।',
      retryButton: 'फिर कोशिश करें',
      sandboxFallback: 'सैंडबॉक्स बैंक अलर्ट लोड करें',
      clearList: 'दूसरा ईमेल उपयोग करें',
      invalidEmail: 'कृपया सही Gmail पता दर्ज करें (जैसे you@gmail.com)।',
      emailHint: 'सर्वर के Gmail App Password के ज़रिए सुरक्षित रीड-ओनली पहुँच।',
      notConfiguredNote:
        'सर्वर में Gmail IMAP सेटिंग्स अभी उपलब्ध नहीं हैं। पूरा डैशबोर्ड तुरंत देखने के लिए नीचे सैंडबॉक्स बैंक अलर्ट लोड करें।',
      scannedSummary: (scanned) => `${scanned} हाल के ईमेल जाँचे गए`,
    },
    actions: {
      openDashboard: 'मेरा डैशबोर्ड खोलें',
      tryDemo: 'डेमो डेटा आज़माएँ',
      demoNote: 'बिना कुछ जोड़े असली जैसे भारतीय डेटा के साथ तुरंत देखें।',
      readyNote: (count) => `${count} बिना डुप्लीकेट प्रविष्टियाँ तैयार हैं।`,
      linkHint: 'ऊपर अपना बैंक-लिंक्ड Gmail जोड़ें या डेमो डेटा के साथ देखें।',
    },
    privacy: {
      footerText:
        '100% रीड-ओनली। PaisaPilot केवल बैंक और UPI अलर्ट पढ़ता है — निजी ईमेल कभी नहीं — और आप एक टैप में डिस्कनेक्ट कर सकते हैं।',
      card1Title: 'तुरंत UPI और छोटे खर्च',
      card1Body: '₹15–₹200 की चाय, नाश्ता और ऑटो के अलर्ट सही समय और UPI हैंडल के साथ पहचानता है।',
      card2Title: 'सिर्फ़ बैंक अलर्ट प्रेषक',
      card2Body: 'Gmail खोज केवल बैंक और UPI अलर्ट डोमेन तक सीमित है। निजी ईमेल सुरक्षित रहते हैं।',
      card3Title: 'एक टैप में डिस्कनेक्ट',
      card3Body: 'आपका Google सेशन सिर्फ़ सर्वर के सुरक्षित कुकी में रहता है और डिस्कनेक्ट करते ही हट जाता है।',
    },
    pill: {
      autoSyncOn: 'ऑटो-सिंक चालू',
      linkedBoth: (maskedPhone) => `${maskedPhone} और Gmail से जुड़ा`,
      linkedPhoneOnly: (maskedPhone) => `${maskedPhone} से जुड़ा`,
      linkedGmailOnly: 'Gmail से जुड़ा',
      refresh: 'रीफ़्रेश',
      refreshing: 'सिंक हो रहा है...',
      disconnect: 'Gmail डिस्कनेक्ट करें',
      disconnectConfirm: 'क्या आप Gmail हटाकर यह सेशन साफ़ करना चाहते हैं?',
      refreshedToast: (added, skipped) =>
        added > 0
          ? `Gmail से ${added} नई प्रविष्टियाँ जुड़ीं (${skipped} पहले से अपडेटेड थीं)।`
          : `सब अपडेटेड है — ${skipped} अलर्ट जाँचे गए, कोई डुप्लीकेट नहीं जुड़ा।`,
      disconnectedToast: 'Gmail डिस्कनेक्ट कर दिया गया और सेशन साफ़ हो गया।',
      balanceVerified: 'बैलेंस वेरिफ़ाइड',
    },
  },
  mr: {
    badge: 'Gmail ऑटो-सिंक • PDF शिवाय',
    headline: 'तुमचे पैसे ऑटोपायलटवर ठेवा',
    steps: {
      step1: 'Gmail जोडा',
      step2: 'ऑटो-ट्रॅक',
      step3: 'प्लॅन',
    },
    phone: {
      eyebrow: 'टप्पा 1',
      title: 'बँकेशी जोडलेला मोबाईल नंबर',
      subtitle: 'ऐच्छिक.',
      inputLabel: '10 अंकी मोबाईल नंबर',
      inputPlaceholder: '98765 43210',
      sendOtp: 'OTP पाठवा',
      sendingOtp: 'OTP पाठवत आहोत...',
      invalidMobile: 'कृपया 6–9 ने सुरू होणारा वैध 10 अंकी मोबाईल नंबर टाका.',
      otpLabel: '6 अंकी OTP टाका',
      otpPlaceholder: '123456',
      sandboxOtpHint: (code) => `सँडबॉक्स मोड सुरू आहे — OTP ${code} टाका.`,
      discoveredTitle: 'सापडलेली बँक खाती',
      consentTitle: 'रीड-ओन्ली संमती सारांश',
      verifyCta: 'तपासा',
      verifying: 'तपासणी सुरू आहे...',
      invalidOtp: 'कृपया 6 अंकी योग्य OTP टाका.',
      resendOtp: 'OTP पुन्हा पाठवा',
      changeNumber: 'नंबर बदला',
      linkedBadge: 'जोडलेले',
      linkedSummary: (maskedPhone, bank, count) =>
        `${maskedPhone} · ${bank} · ${count} वेरिफाईड नोंदी`,
      sandboxBadge: 'सँडबॉक्स तयार',
      errorRetry: 'तपासणी पूर्ण झाली नाही. कृपया पुन्हा प्रयत्न करा.',
    },
    gmail: {
      eyebrow: 'रीड-ओन्ली बँक अलर्ट',
      title: 'बँकेशी जोडलेले Gmail जोडा',
      subtitle:
        'सकाळचा नाश्ता, चहा आणि संध्याकाळच्या रिक्षाचे ₹15–₹200 चे UPI अलर्ट अचूक IST वेळेसह व वेरिफाईड बॅलन्ससह आपोआप जोडते.',
      emailLabel: 'बँकेशी जोडलेला Gmail पत्ता',
      emailPlaceholder: 'you@gmail.com',
      connectButton: 'Gmail ने पुढे जा',
      connecting: 'Gmail जोडत आहोत...',
      syncing: 'बँक स्टेटमेंट आणि अलर्ट तपासत आहोत...',
      liveOAuthToggleLabel: 'लाइव्ह Google OAuth',
      liveOAuthHintReady:
        'लाइव्ह Google Cloud OAuth तयार आहे. खऱ्या इनबॉक्ससाठी हे सुरू करा.',
      liveOAuthHintDemo:
        'GOOGLE_CLIENT_ID सेट नसल्यास इन्स्टंट डेमो सिंक चालते — कोणत्याही पॉप-अपशिवाय.',
      instantSyncBadge: 'इन्स्टंट सिंक तयार',
      progressStep1: (email) => `${email} शी रीड-ओन्ली जोडणी होत आहे...`,
      progressStep2:
        'भारतीय बँक PDF स्टेटमेंट आणि UPI अलर्ट स्कॅन करत आहोत (HDFC, ICICI, SBI, Axis, Kotak, Paytm)...',
      progressStep3:
        'दैनंदिन छोटे खर्च (रिक्षा, चहा, नाश्ता) एकत्र करून बॅलन्स तपासत आहोत...',
      sandboxToggleLabel: 'सँडबॉक्स बँक अलर्टसह प्रीव्यू पहा',
      sandboxToggleHint: 'साइन-इन न करता HDFC, ICICI, SBI, Kotak, YES Bank आणि Paytm अलर्ट लगेच पहा.',
      sandboxAutoHint:
        'इन्स्टंट डेमो सिंक तयार आहे — पॉप-अपशिवाय डॅशबोर्ड उघडण्यासाठी Gmail ने पुढे जा.',
      simulateButton: 'सँडबॉक्स बँक अलर्ट लोड करा',
      allowedSendersLabel: 'फक्त भारतीय बँक स्टेटमेंट आणि UPI अलर्ट ईमेलपुरते मर्यादित:',
      neverReadsPersonal: 'खाजगी ईमेल, चॅट किंवा OTP कधीही वाचले किंवा सेव्ह केले जात नाहीत.',
      linkedBadge: 'जोडलेले',
      linkedSummary: (emailLabel, alertsCount, scanned) =>
        `${emailLabel} · ${scanned} पैकी ${alertsCount} बँक अलर्ट सापडले`,
      emptyAlerts:
        'Gmail जोडले गेले, पण गेल्या 60 दिवसांत समर्थित बँकांकडून कोणताही अलर्ट ईमेल सापडला नाही. खाली सँडबॉक्स अलर्ट किंवा डेमो डेटा पहा.',
      authCancelled: 'Gmail साइन-इन रद्द किंवा ब्लॉक झाले. कृपया पॉप-अपला परवानगी देऊन पुन्हा प्रयत्न करा.',
      reauthPrompt: 'Gmail परवानगीची मुदत संपली आहे. कृपया पुन्हा जोडा.',
      disconnectGmail: 'Gmail काढा',
      retry: 'पुन्हा प्रयत्न करा',
    },
    imap: {
      badge: 'Gmail IMAP (रीड-ओन्ली)',
      subtitle:
        'अलीकडील बँक स्टेटमेंट PDF थेट मेमरीत शोधण्यासाठी तुमचा बँकेशी जोडलेला Gmail पत्ता टाका. फाईल्स फक्त एकदाच वाचल्या जातात आणि कधीही सेव्ह केल्या जात नाहीत.',
      fetchButton: 'Gmail मधून बँक स्टेटमेंट आणा',
      step1: 'Gmail इनबॉक्सशी जोडत आहोत...',
      step2: 'बँक स्टेटमेंट PDF शोधत आहोत...',
      step3: 'तुमचे स्टेटमेंट तयार करत आहोत...',
      foundTitle: (count) => `${count} बँक स्टेटमेंट PDF सापडले`,
      lockedBadge: 'पासवर्डने सुरक्षित',
      passwordLabel: 'PDF पासवर्ड (ऐच्छिक)',
      passwordPlaceholder: 'लॉक असल्यास अनलॉक पासवर्ड टाका',
      parseButton: 'वाचा आणि डॅशबोर्ड उघडा',
      parsingLabel: 'स्टेटमेंट वाचत आहोत आणि बॅलन्स तपासत आहोत...',
      emptyTitle: 'कोणतेही बँक स्टेटमेंट PDF सापडले नाही',
      emptyBody:
        'गेल्या 365 दिवसांचे ईमेल तपासले, परंतु भारतीय बँकांचे कोणतेही PDF स्टेटमेंट सापडले नाही. पुन्हा प्रयत्न करा किंवा सँडबॉक्स बँक अलर्ट लोड करा.',
      retryButton: 'पुन्हा प्रयत्न करा',
      sandboxFallback: 'सँडबॉक्स बँक अलर्ट लोड करा',
      clearList: 'वेगळा ईमेल वापरा',
      invalidEmail: 'कृपया वैध Gmail पत्ता टाका (उदा. you@gmail.com).',
      emailHint: 'सर्व्हरवरील Gmail App Password वापरून सुरक्षित रीड-ओन्ली प्रवेश.',
      notConfiguredNote:
        'सर्व्हरवर Gmail IMAP सेटिंग्स अद्याप उपलब्ध नाहीत. डॅशबोर्ड लगेच पाहण्यासाठी खाली सँडबॉक्स बँक अलर्ट लोड करा.',
      scannedSummary: (scanned) => `${scanned} अलीकडील ईमेल तपासले`,
    },
    actions: {
      openDashboard: 'माझा डॅशबोर्ड उघडा',
      tryDemo: 'डेमो डेटा पहा',
      demoNote: 'काहीही न जोडता खऱ्यासारख्या भारतीय व्यवहारांसह लगेच पहा.',
      readyNote: (count) => `${count} डुप्लीकेटविरहित नोंदी पाहण्यासाठी तयार आहेत.`,
      linkHint: 'वर तुमचे बँक-लिंक्ड Gmail जोडा किंवा डेमो डेटासह पहा.',
    },
    privacy: {
      footerText:
        '100% रीड-ओन्ली. PaisaPilot फक्त बँक आणि UPI अलर्ट वाचतो — खाजगी ईमेल कधीही नाही — आणि तुम्ही एका टॅपमध्ये डिस्कनेक्ट करू शकता.',
      card1Title: 'त्वरित UPI आणि छोटे खर्च',
      card1Body: '₹15–₹200 चे चहा, नाश्ता आणि रिक्षा अलर्ट अचूक वेळेसह व UPI हँडलसह टिपतो.',
      card2Title: 'फक्त बँक अलर्ट प्रेषक',
      card2Body: 'Gmail शोध फक्त बँक व UPI अलर्ट डोमेनपुरता मर्यादित आहे. खाजगी मेल सुरक्षित राहतात.',
      card3Title: 'एका टॅपमध्ये डिस्कनेक्ट',
      card3Body: 'तुमचे Google सेशन फक्त सर्व्हरवर सुरक्षित कुकीमध्ये राहते आणि डिस्कनेक्ट केल्यावर लगेच काढले जाते.',
    },
    pill: {
      autoSyncOn: 'ऑटो-सिंक सुरू',
      linkedBoth: (maskedPhone) => `${maskedPhone} आणि Gmail शी जोडलेले`,
      linkedPhoneOnly: (maskedPhone) => `${maskedPhone} शी जोडलेले`,
      linkedGmailOnly: 'Gmail शी जोडलेले',
      refresh: 'रिफ्रेश',
      refreshing: 'सिंक होत आहे...',
      disconnect: 'Gmail डिस्कनेक्ट करा',
      disconnectConfirm: 'Gmail डिस्कनेक्ट करून हे सेशन साफ करायचे का?',
      refreshedToast: (added, skipped) =>
        added > 0
          ? `Gmail मधून ${added} नवीन नोंदी जोडल्या (${skipped} आधीच अद्ययावत होत्या).`
          : `सर्व अद्ययावत आहे — ${skipped} अलर्ट तपासले, डुप्लीकेट जोडले नाही.`,
      disconnectedToast: 'Gmail डिस्कनेक्ट झाले आणि सेशन साफ झाले.',
      balanceVerified: 'बॅलन्स वेरिफाईड',
    },
  },
};
