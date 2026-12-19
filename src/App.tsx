import { useMemo, useRef, useState, type ChangeEvent } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Flame,
  Info,
  LayoutGrid,
  List,
  MessageCircle,
  Target,
  Trash2,
  Upload,
} from 'lucide-react';
import { analyzeStatement, buildCoachSummary, calculateGoalPlan } from '@shared/analyze';
import { formatINR } from '@shared/format';
import type {
  ApiErrorCode,
  CategoryId,
  CategoryOverrides,
  ChatMessage,
  ExtractedStatement,
  GoalInput,
  Language,
  StatementAnalysis,
} from '@shared/types';
import { CoachView } from '@src/components/CoachView';
import { GoalPlanView } from '@src/components/GoalPlanView';
import { LanguageSwitcher } from '@src/components/LanguageSwitcher';
import { LeaksView } from '@src/components/LeaksView';
import { OverviewView } from '@src/components/OverviewView';
import { TransactionsView } from '@src/components/TransactionsView';
import { UploadScreen } from '@src/components/UploadScreen';
import { createDemoStatement } from '@src/lib/demo-statement';
import { COPY } from '@src/lib/i18n';
import { createSampleStatementFile } from '@src/lib/sample-pdf';

type ActiveTab = 'overview' | 'leaks' | 'transactions' | 'plan' | 'coach';

const MAX_PDF_BYTES = 15 * 1024 * 1024;
const TRANSIENT_UPLOAD_ERRORS: ReadonlySet<ApiErrorCode> = new Set([
  'service_unavailable',
  'timeout',
  'quota_exceeded',
  'upstream_error',
  'network_error',
]);

export default function App() {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const lastFailedUploadRef = useRef<{ file: File; isSample: boolean } | null>(null);

  const [language, setLanguage] = useState<Language>('en');
  const [activeTab, setActiveTab] = useState<ActiveTab>('overview');
  const [isSample, setIsSample] = useState(false);
  const [isDemo, setIsDemo] = useState(false);

  // Kept strictly in React memory — never written to localStorage or sessionStorage.
  const [extracted, setExtracted] = useState<ExtractedStatement | null>(null);
  const [overrides, setOverrides] = useState<CategoryOverrides>({});

  const [isUploading, setIsUploading] = useState(false);
  const [uploadErrorCode, setUploadErrorCode] = useState<ApiErrorCode | null>(null);

  const [categoryFilter, setCategoryFilter] = useState<CategoryId | 'all'>('all');
  const [goalInput, setGoalInput] = useState<GoalInput>({
    goalName: 'Emergency fund',
    goalAmount: 50000,
    months: 10,
    monthlyIncomeOverride: null,
  });

  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const [isChatSending, setIsChatSending] = useState(false);
  const [chatErrorCode, setChatErrorCode] = useState<ApiErrorCode | null>(null);

  const copy = COPY[language];

  const uploadError = uploadErrorCode ? copy.errors[uploadErrorCode] : null;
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

  const goalPlan = useMemo(() => {
    if (!analysis) return null;
    return calculateGoalPlan(analysis, goalInput);
  }, [analysis, goalInput]);

  const coachSummary = useMemo(() => {
    if (!analysis) return null;
    return buildCoachSummary(analysis, goalPlan);
  }, [analysis, goalPlan]);

  function openFilePicker() {
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
      fileInputRef.current.click();
    }
  }

  function handleLanguageChange(nextLang: Language) {
    setLanguage(nextLang);
    if (typeof document !== 'undefined') {
      document.documentElement.lang = nextLang;
    }
  }

  function clearUploadError() {
    lastFailedUploadRef.current = null;
    setUploadErrorCode(null);
  }

  function clearAllData() {
    lastFailedUploadRef.current = null;
    setExtracted(null);
    setOverrides({});
    setIsSample(false);
    setIsDemo(false);
    setUploadErrorCode(null);
    setCategoryFilter('all');
    setChatMessages([]);
    setChatErrorCode(null);
    setActiveTab('overview');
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

  async function processPdfFile(file: File, sampleFlag = false) {
    setUploadErrorCode(null);

    const isPdfName = file.name.toLowerCase().endsWith('.pdf');
    const isPdfMime = file.type === '' || file.type === 'application/pdf';
    if (!isPdfName || !isPdfMime) {
      setUploadErrorCode('pdf_invalid_type');
      return;
    }

    if (file.size === 0) {
      setUploadErrorCode('pdf_empty_file');
      return;
    }

    if (file.size > MAX_PDF_BYTES) {
      setUploadErrorCode('pdf_too_large');
      return;
    }

    setIsUploading(true);
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 175000);
    try {
      const response = await fetch('api/extract', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/pdf',
          'X-File-Name': encodeURIComponent(file.name),
          'X-Language': language,
        },
        body: file,
        signal: controller.signal,
      });

      const data = (await response.json().catch(() => null)) as {
        extracted?: ExtractedStatement;
        error?: string;
        code?: string;
      } | null;

      if (!response.ok || !data?.extracted) {
        const code = resolveApiErrorCode(data?.code, response.status, 'upstream_error');
        lastFailedUploadRef.current = TRANSIENT_UPLOAD_ERRORS.has(code)
          ? { file, isSample: sampleFlag }
          : null;
        setUploadErrorCode(code);
        return;
      }

      lastFailedUploadRef.current = null;
      setExtracted(data.extracted);
      setOverrides({});
      setIsSample(sampleFlag);
      setIsDemo(false);
      setCategoryFilter('all');
      setChatMessages([]);
      setChatErrorCode(null);
      setActiveTab('overview');
    } catch (err) {
      const code: ApiErrorCode =
        err instanceof DOMException && err.name === 'AbortError' ? 'timeout' : 'network_error';
      lastFailedUploadRef.current = { file, isSample: sampleFlag };
      setUploadErrorCode(code);
    } finally {
      window.clearTimeout(timer);
      setIsUploading(false);
    }
  }

  function handleFileInputChange(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (file) {
      void processPdfFile(file, false);
    }
  }

  function handleTrySample() {
    const sampleFile = createSampleStatementFile();
    void processPdfFile(sampleFile, true);
  }

  function handleTryDemo() {
    if (isUploading) return;
    lastFailedUploadRef.current = null;
    setUploadErrorCode(null);
    setExtracted(createDemoStatement());
    setOverrides({});
    setIsSample(false);
    setIsDemo(true);
    setCategoryFilter('all');
    setGoalInput((prev) =>
      prev.monthlyIncomeOverride !== null ? { ...prev, monthlyIncomeOverride: null } : prev
    );
    setChatMessages([]);
    setChatErrorCode(null);
    setActiveTab('overview');
  }

  function handleRetryUpload() {
    const pending = lastFailedUploadRef.current;
    if (pending && !isUploading) {
      void processPdfFile(pending.file, pending.isSample);
    }
  }

  function handleOpenCategory(cat: CategoryId) {
    setCategoryFilter(cat);
    setActiveTab('transactions');
  }

  function handleChangeCategory(txId: string, category: CategoryId) {
    setOverrides((prev) => ({ ...prev, [txId]: category }));
  }

  async function sendCoachMessage(text: string) {
    if (!coachSummary || isChatSending) return;
    const trimmed = text.trim();
    if (!trimmed) return;

    const priorHistory = chatMessages;
    setChatMessages((prev) => [...prev, { role: 'user', text: trimmed }]);
    setChatErrorCode(null);
    setIsChatSending(true);
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 60000);

    try {
      const response = await fetch('api/coach', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Language': language },
        body: JSON.stringify({
          summary: coachSummary,
          language,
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

      if (!response.ok || !data?.reply) {
        setChatErrorCode(resolveApiErrorCode(data?.code, response.status, 'upstream_error'));
        return;
      }

      setChatMessages((prev) => [...prev, { role: 'assistant', text: data.reply! }]);
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        setChatErrorCode('timeout');
      } else {
        setChatErrorCode('network_error');
      }
    } finally {
      window.clearTimeout(timer);
      setIsChatSending(false);
    }
  }

  function handleAskFromAnywhere(question: string) {
    setActiveTab('coach');
    void sendCoachMessage(question);
  }

  const tabs: Array<{ id: ActiveTab; label: string; icon: typeof LayoutGrid }> = [
    { id: 'overview', label: copy.nav.overview, icon: LayoutGrid },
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

  const isLightCanvas = Boolean(analysis && (activeTab === 'overview' || activeTab === 'plan'));

  return (
    <div
      className={`flex min-h-dvh flex-col ${
        isLightCanvas ? 'bg-white text-[#2A3435]' : 'bg-slate-50 text-slate-900'
      }`}
    >
      <input
        ref={fileInputRef}
        type="file"
        accept="application/pdf,.pdf"
        onChange={handleFileInputChange}
        className="sr-only"
        aria-label="Upload bank or UPI statement PDF"
      />

      {/* Strict 3-zone single-row top bar */}
      <header className="sticky top-0 z-30 h-[56px] border-b border-slate-200 bg-white/95 backdrop-blur-xs">
        <div className="mx-auto flex h-full w-full max-w-6xl items-center justify-between gap-8 px-4 sm:px-6">
          <button
            type="button"
            onClick={() => (analysis ? setActiveTab('overview') : clearAllData())}
            className="text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0"
          >
            {copy.brand}
          </button>

          <nav aria-label="Primary" className="hidden items-center gap-6 md:flex">
            {analysis ? (
              tabs.map((tab) => {
                const isActive = tab.id === activeTab;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setActiveTab(tab.id)}
                    aria-current={isActive ? 'page' : undefined}
                    className={`min-h-[40px] border-b-2 text-sm font-medium whitespace-nowrap shrink-0 transition-colors ${
                      isActive
                        ? 'border-teal-700 text-slate-900'
                        : 'border-transparent text-slate-600 hover:border-slate-300 hover:text-slate-900'
                    }`}
                  >
                    {tab.label}
                  </button>
                );
              })
            ) : (
              <>
                <a
                  href="#how-it-works"
                  className="text-sm font-medium text-slate-600 whitespace-nowrap shrink-0 transition-colors hover:text-slate-900"
                >
                  {copy.nav.howItWorks}
                </a>
                <a
                  href="#privacy"
                  className="text-sm font-medium text-slate-600 whitespace-nowrap shrink-0 transition-colors hover:text-slate-900"
                >
                  {copy.nav.privacy}
                </a>
              </>
            )}
          </nav>

          <div className="flex items-center shrink-0">
            <button
              type="button"
              onClick={openFilePicker}
              disabled={isUploading}
              className="inline-flex min-h-[40px] items-center justify-center gap-2 rounded-lg bg-teal-700 px-4 text-sm font-medium text-white whitespace-nowrap shrink-0 transition-colors hover:bg-teal-800 disabled:opacity-50"
            >
              <Upload className="h-4 w-4" aria-hidden="true" />
              <span>{analysis ? copy.nav.newPdf : copy.nav.uploadPdf}</span>
            </button>
          </div>
        </div>
      </header>

      <main className={`flex-1 ${analysis ? 'pb-24 md:pb-12' : ''}`}>
        {!analysis || !goalPlan || !coachSummary ? (
          <UploadScreen
            language={language}
            onLanguageChange={handleLanguageChange}
            copy={copy}
            isLoading={isUploading}
            error={uploadError}
            onFileSelected={(file) => void processPdfFile(file, false)}
            onPickFileClick={openFilePicker}
            onTrySample={handleTrySample}
            onTryDemo={handleTryDemo}
            onRetry={
              uploadErrorCode &&
              TRANSIENT_UPLOAD_ERRORS.has(uploadErrorCode) &&
              lastFailedUploadRef.current
                ? handleRetryUpload
                : undefined
            }
            onClearError={clearUploadError}
          />
        ) : (
          <div className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-6 lg:py-8">
            {/* Workspace utility bar (unboxed statement metadata + language switch + clear data) */}
            <div className="mb-6 flex flex-col gap-3 border-b border-slate-200 pb-4 lg:flex-row lg:items-center lg:justify-between">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  {isDemo ? (
                    <span className="inline-flex items-center gap-1 rounded-full border border-[#1B6970]/45 bg-[#A8EEF6]/45 px-2.5 py-0.5 text-xs font-semibold text-[#005B62] whitespace-nowrap">
                      <Info className="h-3 w-3 shrink-0" aria-hidden="true" />
                      <span>{copy.workspace.demoBadge}</span>
                    </span>
                  ) : null}
                  <p className="min-w-0 text-xs leading-snug text-slate-600 sm:truncate sm:text-sm">
                    {metaParts.join(' · ')}
                  </p>
                </div>
                <p className="mt-1 flex items-center gap-1.5 text-xs font-medium">
                  {analysis.reconciliation.status === 'matched' ? (
                    <>
                      <CheckCircle2 className="h-3.5 w-3.5 text-emerald-700" aria-hidden="true" />
                      <span className="text-emerald-700">{copy.workspace.balanceMatched}</span>
                    </>
                  ) : analysis.reconciliation.status === 'mismatch' ? (
                    <>
                      <AlertTriangle className="h-3.5 w-3.5 text-red-700" aria-hidden="true" />
                      <span className="text-red-700 tabular-nums">
                        {copy.workspace.balanceMismatch(
                          formatINR(Math.abs(analysis.reconciliation.difference ?? 0), 'exact')
                        )}
                      </span>
                    </>
                  ) : (
                    <>
                      <Info className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
                      <span className="text-slate-600">{copy.workspace.balanceUnavailable}</span>
                    </>
                  )}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <LanguageSwitcher language={language} onChange={handleLanguageChange} />
                <button
                  type="button"
                  onClick={clearAllData}
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 text-sm font-medium text-slate-700 whitespace-nowrap transition-colors hover:bg-slate-50 hover:text-slate-900"
                >
                  <Trash2 className="h-4 w-4" aria-hidden="true" />
                  <span>{copy.nav.clearData}</span>
                </button>
              </div>
            </div>

            {uploadError ? (
              <div
                role="alert"
                className="mb-6 flex items-center justify-between gap-3 rounded-lg bg-red-50 px-4 py-3 text-sm text-red-800"
              >
                <span>{uploadError}</span>
                <div className="flex items-center gap-3 shrink-0">
                  {uploadErrorCode &&
                  TRANSIENT_UPLOAD_ERRORS.has(uploadErrorCode) &&
                  lastFailedUploadRef.current ? (
                    <button
                      type="button"
                      onClick={handleRetryUpload}
                      disabled={isUploading}
                      className="text-xs font-semibold underline disabled:opacity-50"
                    >
                      {copy.landing.tryAgain}
                    </button>
                  ) : null}
                  <button
                    type="button"
                    onClick={clearUploadError}
                    className="text-xs font-medium underline"
                  >
                    {copy.errors.dismiss}
                  </button>
                </div>
              </div>
            ) : null}

            {isUploading ? (
              <div className="rounded-xl border border-slate-200 bg-white p-10 text-center">
                <p className="text-base font-semibold text-slate-900">
                  {copy.landing.readingTitle}
                </p>
                <p className="mt-1 text-sm text-slate-500">{copy.landing.readingSubtitle}</p>
              </div>
            ) : activeTab === 'overview' ? (
              <OverviewView
                analysis={analysis}
                copy={copy}
                onOpenCategory={handleOpenCategory}
                onOpenLeaks={() => setActiveTab('leaks')}
                onOpenCoach={() => setActiveTab('coach')}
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
              <CoachView
                language={language}
                onLanguageChange={handleLanguageChange}
                copy={copy}
                summary={coachSummary}
                messages={chatMessages}
                isSending={isChatSending}
                error={chatError}
                onSendMessage={(text) => void sendCoachMessage(text)}
                onClearChat={() => {
                  setChatMessages([]);
                  setChatErrorCode(null);
                }}
              />
            )}
          </div>
        )}
      </main>

      {/* Mobile bottom tab bar (only shown when a statement is loaded; 56px + 58px = 114px <= 15% of 844px) */}
      {analysis ? (
        <nav
          aria-label="Mobile navigation"
          className="pb-safe fixed right-0 bottom-0 left-0 z-30 border-t border-slate-200 bg-white/95 backdrop-blur-xs md:hidden"
        >
          <div className="grid h-[56px] grid-cols-5">
            {tabs.map((tab) => {
              const Icon = tab.icon;
              const isActive = tab.id === activeTab;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  aria-current={isActive ? 'page' : undefined}
                  className={`flex min-h-[44px] flex-col items-center justify-center gap-0.5 px-1 text-[10px] font-medium transition-colors ${
                    isActive ? 'text-teal-700' : 'text-slate-500'
                  }`}
                >
                  <Icon className="h-5 w-5" aria-hidden="true" />
                  <span className="max-w-full truncate">{tab.label}</span>
                </button>
              );
            })}
          </div>
        </nav>
      ) : null}
    </div>
  );
}
