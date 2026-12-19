import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  AlertTriangle,
  BarChart3,
  CheckCircle2,
  Flame,
  Info,
  LayoutGrid,
  List,
  LogOut,
  MessageCircle,
  RefreshCw,
  Target,
  Trash2,
} from 'lucide-react';
import { analyzeStatement, buildCoachSummary, calculateGoalPlan } from '@shared/analyze';
import { DEFAULT_USER_MODE, type UserMode } from '@shared/coachModes';
import {
  ENVELOPE_CATEGORY_KEYS,
  buildEnvelopeAnalyticsContext,
  buildInitialEnvelopeData,
  computeRangeMetrics,
  detectSurplusSnapshot,
} from '@shared/envelopes';
import { formatINR } from '@shared/format';
import {
  buildAnonymisedCoachSummary,
  buildEnhancedSummary,
  exportRulesJson,
  normalizePayeeKey,
  parseRulesJson,
  type ManualCashExpense,
  type PayeeRuleMap,
  type ReviewCategoryKey,
} from '@shared/smart-categories';
import { buildTrendsData } from '@shared/trends';
import type {
  ApiErrorCode,
  CategoryId,
  CategoryOverrides,
  ChatMessage,
  CoachPersonaMode,
  EnvelopeBudgetMap,
  EnvelopeCategoryKey,
  ExtractedStatement,
  GoalInput,
  Language,
  MonthlyEnvelopeRecord,
  StatementAnalysis,
} from '@shared/types';
import { CAConnectModal } from '@src/components/CAConnectModal';
import { CoachView } from '@src/components/CoachView';
import { ErrorBoundary } from '@src/components/ErrorBoundary';
import { GoalPlanView } from '@src/components/GoalPlanView';
import { LeaksView } from '@src/components/LeaksView';
import { OverviewView } from '@src/components/OverviewView';
import { TransactionsView } from '@src/components/TransactionsView';
import { TrendsView } from '@src/components/TrendsView';
import { ConnectOnboarding, type GmailSyncConnection } from '@src/components/ConnectOnboarding';
import { LanguageSwitch } from '@src/components/ui';
import { createDemoStatement } from '@src/lib/demo-statement';
import { COPY } from '@src/lib/i18n';
import {
  analyzeMicroSpends,
  type WalletCashSplit,
} from '@src/utils/microSpends';
import {
  loadStoredPayeeRules,
  saveStoredPayeeRules,
} from '@src/utils/payeeMemory';
import type {
  DeduplicationStats,
  RawExtractedTransaction,
  StatementFormat,
} from '@src/types/statement';
import { buildExtractedStatementFromRaw } from '@src/utils/statementParser';
import { mergeTransactionsIncremental } from '@src/utils/incrementalMerge';
import {
  disconnectGmailSession,
  getGmailStatus,
} from '@src/utils/gmailAuth';
import { AUTOPILOT_ONBOARDING_COPY, SYNC_HUB_COPY } from '@src/data/translations';
import { QuickSmsDrawer } from '@src/components/QuickSmsDrawer';

type ActiveTab = 'overview' | 'trends' | 'leaks' | 'transactions' | 'plan' | 'coach';

const ALL_ENVELOPE_SET: ReadonlySet<EnvelopeCategoryKey> = new Set(ENVELOPE_CATEGORY_KEYS);
const COACH_TIMEOUT_MS = 25000;
const COACH_COOLDOWN_MS = 2000;
const DEFAULT_GOAL_INPUT: GoalInput = {
  goalName: 'Emergency fund',
  goalAmount: 50000,
  months: 10,
  monthlyIncomeOverride: null,
};

export default function App() {
  const coachAbortRef = useRef<AbortController | null>(null);
  const coachRequestSeqRef = useRef(0);
  const lastCoachQuestionRef = useRef<{ text: string; isRetry: boolean } | null>(null);
  const coachCooldownTimerRef = useRef<number | null>(null);
  const headerNavRef = useRef<HTMLElement | null>(null);
  const navIndicatorRef = useRef<HTMLSpanElement | null>(null);
  const navPillRef = useRef<HTMLSpanElement | null>(null);
  const navItemRefs = useRef<Record<string, HTMLElement | null>>({});

  const [language, setLanguage] = useState<Language>('en');
  const [activeTab, setActiveTab] = useState<ActiveTab>('overview');
  const [activeLandingHref, setActiveLandingHref] = useState<'#how-it-works' | '#privacy' | null>(
    () => {
      if (typeof window === 'undefined') return null;
      if (window.location.hash === '#how-it-works') return '#how-it-works';
      if (window.location.hash === '#privacy') return '#privacy';
      return null;
    }
  );
  const [isSample, setIsSample] = useState(false);
  const [isDemo, setIsDemo] = useState(false);

  // Kept strictly in React memory — never written to localStorage or sessionStorage.
  const [extracted, setExtracted] = useState<ExtractedStatement | null>(null);
  const [overrides, setOverrides] = useState<CategoryOverrides>({});
  const [mergedRawTransactions, setMergedRawTransactions] = useState<RawExtractedTransaction[]>([]);
  const [dedupeStats, setDedupeStats] = useState<DeduplicationStats | null>(null);
  const [statementFormats, setStatementFormats] = useState<StatementFormat[]>([]);
  const [gmailConnection, setGmailConnection] = useState<GmailSyncConnection | null>(null);
  const [showOnboarding, setShowOnboarding] = useState(true);
  const [isRefreshingSync, setIsRefreshingSync] = useState(false);
  const [isQuickSmsOpen, setIsQuickSmsOpen] = useState(false);
  const [syncNotice, setSyncNotice] = useState<string | null>(null);

  const [categoryFilter, setCategoryFilter] = useState<CategoryId | 'all'>('all');
  const [goalInput, setGoalInput] = useState<GoalInput>(DEFAULT_GOAL_INPUT);

  // Payee review, learned merchant memory (persisted via dedicated helper), and manual cash expenses.
  const [payeeAssignments, setPayeeAssignments] = useState<Record<string, ReviewCategoryKey>>({});
  const [skippedPayees, setSkippedPayees] = useState<string[]>([]);
  const [payeeRules, setPayeeRules] = useState<PayeeRuleMap>(() => loadStoredPayeeRules());
  const [manualCashExpenses, setManualCashExpenses] = useState<ManualCashExpense[]>([]);
  const [confirmedAutoTxIds, setConfirmedAutoTxIds] = useState<string[]>([]);
  const [walletSplits, setWalletSplits] = useState<Record<string, WalletCashSplit>>({});

  const [userMode, setUserMode] = useState<UserMode>(DEFAULT_USER_MODE);
  const [coachPersona, setCoachPersona] = useState<CoachPersonaMode>('coach');
  const [isCAModalOpen, setIsCAModalOpen] = useState(false);
  const [envelopeBudgetEdits, setEnvelopeBudgetEdits] = useState<Partial<EnvelopeBudgetMap>>({});
  const [envelopeActualEdits, setEnvelopeActualEdits] = useState<
    Record<string, Partial<EnvelopeBudgetMap>>
  >({});
  const [selectedEnvelopeMonth, setSelectedEnvelopeMonth] = useState<string>('');
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const [isChatSending, setIsChatSending] = useState(false);
  const [isCoachCooldown, setIsCoachCooldown] = useState(false);
  const [chatErrorCode, setChatErrorCode] = useState<ApiErrorCode | null>(null);

  const cancelPendingCoachRequest = useCallback(() => {
    if (coachAbortRef.current) {
      coachAbortRef.current.abort();
      coachAbortRef.current = null;
    }
    coachRequestSeqRef.current += 1;
    setIsChatSending(false);
  }, []);

  useEffect(() => {
    let active = true;
    void getGmailStatus().then((status) => {
      if (!active || !status) return;
      if (!status.connected) {
        setGmailConnection((prev) => (prev?.mode === 'live_oauth' ? null : prev));
      }
    });
    return () => {
      active = false;
      cancelPendingCoachRequest();
      if (coachCooldownTimerRef.current !== null) {
        window.clearTimeout(coachCooldownTimerRef.current);
      }
    };
  }, [cancelPendingCoachRequest]);

  useEffect(() => {
    const syncHash = () => {
      if (window.location.hash === '#how-it-works') {
        setActiveLandingHref('#how-it-works');
      } else if (window.location.hash === '#privacy') {
        setActiveLandingHref('#privacy');
      } else {
        setActiveLandingHref(null);
      }
    };
    window.addEventListener('hashchange', syncHash);
    return () => window.removeEventListener('hashchange', syncHash);
  }, []);

  const copy = COPY[language];
  const onboardingCopy = AUTOPILOT_ONBOARDING_COPY[language];
  const chatError = chatErrorCode
    ? chatErrorCode === 'timeout'
      ? copy.errors.coachTimeout
      : chatErrorCode === 'upstream_error'
        ? copy.errors.coachUpstream
        : copy.errors[chatErrorCode]
    : null;

  const analysis: StatementAnalysis | null = useMemo(() => {
    if (!extracted) return null;
    return analyzeStatement(extracted, overrides);
  }, [extracted, overrides]);

  const activeNavKey = analysis && !showOnboarding ? activeTab : activeLandingHref;

  useLayoutEffect(() => {
    const navEl = headerNavRef.current;
    const indicatorEl = navIndicatorRef.current;
    const pillEl = navPillRef.current;
    if (!navEl || !indicatorEl || !pillEl) return;

    const updateIndicator = () => {
      const targetEl = activeNavKey ? navItemRefs.current[activeNavKey] : null;
      if (!targetEl || navEl.offsetWidth === 0) {
        indicatorEl.style.opacity = '0';
        pillEl.style.opacity = '0';
        return;
      }

      const left = targetEl.offsetLeft;
      const width = targetEl.offsetWidth;
      const barInset = Math.min(8, Math.max(4, width * 0.1));
      const barWidth = Math.max(16, width - barInset * 2);

      const wasHidden = indicatorEl.style.opacity === '0' || !indicatorEl.getAttribute('data-ready');
      if (wasHidden) {
        indicatorEl.removeAttribute('data-ready');
        pillEl.removeAttribute('data-ready');
      }

      pillEl.style.width = `${width}px`;
      pillEl.style.transform = `translate3d(${left}px, -50%, 0)`;
      pillEl.style.opacity = '1';

      indicatorEl.style.width = `${barWidth}px`;
      indicatorEl.style.transform = `translate3d(${left + barInset}px, 0, 0)`;
      indicatorEl.style.opacity = '1';

      if (wasHidden) {
        void indicatorEl.offsetWidth;
      }
    };

    updateIndicator();

    const rafId = window.requestAnimationFrame(() => {
      if (indicatorEl.style.opacity === '1') {
        indicatorEl.setAttribute('data-ready', 'true');
        pillEl.setAttribute('data-ready', 'true');
      }
    });

    const resizeObserver =
      typeof ResizeObserver !== 'undefined' ? new ResizeObserver(updateIndicator) : null;
    resizeObserver?.observe(navEl);
    window.addEventListener('resize', updateIndicator);

    return () => {
      window.cancelAnimationFrame(rafId);
      resizeObserver?.disconnect();
      window.removeEventListener('resize', updateIndicator);
    };
  }, [activeNavKey, language]);

  const goalPlan = useMemo(() => {
    if (!analysis) return null;
    return calculateGoalPlan(analysis, goalInput);
  }, [analysis, goalInput]);

  const enhanced = useMemo(() => {
    if (!analysis) return null;
    return buildEnhancedSummary(analysis, {
      payeeAssignments,
      skippedPayees,
      rules: payeeRules,
      cashExpenses: manualCashExpenses,
    });
  }, [analysis, payeeAssignments, skippedPayees, payeeRules, manualCashExpenses]);

  const microSpends = useMemo(() => {
    if (!analysis || !enhanced) return null;
    return analyzeMicroSpends(analysis, {
      payeeRules,
      excludedTxIds: enhanced.excludedTxIds,
      confirmedAutoTxIds: new Set(confirmedAutoTxIds),
      walletSplits,
    });
  }, [analysis, enhanced, payeeRules, confirmedAutoTxIds, walletSplits]);

  const trends = useMemo(() => {
    if (!analysis || !enhanced) return null;
    return buildTrendsData(analysis, enhanced, manualCashExpenses);
  }, [analysis, enhanced, manualCashExpenses]);

  const initialEnvelopeData = useMemo(() => {
    if (!analysis) return null;
    return buildInitialEnvelopeData(analysis, enhanced ?? undefined, goalInput.monthlyIncomeOverride);
  }, [analysis, enhanced, goalInput.monthlyIncomeOverride]);

  const envelopeBudgets = useMemo<EnvelopeBudgetMap | null>(() => {
    if (!initialEnvelopeData) return null;
    return { ...initialEnvelopeData.budgets, ...envelopeBudgetEdits };
  }, [initialEnvelopeData, envelopeBudgetEdits]);

  const envelopeHistory = useMemo<MonthlyEnvelopeRecord[]>(() => {
    if (!initialEnvelopeData) return [];
    return initialEnvelopeData.history.map((m) => {
      const monthEdits = envelopeActualEdits[m.monthKey];
      if (!monthEdits) return m;
      return {
        ...m,
        spentByCategory: { ...m.spentByCategory, ...monthEdits },
      };
    });
  }, [initialEnvelopeData, envelopeActualEdits]);

  const activeEnvelopeMonthKey = useMemo(() => {
    if (envelopeHistory.length === 0) return '';
    if (selectedEnvelopeMonth && envelopeHistory.some((m) => m.monthKey === selectedEnvelopeMonth)) {
      return selectedEnvelopeMonth;
    }
    return envelopeHistory[envelopeHistory.length - 1]!.monthKey;
  }, [envelopeHistory, selectedEnvelopeMonth]);

  const surplusSnapshot = useMemo(() => {
    if (!envelopeBudgets || envelopeHistory.length === 0) return undefined;
    return detectSurplusSnapshot(envelopeHistory, envelopeBudgets, activeEnvelopeMonthKey);
  }, [envelopeHistory, envelopeBudgets, activeEnvelopeMonthKey]);

  const yearlyEnvelopeMetrics = useMemo(() => {
    if (!envelopeBudgets || envelopeHistory.length === 0) return null;
    return computeRangeMetrics(envelopeHistory, envelopeBudgets, ALL_ENVELOPE_SET);
  }, [envelopeHistory, envelopeBudgets]);

  const coachSummary = useMemo(() => {
    if (!analysis || !enhanced) return null;
    const base = buildAnonymisedCoachSummary(buildCoachSummary(analysis, goalPlan), enhanced);
    return {
      ...base,
      coachMode: coachPersona,
      ...(surplusSnapshot ? { surplusSnapshot } : {}),
      ...(yearlyEnvelopeMetrics && envelopeBudgets
        ? {
            envelopeOverview: buildEnvelopeAnalyticsContext(
              yearlyEnvelopeMetrics,
              envelopeBudgets,
              '12-month'
            ),
          }
        : {}),
    };
  }, [analysis, goalPlan, enhanced, coachPersona, surplusSnapshot, yearlyEnvelopeMetrics, envelopeBudgets]);

  function handleOpenDashboard() {
    if (analysis) {
      setShowOnboarding(false);
      setActiveTab('overview');
    }
  }

  function handleLanguageChange(nextLang: Language) {
    if (nextLang !== language) {
      cancelPendingCoachRequest();
      setChatErrorCode(null);
    }
    setLanguage(nextLang);
    if (typeof document !== 'undefined') {
      document.documentElement.lang = nextLang;
    }
  }

  function handleUserModeChange(nextMode: UserMode) {
    if (nextMode !== userMode) {
      cancelPendingCoachRequest();
      setChatErrorCode(null);
    }
    setUserMode(nextMode);
  }

  function clearAllData() {
    cancelPendingCoachRequest();
    if (coachCooldownTimerRef.current !== null) {
      window.clearTimeout(coachCooldownTimerRef.current);
      coachCooldownTimerRef.current = null;
    }
    void disconnectGmailSession();
    lastCoachQuestionRef.current = null;
    setExtracted(null);
    setOverrides({});
    setMergedRawTransactions([]);
    setDedupeStats(null);
    setStatementFormats([]);
    setGmailConnection(null);
    setShowOnboarding(true);
    setIsRefreshingSync(false);
    setIsQuickSmsOpen(false);
    setSyncNotice(null);
    setIsSample(false);
    setIsDemo(false);
    setCategoryFilter('all');
    setGoalInput(DEFAULT_GOAL_INPUT);
    setPayeeAssignments({});
    setSkippedPayees([]);
    setManualCashExpenses([]);
    setConfirmedAutoTxIds([]);
    setWalletSplits({});
    setUserMode(DEFAULT_USER_MODE);
    setCoachPersona('coach');
    setIsCAModalOpen(false);
    setEnvelopeBudgetEdits({});
    setEnvelopeActualEdits({});
    setSelectedEnvelopeMonth('');
    setChatMessages([]);
    setIsCoachCooldown(false);
    setChatErrorCode(null);
    setActiveTab('overview');
  }

  function handleUpdateEnvelopeBudget(category: EnvelopeCategoryKey, amount: number) {
    setEnvelopeBudgetEdits((prev) => ({ ...prev, [category]: Math.max(0, Math.round(amount)) }));
  }

  function handleUpdateEnvelopeActual(
    monthKey: string,
    category: EnvelopeCategoryKey,
    amount: number
  ) {
    setEnvelopeActualEdits((prev) => ({
      ...prev,
      [monthKey]: {
        ...(prev[monthKey] ?? {}),
        [category]: Math.max(0, Math.round(amount)),
      },
    }));
  }

  function handleQuickLogEnvelopeExpense(
    monthKey: string,
    category: EnvelopeCategoryKey,
    amount: number
  ) {
    const existing =
      envelopeHistory.find((m) => m.monthKey === monthKey)?.spentByCategory[category] ?? 0;
    handleUpdateEnvelopeActual(monthKey, category, existing + amount);
  }

  function handleCoachPersonaChange(nextPersona: CoachPersonaMode) {
    if (nextPersona !== coachPersona) {
      cancelPendingCoachRequest();
      setChatErrorCode(null);
    }
    setCoachPersona(nextPersona);
  }

  function handleOpenVirtualCA() {
    cancelPendingCoachRequest();
    setChatErrorCode(null);
    setCoachPersona('ca');
    setActiveTab('coach');
  }

  function handleApplySurplusToGoal(monthlySurplus: number) {
    if (!analysis || monthlySurplus <= 0) return;
    const baseIncome = goalInput.monthlyIncomeOverride ?? analysis.totals.monthlyIncome;
    setGoalInput((prev) => ({
      ...prev,
      monthlyIncomeOverride: Math.round(Math.max(0, baseIncome) + monthlySurplus),
    }));
  }

  function handleAssignPayee(payeeKey: string, category: ReviewCategoryKey, remember: boolean) {
    setPayeeAssignments((prev) => ({ ...prev, [payeeKey]: category }));
    setSkippedPayees((prev) => prev.filter((k) => k !== payeeKey));
    if (remember) {
      setPayeeRules((prev) => {
        const next = { ...prev, [payeeKey]: category };
        saveStoredPayeeRules(next);
        return next;
      });
    }
  }

  function handleTagRecurringPayee(
    payeeKey: string,
    vpa: string | null,
    category: ReviewCategoryKey
  ) {
    const cleanPayeeKey = normalizePayeeKey(payeeKey);
    const cleanVpaKey = vpa ? normalizePayeeKey(vpa) : '';

    setPayeeAssignments((prev) => {
      const next = { ...prev };
      if (cleanPayeeKey) next[cleanPayeeKey] = category;
      if (cleanVpaKey) next[cleanVpaKey] = category;
      return next;
    });
    setSkippedPayees((prev) => prev.filter((k) => k !== payeeKey && k !== cleanPayeeKey));
    setPayeeRules((prev) => {
      const next = { ...prev };
      if (cleanPayeeKey) next[cleanPayeeKey] = category;
      if (cleanVpaKey) next[cleanVpaKey] = category;
      saveStoredPayeeRules(next);
      return next;
    });

    const mappedCategoryId: CategoryId =
      category === 'snacks_chai'
        ? 'dining'
        : category === 'auto_travel'
          ? 'transport'
          : category === 'groceries'
            ? 'groceries'
            : 'other';

    if (microSpends) {
      setOverrides((prev) => {
        const next = { ...prev };
        for (const tag of Object.values(microSpends.tagsByTxId)) {
          const tagVpaKey = tag.signals.vpa ? normalizePayeeKey(tag.signals.vpa) : '';
          if (
            (cleanPayeeKey && tag.payeeKey === cleanPayeeKey) ||
            (cleanVpaKey && tagVpaKey === cleanVpaKey)
          ) {
            next[tag.txId] = mappedCategoryId;
          }
        }
        return next;
      });
    }
  }

  function handleConfirmAutoCluster(txIds: string[]) {
    if (txIds.length === 0) return;

    setConfirmedAutoTxIds((prev) => {
      const set = new Set(prev);
      for (const id of txIds) set.add(id);
      return [...set];
    });
    setOverrides((prev) => {
      const next = { ...prev };
      for (const id of txIds) next[id] = 'transport';
      return next;
    });

    const keysToPersist: string[] = [];
    if (microSpends) {
      for (const id of txIds) {
        const tag = microSpends.tagsByTxId[id];
        if (!tag) continue;
        const cleanPayee = normalizePayeeKey(tag.payeeKey);
        if (cleanPayee) keysToPersist.push(cleanPayee);
        if (tag.signals.vpa) {
          const cleanVpa = normalizePayeeKey(tag.signals.vpa);
          if (cleanVpa) keysToPersist.push(cleanVpa);
        }
      }
    }

    if (keysToPersist.length > 0) {
      setPayeeAssignments((prev) => {
        const next = { ...prev };
        for (const k of keysToPersist) next[k] = 'auto_travel';
        return next;
      });
      setSkippedPayees((prev) => prev.filter((k) => !keysToPersist.includes(k)));
      setPayeeRules((prev) => {
        const next = { ...prev };
        for (const k of keysToPersist) next[k] = 'auto_travel';
        saveStoredPayeeRules(next);
        return next;
      });
    }
  }

  function handleApplyWalletSplit(txId: string, split: WalletCashSplit) {
    setWalletSplits((prev) => ({ ...prev, [txId]: split }));
  }

  function handleClearWalletSplit(txId: string) {
    setWalletSplits((prev) => {
      const next = { ...prev };
      delete next[txId];
      return next;
    });
  }

  function handleSkipPayee(payeeKey: string) {
    setSkippedPayees((prev) => (prev.includes(payeeKey) ? prev : [...prev, payeeKey]));
  }

  function handleToggleRememberRule(payeeKey: string, suggestedCategory: ReviewCategoryKey) {
    setPayeeRules((prev) => {
      let next: PayeeRuleMap;
      if (prev[payeeKey]) {
        next = { ...prev };
        delete next[payeeKey];
      } else {
        next = { ...prev, [payeeKey]: payeeAssignments[payeeKey] ?? suggestedCategory };
      }
      saveStoredPayeeRules(next);
      return next;
    });
  }

  function handleExportRules() {
    const json = exportRulesJson(payeeRules);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'paisapilot-rules.json';
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  function handleImportRules(rawJson: string): { ok: boolean; count?: number } {
    const parsed = parseRulesJson(rawJson);
    if (!parsed.ok) return { ok: false };
    setPayeeRules((prev) => {
      const next = { ...prev, ...parsed.rules };
      saveStoredPayeeRules(next);
      return next;
    });
    setPayeeAssignments((prev) => ({ ...prev, ...parsed.rules }));
    return { ok: true, count: Object.keys(parsed.rules).length };
  }

  function handleAddCashExpense(exp: Omit<ManualCashExpense, 'id'>) {
    const id = `cash-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    setManualCashExpenses((prev) => [...prev, { ...exp, id }]);
  }

  function handleRemoveCashExpense(id: string) {
    setManualCashExpenses((prev) => prev.filter((item) => item.id !== id));
  }

  function resolveApiErrorCode(
    rawCode: unknown,
    httpStatus: number,
    fallback: ApiErrorCode
  ): ApiErrorCode {
    if (typeof rawCode === 'string' && rawCode in copy.errors) {
      const code = rawCode as keyof typeof copy.errors;
      if (code !== 'coachTimeout' && code !== 'coachUpstream' && code !== 'dismiss') {
        return code;
      }
    }
    if (httpStatus === 429) return 'quota_exceeded';
    if (httpStatus === 503) return 'service_unavailable';
    if (httpStatus === 504) return 'timeout';
    if (httpStatus === 401 || httpStatus === 403) return 'api_key_invalid';
    if (httpStatus === 413) return 'pdf_too_large';
    if (httpStatus === 422) return 'pdf_unreadable';
    if (httpStatus >= 500) return 'upstream_error';
    return fallback;
  }

  function handleIncrementalMerge(
    incoming: RawExtractedTransaction[],
    incomingFormat: StatementFormat,
    noticeBuilder?: (added: number, skipped: number) => string,
    overrideMeta?: {
      bankName?: string;
      statementPeriod?: string;
      openingBalance?: number | null;
      closingBalance?: number | null;
      openDashboard?: boolean;
    }
  ) {
    if (incoming.length === 0) return;

    const merged = mergeTransactionsIncremental({
      existing: mergedRawTransactions,
      existingFormats: statementFormats,
      incoming,
      incomingFormat,
    });

    const bankName =
      overrideMeta?.bankName ??
      (extracted?.bankName || 'PaisaPilot Synced Account');
    const statementPeriod =
      overrideMeta?.statementPeriod ??
      (extracted?.statementPeriod ||
        `${merged.transactions[0]?.date ?? ''} to ${merged.transactions[merged.transactions.length - 1]?.date ?? ''}`);
    const openingBalance =
      overrideMeta?.openingBalance !== undefined
        ? overrideMeta.openingBalance
        : (extracted?.openingBalance ?? null);
    const closingBalance =
      overrideMeta?.closingBalance !== undefined
        ? overrideMeta.closingBalance
        : (merged.transactions[merged.transactions.length - 1]?.runningBalance ??
            extracted?.closingBalance ??
            null);

    const rebuilt = buildExtractedStatementFromRaw({
      transactions: merged.transactions,
      bankName,
      statementPeriod,
      openingBalance,
      closingBalance,
    });

    setMergedRawTransactions(merged.transactions);
    setDedupeStats(merged.stats);
    setStatementFormats(merged.formats);
    setExtracted(rebuilt);
    setIsDemo(false);
    setIsSample(false);
    if (overrideMeta?.openDashboard !== false) {
      setShowOnboarding(false);
      setActiveTab('overview');
    }

    const copySync = SYNC_HUB_COPY[language];
    setSyncNotice(
      noticeBuilder
        ? noticeBuilder(merged.addedCount, merged.duplicatesSkipped)
        : copySync.merge.addedBanner(merged.addedCount, merged.duplicatesSkipped)
    );
  }

  function handleGmailConnected(params: {
    connection: GmailSyncConnection;
    transactions: RawExtractedTransaction[];
    openDashboard?: boolean;
    bankName?: string;
    statementPeriod?: string;
    openingBalance?: number | null;
    closingBalance?: number | null;
  }) {
    setGmailConnection(params.connection);
    if (params.transactions.length > 0) {
      handleIncrementalMerge(
        params.transactions,
        params.connection.mode === 'demo_sync' || params.connection.mode === 'imap_live'
          ? 'bank_pdf'
          : 'gpay_pdf',
        (added, skipped) => AUTOPILOT_ONBOARDING_COPY[language].pill.refreshedToast(added, skipped),
        {
          bankName: params.bankName || extracted?.bankName || 'Gmail Bank Alerts',
          statementPeriod: params.statementPeriod,
          openingBalance: params.openingBalance,
          closingBalance: params.closingBalance,
          openDashboard: params.openDashboard ?? true,
        }
      );
    }
  }

  async function handleRefreshGmail() {
    if (!gmailConnection || isRefreshingSync) return;
    if (gmailConnection.mode === 'imap_live') {
      setShowOnboarding(true);
      return;
    }
    setIsRefreshingSync(true);
    try {
      const isDemoSync = gmailConnection.mode === 'demo_sync';
      const isSandbox = gmailConnection.mode === 'sandbox';
      const endpoint = isDemoSync ? 'api/gmail/demo-sync' : 'api/gmail/statements/fetch';

      const gRes = await fetch(endpoint, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(
          isDemoSync
            ? { email: gmailConnection.maskedEmail }
            : isSandbox
              ? { sandbox: true }
              : {}
        ),
      });
      if (gRes.status === 401) {
        setGmailConnection((prev) => (prev?.mode === 'live_oauth' ? null : prev));
        setSyncNotice(AUTOPILOT_ONBOARDING_COPY[language].gmail.reauthPrompt);
        return;
      }
      const gData = (await gRes.json().catch(() => null)) as {
        ok?: boolean;
        lastSyncedAt?: string;
        emailsScanned?: number;
        alertsMatched?: number;
        pdfsParsed?: number;
        transactions?: RawExtractedTransaction[];
      } | null;

      if (gRes.ok && gData?.ok && Array.isArray(gData.transactions)) {
        const step = mergeTransactionsIncremental({
          existing: mergedRawTransactions,
          existingFormats: statementFormats,
          incoming: gData.transactions,
          incomingFormat: 'gpay_pdf',
        });

        setGmailConnection((prev) =>
          prev
            ? {
                ...prev,
                lastSyncedAt: gData.lastSyncedAt ?? new Date().toISOString(),
                emailsScanned: gData.emailsScanned ?? prev.emailsScanned,
                alertsMatched: gData.alertsMatched ?? prev.alertsMatched,
              }
            : prev
        );

        if (step.transactions.length > 0) {
          const lastBal =
            [...step.transactions].reverse().find((t) => typeof t.runningBalance === 'number')
              ?.runningBalance ?? extracted?.closingBalance ?? null;
          const rebuilt = buildExtractedStatementFromRaw({
            transactions: step.transactions,
            bankName: extracted?.bankName || 'Gmail Bank Alerts',
            statementPeriod:
              extracted?.statementPeriod ||
              `${step.transactions[0]?.date ?? ''} to ${step.transactions[step.transactions.length - 1]?.date ?? ''}`,
            openingBalance: extracted?.openingBalance ?? null,
            closingBalance: lastBal,
          });
          setMergedRawTransactions(step.transactions);
          setStatementFormats(step.formats);
          setExtracted(rebuilt);
          setSyncNotice(
            AUTOPILOT_ONBOARDING_COPY[language].pill.refreshedToast(
              step.addedCount,
              step.duplicatesSkipped
            )
          );
        }
      }
    } finally {
      setIsRefreshingSync(false);
    }
  }

  function handleDisconnectGmailOnly() {
    setGmailConnection(null);
  }

  function handleTryDemo() {
    setMergedRawTransactions([]);
    setDedupeStats(null);
    setStatementFormats([]);
    setGmailConnection(null);
    setExtracted(createDemoStatement());
    setOverrides({});
    setIsSample(false);
    setIsDemo(true);
    setShowOnboarding(false);
    setCategoryFilter('all');
    setGoalInput((prev) =>
      prev.monthlyIncomeOverride !== null ? { ...prev, monthlyIncomeOverride: null } : prev
    );
    setChatMessages([]);
    setChatErrorCode(null);
    setActiveTab('overview');
  }

  function handleOpenCategory(cat: CategoryId) {
    setCategoryFilter(cat);
    setActiveTab('transactions');
  }

  function handleChangeCategory(txId: string, category: CategoryId) {
    setOverrides((prev) => ({ ...prev, [txId]: category }));
  }

  function startCoachCooldown() {
    if (coachCooldownTimerRef.current !== null) {
      window.clearTimeout(coachCooldownTimerRef.current);
    }
    setIsCoachCooldown(true);
    coachCooldownTimerRef.current = window.setTimeout(() => {
      setIsCoachCooldown(false);
      coachCooldownTimerRef.current = null;
    }, COACH_COOLDOWN_MS);
  }

  async function sendCoachMessage(text: string, options?: { isRetry?: boolean }) {
    if (!coachSummary || isChatSending || isCoachCooldown) return;
    const trimmed = text.trim();
    if (!trimmed) return;

    const isRetry = options?.isRetry === true;
    const priorHistory = isRetry ? chatMessages.slice(0, -1) : chatMessages;
    if (!isRetry) {
      setChatMessages((prev) => [...prev, { role: 'user', text: trimmed }]);
    }

    lastCoachQuestionRef.current = { text: trimmed, isRetry: true };
    cancelPendingCoachRequest();

    const controller = new AbortController();
    coachAbortRef.current = controller;
    const reqSeq = coachRequestSeqRef.current;

    let timedOut = false;
    setChatErrorCode(null);
    setIsChatSending(true);
    const timer = window.setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, COACH_TIMEOUT_MS);

    try {
      const response = await fetch('api/coach', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Language': language },
        body: JSON.stringify({
          summary: coachSummary,
          language,
          userMode,
          history: priorHistory.slice(-10),
          message: trimmed,
        }),
        signal: controller.signal,
      });

      const data = (await response.json().catch(() => null)) as {
        reply?: string;
        error?: string;
        code?: string;
      } | null;

      if (coachRequestSeqRef.current !== reqSeq) return;

      if (!response.ok || !data?.reply) {
        setChatErrorCode(resolveApiErrorCode(data?.code, response.status, 'upstream_error'));
        return;
      }

      lastCoachQuestionRef.current = null;
      setChatMessages((prev) => [
        ...prev,
        { role: 'assistant', text: data.reply!, persona: coachPersona },
      ]);
    } catch (err) {
      if (coachRequestSeqRef.current !== reqSeq) return;
      if (err instanceof DOMException && err.name === 'AbortError') {
        if (timedOut) {
          setChatErrorCode('timeout');
        }
        return;
      }
      setChatErrorCode('network_error');
    } finally {
      window.clearTimeout(timer);
      if (coachAbortRef.current === controller) {
        coachAbortRef.current = null;
      }
      if (coachRequestSeqRef.current === reqSeq) {
        setIsChatSending(false);
        startCoachCooldown();
      }
    }
  }

  function handleRetryLastCoachMessage() {
    const pending = lastCoachQuestionRef.current;
    if (pending) {
      void sendCoachMessage(pending.text, { isRetry: true });
    }
  }

  function handleAskFromAnywhere(question: string) {
    setActiveTab('coach');
    void sendCoachMessage(question);
  }

  const tabs: Array<{ id: ActiveTab; label: string; icon: typeof LayoutGrid }> = [
    { id: 'overview', label: copy.nav.overview, icon: LayoutGrid },
    { id: 'trends', label: copy.nav.trends, icon: BarChart3 },
    { id: 'leaks', label: copy.nav.leaks, icon: Flame },
    { id: 'transactions', label: copy.nav.transactions, icon: List },
    { id: 'plan', label: copy.nav.plan, icon: Target },
    { id: 'coach', label: copy.nav.coach, icon: MessageCircle },
  ];

  const metaParts: string[] = [];
  if (analysis) {
    if (isSample) metaParts.push(copy.workspace.sampleLabel);
    if (analysis.bankName) metaParts.push(analysis.bankName);
    if (analysis.statementPeriod) metaParts.push(analysis.statementPeriod);
    metaParts.push(copy.workspace.entries(analysis.transactionCount));
  }

  const isDashboardActive = Boolean(analysis && goalPlan && coachSummary && !showOnboarding);

  const autoSyncLinkedLabel = gmailConnection
    ? onboardingCopy.pill.linkedGmailOnly
    : null;

  return (
    <div className="flex min-h-dvh flex-col bg-[#F6FAFA] text-[#1E2A2B]">
      {/* Persistent single-row top header with always-visible 3-way LanguageSwitch */}
      <header className="sticky top-0 z-30 h-[60px] border-b border-[#DCE7E7] bg-[#FFFFFF]/95 backdrop-blur-xs">
        <div className="mx-auto flex h-full w-full max-w-[1200px] items-center justify-between gap-2 px-3 sm:gap-5 sm:px-6">
          <button
            type="button"
            onClick={() => (isDashboardActive ? setActiveTab('overview') : clearAllData())}
            className="text-base font-bold tracking-tight text-[#1E2A2B] whitespace-nowrap shrink-0 sm:text-lg"
          >
            <span className="text-[#1B6970]">Paisa</span>Pilot
          </button>

          <nav
            ref={headerNavRef}
            aria-label="Primary"
            className="relative hidden h-full items-center gap-1 lg:gap-2 md:flex"
          >
            <span ref={navPillRef} aria-hidden="true" className="header-nav-pill" />
            <span ref={navIndicatorRef} aria-hidden="true" className="header-nav-indicator" />
            {isDashboardActive ? (
              tabs.map((tab) => {
                const isActive = tab.id === activeTab;
                return (
                  <button
                    key={tab.id}
                    ref={(el) => {
                      navItemRefs.current[tab.id] = el;
                    }}
                    type="button"
                    onClick={() => setActiveTab(tab.id)}
                    aria-current={isActive ? 'page' : undefined}
                    data-active={isActive ? 'true' : undefined}
                    className={`header-nav-link inline-flex min-h-[38px] items-center rounded-xl px-2.5 text-sm font-medium leading-relaxed whitespace-nowrap shrink-0 lg:px-3 ${
                      isActive
                        ? 'font-semibold text-[#1B6970]'
                        : 'text-[#526061] hover:text-[#1E2A2B]'
                    }`}
                  >
                    {tab.label}
                  </button>
                );
              })
            ) : (
              <>
                <a
                  ref={(el) => {
                    navItemRefs.current['#how-it-works'] = el;
                  }}
                  href="#how-it-works"
                  onClick={() => setActiveLandingHref('#how-it-works')}
                  aria-current={activeLandingHref === '#how-it-works' ? 'location' : undefined}
                  data-active={activeLandingHref === '#how-it-works' ? 'true' : undefined}
                  className={`header-nav-link inline-flex min-h-[38px] items-center rounded-xl px-3 text-sm font-medium leading-relaxed whitespace-nowrap shrink-0 ${
                    activeLandingHref === '#how-it-works'
                      ? 'font-semibold text-[#1B6970]'
                      : 'text-[#526061] hover:text-[#1E2A2B]'
                  }`}
                >
                  {copy.nav.howItWorks}
                </a>
                <a
                  ref={(el) => {
                    navItemRefs.current['#privacy'] = el;
                  }}
                  href="#privacy"
                  onClick={() => setActiveLandingHref('#privacy')}
                  aria-current={activeLandingHref === '#privacy' ? 'location' : undefined}
                  data-active={activeLandingHref === '#privacy' ? 'true' : undefined}
                  className={`header-nav-link inline-flex min-h-[38px] items-center rounded-xl px-3 text-sm font-medium leading-relaxed whitespace-nowrap shrink-0 ${
                    activeLandingHref === '#privacy'
                      ? 'font-semibold text-[#1B6970]'
                      : 'text-[#526061] hover:text-[#1E2A2B]'
                  }`}
                >
                  {copy.nav.privacy}
                </a>
              </>
            )}
          </nav>

          <div className="flex items-center gap-1.5 shrink-0 sm:gap-2.5">
            <LanguageSwitch
              language={language}
              onChange={handleLanguageChange}
              compact
            />
            {isDashboardActive && gmailConnection ? (
              <button
                type="button"
                onClick={clearAllData}
                aria-label={onboardingCopy.pill.disconnect}
                title={onboardingCopy.pill.disconnect}
                className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center gap-1.5 rounded-full border border-[#DCE7E7] bg-white px-2.5 text-xs font-semibold text-[#526061] whitespace-nowrap shrink-0 transition-colors hover:border-[#F2C7B3] hover:bg-[#FFEDE5] hover:text-[#9B4500] sm:px-3 md:min-h-[38px] md:min-w-[38px]"
              >
                <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                <span className="hidden lg:inline">{onboardingCopy.pill.disconnect}</span>
              </button>
            ) : analysis || chatMessages.length > 0 ? (
              <button
                type="button"
                onClick={clearAllData}
                aria-label={copy.nav.clearSession}
                title={copy.nav.clearSession}
                className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center gap-1.5 rounded-full border border-[#DCE7E7] bg-white px-2.5 text-xs font-semibold text-[#526061] whitespace-nowrap shrink-0 transition-colors hover:border-[#B8CECF] hover:bg-[#EEF6F6] hover:text-[#1E2A2B] sm:px-3 md:min-h-[38px] md:min-w-[38px]"
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                <span className="hidden lg:inline">{copy.nav.clearSession}</span>
              </button>
            ) : null}
          </div>
        </div>
      </header>

      <main
        className={`flex-1 ${
          isDashboardActive
            ? 'pb-[calc(5.5rem+env(safe-area-inset-bottom))] md:pb-12'
            : 'pb-[env(safe-area-inset-bottom)]'
        }`}
      >
        {!analysis || !goalPlan || !coachSummary || showOnboarding ? (
          <ConnectOnboarding
            language={language}
            gmailConnection={gmailConnection}
            mergedTransactionCount={mergedRawTransactions.length}
            onGmailConnected={handleGmailConnected}
            onDisconnectGmail={handleDisconnectGmailOnly}
            onOpenDashboard={handleOpenDashboard}
            onTryDemo={handleTryDemo}
          />
        ) : (
          <div className="mx-auto w-full max-w-[1200px] px-4 py-6 sm:px-6 lg:py-8">
            {/* Workspace utility bar */}
            <div className="mb-6 flex flex-col gap-3 border-b border-[#DCE7E7] pb-4 lg:flex-row lg:items-center lg:justify-between">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  {isDemo ? (
                    <span className="inline-flex items-center gap-1 rounded-full bg-[#A8EEF6] px-2.5 py-0.5 text-xs font-semibold text-[#002022] whitespace-nowrap">
                      <Info className="h-3 w-3 shrink-0" aria-hidden="true" />
                      <span>{copy.workspace.demoBadge}</span>
                    </span>
                  ) : null}
                  <p className="min-w-0 text-xs leading-snug text-[#526061] sm:truncate sm:text-sm">
                    {metaParts.join(' · ')}
                  </p>
                </div>
                <p className="mt-1 flex items-center gap-1.5 text-xs font-semibold">
                  {analysis.reconciliation.status === 'matched' ? (
                    <>
                      <CheckCircle2 className="h-3.5 w-3.5 text-[#176B45]" aria-hidden="true" />
                      <span className="text-[#176B45]">{copy.workspace.balanceMatched}</span>
                    </>
                  ) : analysis.reconciliation.status === 'mismatch' ? (
                    <>
                      <AlertTriangle className="h-3.5 w-3.5 text-[#9B4500]" aria-hidden="true" />
                      <span className="text-[#9B4500] tabular-nums">
                        {copy.workspace.balanceMismatch(
                          formatINR(Math.abs(analysis.reconciliation.difference ?? 0), 'exact')
                        )}
                      </span>
                    </>
                  ) : (
                    <>
                      <Info className="h-3.5 w-3.5 text-[#526061]" aria-hidden="true" />
                      <span className="text-[#526061]">{copy.workspace.balanceUnavailable}</span>
                    </>
                  )}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                {autoSyncLinkedLabel ? (
                  <div className="inline-flex min-h-[44px] max-w-full flex-wrap items-center gap-2 rounded-2xl border border-[#BFE3CE] bg-[#E7F6EE] px-3.5 py-1.5 text-xs font-semibold text-[#176B45] sm:rounded-full">
                    <span className="h-2 w-2 shrink-0 rounded-full bg-[#176B45]" aria-hidden="true" />
                    <span className="min-w-0 break-all sm:break-normal">
                      {onboardingCopy.pill.autoSyncOn} · {autoSyncLinkedLabel}
                    </span>
                    <button
                      type="button"
                      onClick={() => void handleRefreshGmail()}
                      disabled={isRefreshingSync}
                      className="inline-flex min-h-[44px] items-center gap-1 rounded-full bg-white px-3 text-xs font-semibold text-[#1B6970] transition-colors hover:bg-[#1B6970] hover:text-white disabled:opacity-60 md:min-h-[30px] md:px-2.5 md:text-[11px]"
                    >
                      <RefreshCw
                        className={`h-3 w-3 ${isRefreshingSync ? 'animate-spin' : ''}`}
                        aria-hidden="true"
                      />
                      <span>
                        {isRefreshingSync ? onboardingCopy.pill.refreshing : onboardingCopy.pill.refresh}
                      </span>
                    </button>
                  </div>
                ) : null}

                <button
                  type="button"
                  onClick={clearAllData}
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full border border-[#DCE7E7] bg-white px-3.5 text-xs font-semibold text-[#526061] whitespace-nowrap transition-colors hover:bg-[#EEF6F6] hover:text-[#1E2A2B]"
                >
                  <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>
                    {autoSyncLinkedLabel ? onboardingCopy.pill.disconnect : copy.nav.clearData}
                  </span>
                </button>
              </div>
            </div>

            {syncNotice ? (
              <div
                role="status"
                aria-live="polite"
                className="mb-5 flex items-center justify-between gap-3 rounded-[20px] border border-[#BFE3CE] bg-[#E7F6EE] px-4 py-3 text-sm font-medium text-[#176B45]"
              >
                <span className="flex items-center gap-2">
                  <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{syncNotice}</span>
                </span>
                <button
                  type="button"
                  onClick={() => setSyncNotice(null)}
                  className="shrink-0 text-xs font-semibold underline"
                >
                  {SYNC_HUB_COPY[language].merge.dismiss}
                </button>
              </div>
            ) : null}

            <ErrorBoundary
              title={copy.errorBoundary.title}
              description={copy.errorBoundary.description}
              retryLabel={copy.errorBoundary.reload}
              resetKey={activeTab}
            >
              <div key={activeTab} className="pp-view-enter">
              {activeTab === 'overview' ? (
                <OverviewView
                  analysis={analysis!}
                  copy={copy}
                  onOpenCategory={handleOpenCategory}
                  onOpenLeaks={() => setActiveTab('leaks')}
                  onOpenCoach={() => setActiveTab('coach')}
                  enhanced={enhanced ?? undefined}
                  rules={payeeRules}
                  cashExpenses={manualCashExpenses}
                  onAssignPayee={handleAssignPayee}
                  onSkipPayee={handleSkipPayee}
                  onToggleRemember={handleToggleRememberRule}
                  onExportRules={handleExportRules}
                  onImportRules={handleImportRules}
                  onAddCashExpense={handleAddCashExpense}
                  onRemoveCashExpense={handleRemoveCashExpense}
                  surplus={surplusSnapshot}
                  onAskVirtualCA={handleOpenVirtualCA}
                  onOpenConnectModal={() => setIsCAModalOpen(true)}
                  language={language}
                  microSpends={microSpends ?? undefined}
                  onOpenTransactions={() => setActiveTab('transactions')}
                  statementFormats={statementFormats}
                  dedupeStats={dedupeStats}
                  onOpenQuickSms={() => setIsQuickSmsOpen(true)}
                />
              ) : activeTab === 'trends' && trends ? (
                <TrendsView
                  trends={trends}
                  copy={copy}
                  envelopeHistory={envelopeHistory}
                  envelopeBudgets={envelopeBudgets ?? undefined}
                  selectedEnvelopeMonthKey={activeEnvelopeMonthKey}
                  surplus={surplusSnapshot}
                  onSelectEnvelopeMonth={setSelectedEnvelopeMonth}
                  onUpdateBudget={handleUpdateEnvelopeBudget}
                  onUpdateActual={handleUpdateEnvelopeActual}
                  onQuickLogExpense={handleQuickLogEnvelopeExpense}
                  onAskVirtualCA={handleOpenVirtualCA}
                  onOpenConnectModal={() => setIsCAModalOpen(true)}
                  language={language}
                  microSpends={microSpends ?? undefined}
                  onOpenTransactions={() => setActiveTab('transactions')}
                  statementFormats={statementFormats}
                  dedupeStats={dedupeStats}
                />
              ) : activeTab === 'leaks' ? (
                <LeaksView analysis={analysis} copy={copy} />
              ) : activeTab === 'transactions' ? (
                <TransactionsView
                  analysis={analysis}
                  copy={copy}
                  categoryFilter={categoryFilter}
                  onCategoryFilterChange={setCategoryFilter}
                  overrides={overrides}
                  onChangeCategory={handleChangeCategory}
                  onResetOverrides={() => setOverrides({})}
                  enhanced={enhanced ?? undefined}
                  language={language}
                  microSpends={microSpends ?? undefined}
                  onTagRecurringPayee={handleTagRecurringPayee}
                  onConfirmAutoCluster={handleConfirmAutoCluster}
                  onApplyWalletSplit={handleApplyWalletSplit}
                  onClearWalletSplit={handleClearWalletSplit}
                  rawTransactions={mergedRawTransactions.length > 0 ? mergedRawTransactions : undefined}
                  isMergedSources={statementFormats.length > 1}
                />
              ) : activeTab === 'plan' ? (
                <GoalPlanView
                  analysis={analysis}
                  copy={copy}
                  goalInput={goalInput}
                  goalPlan={goalPlan}
                  onChangeGoal={setGoalInput}
                  onAskCoach={handleAskFromAnywhere}
                />
              ) : (
                <ErrorBoundary
                  title={copy.errorBoundary.title}
                  description={copy.errorBoundary.description}
                  retryLabel={copy.errorBoundary.reload}
                  resetKey={`${userMode}-${coachPersona}-${language}`}
                >
                  <CoachView
                    language={language}
                    onLanguageChange={handleLanguageChange}
                    userMode={userMode}
                    onUserModeChange={handleUserModeChange}
                    coachPersona={coachPersona}
                    onCoachPersonaChange={handleCoachPersonaChange}
                    surplus={surplusSnapshot}
                    onOpenCAModal={() => setIsCAModalOpen(true)}
                    onApplySurplusToGoal={handleApplySurplusToGoal}
                    copy={copy}
                    summary={coachSummary}
                    messages={chatMessages}
                    isSending={isChatSending}
                    isCooldown={isCoachCooldown}
                    error={chatError}
                    onSendMessage={(text) => void sendCoachMessage(text)}
                    onRetryLast={
                      lastCoachQuestionRef.current ? handleRetryLastCoachMessage : undefined
                    }
                    onTryDemo={handleTryDemo}
                    onCancelPending={cancelPendingCoachRequest}
                    onClearChat={() => {
                      cancelPendingCoachRequest();
                      lastCoachQuestionRef.current = null;
                      setChatMessages([]);
                      setChatErrorCode(null);
                    }}
                  />
                </ErrorBoundary>
              )}
              </div>
            </ErrorBoundary>
          </div>
        )}
      </main>

      {/* Mobile bottom tab bar */}
      {isDashboardActive ? (
        <nav
          aria-label="Mobile navigation"
          className="pb-[env(safe-area-inset-bottom)] fixed right-0 bottom-0 left-0 z-30 border-t border-[#DCE7E7] bg-[#FFFFFF]/95 backdrop-blur-xs md:hidden"
        >
          <div className="grid min-h-[62px] grid-cols-6">
            {tabs.map((tab) => {
              const Icon = tab.icon;
              const isActive = tab.id === activeTab;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  aria-current={isActive ? 'page' : undefined}
                  className={`flex min-h-[44px] flex-col items-center justify-center gap-0.5 px-1 py-1.5 text-[10px] leading-tight font-semibold transition-colors ${
                    isActive ? 'text-[#1B6970]' : 'text-[#526061]'
                  }`}
                >
                  <Icon className="h-5 w-5 shrink-0" aria-hidden="true" />
                  <span className="max-w-full truncate leading-tight">{tab.label}</span>
                </button>
              );
            })}
          </div>
        </nav>
      ) : null}

      {isCAModalOpen && surplusSnapshot && yearlyEnvelopeMetrics && goalPlan ? (
        <CAConnectModal
          isOpen={isCAModalOpen}
          onClose={() => setIsCAModalOpen(false)}
          surplus={surplusSnapshot}
          yearlyMetrics={yearlyEnvelopeMetrics}
          goalPlan={goalPlan}
          copy={copy}
        />
      ) : null}

      <QuickSmsDrawer
        isOpen={isQuickSmsOpen}
        language={language}
        onClose={() => setIsQuickSmsOpen(false)}
        onMergeTransactions={(txs) =>
          handleIncrementalMerge(
            txs,
            'gpay_pdf',
            (added, skipped) => SYNC_HUB_COPY[language].sms.mergedToast(added, skipped)
          )
        }
      />
    </div>
  );
}
