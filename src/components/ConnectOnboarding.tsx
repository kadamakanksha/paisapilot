import { type FormEvent, useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  Check,
  CheckCircle2,
  Compass,
  FileText,
  Info,
  Loader2,
  Lock,
  Mail,
  PlayCircle,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react';
import type { Language } from '@shared/types';
import { AUTOPILOT_ONBOARDING_COPY } from '@src/data/translations';
import type { RawExtractedTransaction } from '@src/types/statement';
import { disconnectGmailSession } from '@src/utils/gmailAuth';
import { Card } from './ui';

export interface GmailSyncConnection {
  maskedEmail: string;
  mode: 'live_oauth' | 'sandbox' | 'demo_sync' | 'imap_live';
  emailsScanned: number;
  alertsMatched: number;
  pdfsParsed?: number;
  lastSyncedAt: string;
}

interface ImapStatusPayload {
  ok?: boolean;
  configured?: boolean;
  sandboxAvailable?: boolean;
  allowedSenderDomains?: string[];
}

interface ImapStatementItem {
  messageId: string;
  subject: string;
  from: string;
  date: string;
  filename: string;
  sizeBytes: number;
  isPasswordProtected: boolean;
}

interface ImapFetchPayload {
  ok?: boolean;
  mode?: 'imap_live';
  stored?: boolean;
  scannedCount?: number;
  statements?: ImapStatementItem[];
  code?: string;
  error?: string;
}

interface ImapParsePayload {
  ok?: boolean;
  mode?: 'imap_live';
  filename?: string;
  bankName?: string;
  statementPeriod?: string;
  openingBalance?: number | null;
  closingBalance?: number | null;
  rawTransactions?: RawExtractedTransaction[];
  code?: string;
  error?: string;
}

interface DemoSyncPayload {
  ok?: boolean;
  mode?: 'demo_sync';
  maskedEmail?: string;
  bankName?: string;
  statementPeriod?: string;
  openingBalance?: number;
  closingBalance?: number;
  emailsScanned?: number;
  alertsMatched?: number;
  pdfsParsed?: number;
  lastSyncedAt?: string;
  transactions?: RawExtractedTransaction[];
}

export interface ConnectOnboardingProps {
  language: Language;
  gmailConnection: GmailSyncConnection | null;
  mergedTransactionCount: number;
  onGmailConnected: (params: {
    connection: GmailSyncConnection;
    transactions: RawExtractedTransaction[];
    openDashboard?: boolean;
    bankName?: string;
    statementPeriod?: string;
    openingBalance?: number | null;
    closingBalance?: number | null;
  }) => void;
  onDisconnectGmail: () => void;
  onOpenDashboard: () => void;
  onTryDemo: () => void;
}

const DEFAULT_ALLOWED_DOMAINS = [
  'hdfcbank.net',
  'icicibank.com',
  'sbi.co.in',
  'axisbank.com',
  'kotak.com',
  'yesbank.in',
  'paytm.com',
];

function waitMs(ms: number): Promise<void> {
  return new Promise((resolve) => {
    window.setTimeout(resolve, ms);
  });
}

function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || !window.matchMedia) return false;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 KB';
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${Math.round(kb)} KB`;
  return `${(kb / 1024).toFixed(1)} MB`;
}

function maskEmailForDisplay(email: string): string {
  const trimmed = email.trim();
  const atIdx = trimmed.indexOf('@');
  if (atIdx <= 0) return trimmed;
  const local = trimmed.slice(0, atIdx);
  const domain = trimmed.slice(atIdx);
  const prefix = local.slice(0, Math.min(2, local.length));
  return `${prefix}•••${domain}`;
}

export function ConnectOnboarding({
  language,
  gmailConnection,
  mergedTransactionCount,
  onGmailConnected,
  onDisconnectGmail,
  onOpenDashboard,
  onTryDemo,
}: ConnectOnboardingProps) {
  const c = AUTOPILOT_ONBOARDING_COPY[language];
  const mountedRef = useRef(true);

  const [allowedDomains, setAllowedDomains] = useState<string[]>(DEFAULT_ALLOWED_DOMAINS);
  const [imapConfigured, setImapConfigured] = useState<boolean | null>(null);
  const [emailInput, setEmailInput] = useState<string>('');
  const [fetchStage, setFetchStage] = useState<0 | 1 | 2 | 3>(0);
  const [isSandboxLoading, setIsSandboxLoading] = useState<boolean>(false);
  const [parsingId, setParsingId] = useState<string | null>(null);

  const [statements, setStatements] = useState<ImapStatementItem[]>([]);
  const [scannedCount, setScannedCount] = useState<number>(0);
  const [hasSearched, setHasSearched] = useState<boolean>(false);
  const [passwords, setPasswords] = useState<Record<string, string>>({});
  const [passwordPromptIds, setPasswordPromptIds] = useState<Record<string, boolean>>({});
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [errorTone, setErrorTone] = useState<'warning' | 'neutral'>('warning');

  useEffect(() => {
    mountedRef.current = true;
    void fetch('api/gmail/imap/status', { method: 'GET' })
      .then((res) => (res.ok ? (res.json() as Promise<ImapStatusPayload>) : null))
      .then((data) => {
        if (!mountedRef.current || !data?.ok) return;
        setImapConfigured(Boolean(data.configured));
        if (Array.isArray(data.allowedSenderDomains) && data.allowedSenderDomains.length > 0) {
          setAllowedDomains(data.allowedSenderDomains);
        }
      })
      .catch(() => {
        if (mountedRef.current) setImapConfigured(false);
      });
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const isFetching = fetchStage > 0;
  const isBusy = isFetching || isSandboxLoading || Boolean(parsingId);
  const isLinked = Boolean(gmailConnection && mergedTransactionCount > 0);

  function getTrimmedEmail(): string {
    return emailInput.trim();
  }

  function isValidEmail(value: string): boolean {
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
  }

  async function handleFetchStatements(e?: FormEvent) {
    e?.preventDefault();
    if (isBusy) return;

    const email = getTrimmedEmail();
    if (!isValidEmail(email)) {
      setErrorTone('warning');
      setErrorMessage(c.imap.invalidEmail);
      return;
    }

    const stepDelay = prefersReducedMotion() ? 80 : 420;
    setErrorMessage(null);
    setHasSearched(false);
    setStatements([]);
    setPasswords({});
    setPasswordPromptIds({});
    setFetchStage(1);

    try {
      const fetchPromise = fetch('api/gmail/imap/fetch', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email }),
      }).then(async (res) => {
        const data = (await res.json().catch(() => null)) as ImapFetchPayload | null;
        return { ok: res.ok, status: res.status, data };
      });

      await waitMs(stepDelay);
      if (!mountedRef.current) return;
      setFetchStage(2);

      const { ok, status, data } = await fetchPromise;
      if (!mountedRef.current) return;

      if (!ok || !data?.ok) {
        setFetchStage(0);
        if (status === 503 && data?.code === 'imap_not_configured') {
          setImapConfigured(false);
          setErrorTone('neutral');
          setErrorMessage(c.imap.notConfiguredNote);
        } else {
          setErrorTone('warning');
          setErrorMessage(data?.error || c.gmail.reauthPrompt);
        }
        return;
      }

      setFetchStage(3);
      await waitMs(stepDelay);
      if (!mountedRef.current) return;

      const list = Array.isArray(data.statements) ? data.statements : [];
      setScannedCount(typeof data.scannedCount === 'number' ? data.scannedCount : 0);
      setStatements(list);
      setHasSearched(true);
      setFetchStage(0);
    } catch {
      if (!mountedRef.current) return;
      setFetchStage(0);
      setErrorTone('warning');
      setErrorMessage('Could not reach the server. Please retry or load sandbox bank alerts.');
    }
  }

  async function handleParseStatement(item: ImapStatementItem) {
    if (isBusy) return;
    setErrorMessage(null);
    setParsingId(item.messageId);

    try {
      const password = (passwords[item.messageId] ?? '').trim();
      const res = await fetch('api/gmail/imap/parse', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          messageId: item.messageId,
          ...(password ? { password } : {}),
        }),
      });
      const data = (await res.json().catch(() => null)) as ImapParsePayload | null;
      if (!mountedRef.current) return;

      if (!res.ok || !data?.ok || !Array.isArray(data.rawTransactions) || data.rawTransactions.length === 0) {
        setParsingId(null);
        // Remove spent/cleared buffer entry so the user can retry cleanly via Re-fetch.
        // Keep the PDF card visible on pdf_password_required, pdf_wrong_password, and pdf_decrypt_timeout.
        if (data?.code === 'statement_expired' || data?.code === 'pdf_encrypted_unsupported') {
          setStatements((prev) => prev.filter((s) => s.messageId !== item.messageId));
          setPasswords((prev) => {
            const next = { ...prev };
            delete next[item.messageId];
            return next;
          });
          setPasswordPromptIds((prev) => {
            const next = { ...prev };
            delete next[item.messageId];
            return next;
          });
        } else if (
          res.status === 422 &&
          (data?.code === 'pdf_password_required' || data?.code === 'pdf_wrong_password')
        ) {
          setPasswordPromptIds((prev) => ({ ...prev, [item.messageId]: true }));
        }
        setErrorTone('warning');
        setErrorMessage(
          data?.error || 'Could not parse this PDF statement. Please retry or load sandbox bank alerts.'
        );
        return;
      }

      const txList = data.rawTransactions;
      const displayEmail = getTrimmedEmail();
      setPasswords({});
      setPasswordPromptIds({});
      setParsingId(null);

      onGmailConnected({
        connection: {
          maskedEmail: displayEmail ? maskEmailForDisplay(displayEmail) : 'Gmail IMAP',
          mode: 'imap_live',
          emailsScanned: scannedCount || 1,
          alertsMatched: txList.length,
          pdfsParsed: 1,
          lastSyncedAt: new Date().toISOString(),
        },
        transactions: txList,
        bankName: data.bankName || item.from || 'Bank Statement PDF',
        statementPeriod: data.statementPeriod,
        openingBalance: typeof data.openingBalance === 'number' ? data.openingBalance : null,
        closingBalance: typeof data.closingBalance === 'number' ? data.closingBalance : null,
        openDashboard: true,
      });
    } catch {
      if (!mountedRef.current) return;
      setParsingId(null);
      setErrorTone('warning');
      setErrorMessage('Could not parse this PDF right now. Please retry or load sandbox bank alerts.');
    }
  }

  async function handleLoadSandboxAlerts() {
    if (isBusy) return;
    setErrorMessage(null);
    setIsSandboxLoading(true);
    const email = isValidEmail(getTrimmedEmail()) ? getTrimmedEmail() : 'demo.earner@gmail.com';

    try {
      const res = await fetch('api/gmail/demo-sync', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email }),
      });
      const data = (await res.json().catch(() => null)) as DemoSyncPayload | null;
      if (!mountedRef.current) return;

      if (!res.ok || !data?.ok || !Array.isArray(data.transactions) || data.transactions.length === 0) {
        setIsSandboxLoading(false);
        onTryDemo();
        return;
      }

      setIsSandboxLoading(false);
      onGmailConnected({
        connection: {
          maskedEmail: data.maskedEmail ?? maskEmailForDisplay(email),
          mode: 'demo_sync',
          emailsScanned: data.emailsScanned ?? 24,
          alertsMatched: data.alertsMatched ?? data.transactions.length,
          pdfsParsed: data.pdfsParsed ?? 2,
          lastSyncedAt: data.lastSyncedAt ?? new Date().toISOString(),
        },
        transactions: data.transactions,
        bankName: data.bankName,
        statementPeriod: data.statementPeriod,
        openingBalance: typeof data.openingBalance === 'number' ? data.openingBalance : null,
        closingBalance: typeof data.closingBalance === 'number' ? data.closingBalance : null,
        openDashboard: true,
      });
    } catch {
      if (!mountedRef.current) return;
      setIsSandboxLoading(false);
      onTryDemo();
    }
  }

  function handleResetSearch() {
    setStatements([]);
    setPasswords({});
    setPasswordPromptIds({});
    setHasSearched(false);
    setErrorMessage(null);
  }

  async function handleDisconnectGmailClick() {
    await disconnectGmailSession();
    handleResetSearch();
    onDisconnectGmail();
  }

  const coPilotSteps = [
    { num: '1', label: c.steps.step1, icon: Mail, done: Boolean(gmailConnection) },
    { num: '2', label: c.steps.step2, icon: RefreshCw, done: isLinked },
    { num: '3', label: c.steps.step3, icon: Compass, done: false },
  ];

  const fetchProgressSteps = [
    { step: 1, label: c.imap.step1 },
    { step: 2, label: c.imap.step2 },
    { step: 3, label: c.imap.step3 },
  ];

  return (
    <div className="mx-auto w-full max-w-[1200px] px-4 py-8 sm:px-6 lg:py-14">
      <section className="grid items-stretch gap-8 lg:grid-cols-12 lg:gap-12">
        {/* Left column: calm co-pilot promise & 3-step strip */}
        <div className="flex flex-col justify-center lg:col-span-6">
          <div className="inline-flex w-fit items-center gap-2 rounded-full bg-[#A8EEF6]/60 px-3.5 py-1.5 text-xs font-semibold text-[#1B6970]">
            <Compass className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>{c.badge}</span>
          </div>

          <h1 className="mt-5 max-w-xl text-3xl font-bold tracking-tight text-balance text-[#1E2A2B] sm:text-4xl lg:text-[2.75rem] lg:leading-[1.14]">
            {c.headline}
          </h1>

          {/* 3-Step Co-Pilot Strip */}
          <div
            className="mt-6 rounded-[20px] border border-[#DCE7E7] bg-[#FFFFFF] p-4 shadow-[var(--shadow-card)] sm:p-5"
            aria-label="Onboarding steps"
          >
            <ol className="flex items-center justify-between gap-2">
              {coPilotSteps.map((step, idx) => {
                const Icon = step.icon;
                return (
                  <li key={step.num} className="flex min-w-0 flex-1 items-center gap-2">
                    <div
                      className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl transition-colors ${
                        step.done
                          ? 'bg-[#E7F6EE] text-[#176B45]'
                          : idx === 0
                            ? 'bg-[#1B6970] text-white'
                            : 'bg-[#E8F3F4] text-[#1B6970]'
                      }`}
                    >
                      {step.done ? (
                        <Check className="h-4 w-4" aria-hidden="true" />
                      ) : (
                        <Icon className="h-4 w-4" aria-hidden="true" />
                      )}
                    </div>
                    <div className="min-w-0">
                      <span className="block text-[10px] font-semibold uppercase tracking-wide text-[#526061]">
                        {step.num}
                      </span>
                      <span className="block truncate text-xs font-semibold text-[#1E2A2B] sm:text-sm">
                        {step.label}
                      </span>
                    </div>
                    {idx < coPilotSteps.length - 1 ? (
                      <ArrowRight
                        className="ml-auto hidden h-4 w-4 shrink-0 text-[#B8CECF] sm:block"
                        aria-hidden="true"
                      />
                    ) : null}
                  </li>
                );
              })}
            </ol>
          </div>

          <p className="mt-5 flex items-start gap-2 text-xs leading-relaxed text-[#526061]">
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#176B45]" aria-hidden="true" />
            <span>{c.privacy.footerText}</span>
          </p>
        </div>

        {/* Right column: Gmail IMAP Statement Fetcher card */}
        <div className="flex flex-col lg:col-span-6">
          <div className="flex flex-1 flex-col justify-between rounded-[20px] border border-[#DCE7E7] bg-[#FFFFFF] p-6 shadow-[var(--shadow-card)] sm:p-8">
            <div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex min-w-0 items-center gap-3">
                  <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#E8F3F4] text-[#1B6970]">
                    <Mail className="h-5 w-5" aria-hidden="true" />
                  </div>
                  <div className="min-w-0">
                    <span className="block text-[11px] font-semibold uppercase tracking-wide text-[#1B6970]">
                      {c.gmail.eyebrow}
                    </span>
                    <h2 className="text-lg font-bold leading-snug text-[#1E2A2B] sm:text-xl">
                      {c.gmail.title}
                    </h2>
                  </div>
                </div>

                <span
                  className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold ${
                    gmailConnection
                      ? 'bg-[#E7F6EE] text-[#176B45]'
                      : 'bg-[#E8F3F4] text-[#1B6970]'
                  }`}
                >
                  <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>{gmailConnection ? c.gmail.linkedBadge : c.imap.badge}</span>
                </span>
              </div>

              <p className="mt-3 text-sm leading-relaxed text-[#526061]">{c.imap.subtitle}</p>

              {/* Supported Indian bank & UPI senders */}
              <div className="mt-5 rounded-xl border border-[#DCE7E7] bg-[#F6FAFA] p-4">
                <p className="text-xs font-semibold text-[#1E2A2B]">
                  {c.gmail.allowedSendersLabel}
                </p>
                <div className="mt-2.5 flex flex-wrap gap-1.5">
                  {allowedDomains.map((domain) => (
                    <span
                      key={domain}
                      className="rounded-full border border-[#DCE7E7] bg-white px-2.5 py-0.5 text-[11px] font-medium text-[#526061]"
                    >
                      {domain}
                    </span>
                  ))}
                </div>
                <p className="mt-2.5 text-[11px] text-[#526061]">{c.gmail.neverReadsPersonal}</p>
              </div>
            </div>

            <div className="mt-6 flex flex-col gap-3.5">
              {/* Connected summary when returning from dashboard */}
              {gmailConnection && !hasSearched && !isFetching && !errorMessage ? (
                <div className="flex flex-col gap-3 rounded-[16px] border border-[#BFE3CE] bg-[#E7F6EE]/70 p-4">
                  <div className="flex items-start gap-3">
                    <CheckCircle2
                      className="mt-0.5 h-5 w-5 shrink-0 text-[#176B45]"
                      aria-hidden="true"
                    />
                    <div className="min-w-0">
                      <p className="break-words text-sm font-semibold text-[#1E2A2B]">
                        {c.gmail.linkedSummary(
                          gmailConnection.maskedEmail,
                          gmailConnection.alertsMatched,
                          gmailConnection.emailsScanned
                        )}
                      </p>
                      <p className="mt-1 text-xs font-medium text-[#176B45]">
                        {c.actions.readyNote(mergedTransactionCount)}
                      </p>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={onOpenDashboard}
                      disabled={!isLinked}
                      className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-full bg-[#1B6970] px-5 text-sm font-semibold text-white transition-colors hover:bg-[#15555B] disabled:opacity-50"
                    >
                      <span>{c.actions.openDashboard}</span>
                      <ArrowRight className="h-4 w-4 shrink-0" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDisconnectGmailClick()}
                      className="inline-flex min-h-[44px] items-center justify-center rounded-full border border-[#BFE3CE] bg-white px-4 text-xs font-semibold text-[#526061] transition-colors hover:bg-[#F6FAFA] hover:text-[#1E2A2B]"
                    >
                      {c.gmail.disconnectGmail}
                    </button>
                  </div>
                </div>
              ) : isFetching ? (
                /* Calm 3-Step IMAP Fetch Progress */
                <div
                  className="rounded-[16px] border border-[#DCE7E7] bg-[#F6FAFA] p-4 sm:p-5"
                  role="status"
                  aria-live="polite"
                >
                  <ol className="space-y-3">
                    {fetchProgressSteps.map(({ step, label }) => {
                      const done = fetchStage > step;
                      const active = fetchStage === step;
                      return (
                        <li
                          key={step}
                          className={`flex items-start gap-3 text-xs leading-relaxed transition-opacity duration-200 sm:text-sm ${
                            done || active ? 'opacity-100' : 'opacity-45'
                          }`}
                        >
                          <span
                            className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full ${
                              done
                                ? 'bg-[#E7F6EE] text-[#176B45]'
                                : active
                                  ? 'bg-[#E8F3F4] text-[#1B6970]'
                                  : 'bg-[#DCE7E7]/60 text-[#526061]'
                            }`}
                          >
                            {done ? (
                              <Check className="h-3.5 w-3.5" aria-hidden="true" />
                            ) : active ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                            ) : (
                              <span className="h-1.5 w-1.5 rounded-full bg-current" />
                            )}
                          </span>
                          <span
                            className={`min-w-0 break-words ${
                              done
                                ? 'font-medium text-[#176B45]'
                                : active
                                  ? 'font-semibold text-[#1E2A2B]'
                                  : 'text-[#526061]'
                            }`}
                          >
                            {label}
                          </span>
                        </li>
                      );
                    })}
                  </ol>
                </div>
              ) : hasSearched && statements.length > 0 ? (
                /* List of found bank statement PDFs */
                <div className="flex flex-col gap-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="min-w-0 text-sm font-semibold text-[#1E2A2B]">
                      <span>{c.imap.foundTitle(statements.length)}</span>
                      <span className="font-normal text-[#526061]">
                        {' '}
                        · {c.imap.scannedSummary(scannedCount)}
                      </span>
                    </p>
                    <button
                      type="button"
                      onClick={handleResetSearch}
                      disabled={isBusy}
                      className="min-h-[44px] shrink-0 text-xs font-semibold text-[#1B6970] underline-offset-2 hover:underline disabled:opacity-50 md:min-h-0"
                    >
                      {c.imap.clearList}
                    </button>
                  </div>

                  {errorMessage ? (
                    <div
                      role="alert"
                      className="flex flex-col gap-2.5 rounded-xl border border-[#F2C7B3] bg-[#FFF6F2] p-3.5 text-xs leading-relaxed text-[#9B4500]"
                    >
                      <div className="flex items-start gap-2">
                        <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                        <span>{errorMessage}</span>
                      </div>
                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          onClick={() => void handleFetchStatements()}
                          disabled={isBusy}
                          className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full border border-[#F2C7B3] bg-white px-4 text-xs font-semibold text-[#9B4500] hover:bg-[#FFEDE5]"
                        >
                          <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>{c.imap.retryButton}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleLoadSandboxAlerts()}
                          disabled={isBusy}
                          className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full bg-[#1B6970] px-4 text-xs font-semibold text-white hover:bg-[#15555B]"
                        >
                          <span>{c.imap.sandboxFallback}</span>
                        </button>
                      </div>
                    </div>
                  ) : null}

                  <ul className="max-h-[540px] space-y-3 overflow-y-auto pr-0.5">
                    {statements.map((item) => {
                      const isThisParsing = parsingId === item.messageId;
                      const showPasswordInput = Boolean(passwordPromptIds[item.messageId]);
                      return (
                        <li
                          key={item.messageId}
                          className="rounded-[16px] border border-[#DCE7E7] bg-[#F6FAFA] p-4"
                        >
                          <div className="flex items-start gap-3">
                            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white text-[#1B6970] shadow-xs">
                              <FileText className="h-5 w-5" aria-hidden="true" />
                            </div>
                            <div className="min-w-0 flex-1">
                              <div className="flex flex-wrap items-center gap-2">
                                <p className="min-w-0 break-words text-sm font-semibold text-[#1E2A2B]">
                                  {item.filename}
                                </p>
                                {showPasswordInput ? (
                                  <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[#FFEDE5] px-2 py-0.5 text-[10px] font-semibold text-[#9B4500]">
                                    <Lock className="h-3 w-3 shrink-0" aria-hidden="true" />
                                    <span>{c.imap.lockedBadge}</span>
                                  </span>
                                ) : null}
                              </div>
                              <p className="mt-0.5 break-words text-xs text-[#526061]">
                                {item.from}
                              </p>
                              <p className="mt-0.5 text-[11px] font-medium text-[#526061] tabular-nums">
                                {item.date} · {formatFileSize(item.sizeBytes)}
                              </p>
                            </div>
                          </div>

                          <div className="mt-3 flex flex-col gap-2">
                            {showPasswordInput ? (
                              <>
                                <label className="sr-only" htmlFor={`pdf-pass-${item.messageId}`}>
                                  {c.imap.passwordLabel}
                                </label>
                                <input
                                  id={`pdf-pass-${item.messageId}`}
                                  type="password"
                                  autoComplete="off"
                                  value={passwords[item.messageId] ?? ''}
                                  onChange={(e) =>
                                    setPasswords((prev) => ({
                                      ...prev,
                                      [item.messageId]: e.target.value,
                                    }))
                                  }
                                  placeholder={c.imap.passwordPlaceholder}
                                  disabled={isBusy}
                                  className="min-h-[44px] w-full rounded-xl border border-[#B8CECF] bg-white px-3.5 text-base text-[#1E2A2B] placeholder:text-[#7D8C8D] focus:border-[#1B6970] focus:outline-none focus:ring-2 focus:ring-[#A8EEF6] sm:text-sm"
                                />
                              </>
                            ) : null}
                            <button
                              type="button"
                              onClick={() => void handleParseStatement(item)}
                              disabled={isBusy}
                              className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-full bg-[#1B6970] px-5 text-sm font-semibold text-white transition-colors hover:bg-[#15555B] disabled:opacity-60"
                            >
                              {isThisParsing ? (
                                <>
                                  <Loader2 className="h-4 w-4 animate-spin shrink-0" aria-hidden="true" />
                                  <span>{c.imap.parsingLabel}</span>
                                </>
                              ) : (
                                <>
                                  <span>{c.imap.parseButton}</span>
                                  <ArrowRight className="h-4 w-4 shrink-0" aria-hidden="true" />
                                </>
                              )}
                            </button>
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              ) : (
                /* Email Input Form + Empty/Error Fallback */
                <form onSubmit={(e) => void handleFetchStatements(e)} className="flex flex-col gap-3.5">
                  <div className="flex flex-col gap-1.5">
                    <label
                      htmlFor="gmail-address-input"
                      className="text-xs font-semibold text-[#1E2A2B]"
                    >
                      {c.gmail.emailLabel}
                    </label>
                    <input
                      id="gmail-address-input"
                      type="email"
                      inputMode="email"
                      autoComplete="email"
                      value={emailInput}
                      onChange={(e) => {
                        setEmailInput(e.target.value);
                        if (errorMessage) setErrorMessage(null);
                      }}
                      placeholder={c.gmail.emailPlaceholder}
                      className="min-h-[46px] w-full rounded-xl border border-[#B8CECF] bg-[#FFFFFF] px-3.5 text-base text-[#1E2A2B] placeholder:text-[#7D8C8D] transition-colors focus:border-[#1B6970] focus:outline-none focus:ring-2 focus:ring-[#A8EEF6] sm:text-sm"
                    />
                    <p className="text-[11px] text-[#526061]">{c.imap.emailHint}</p>
                  </div>

                  {imapConfigured === false && !errorMessage ? (
                    <div className="flex items-start gap-2 rounded-xl border border-[#DCE7E7] bg-[#F6FAFA] px-3.5 py-2.5 text-xs leading-relaxed text-[#526061]">
                      <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#1B6970]" aria-hidden="true" />
                      <span>{c.imap.notConfiguredNote}</span>
                    </div>
                  ) : null}

                  {hasSearched && statements.length === 0 && !errorMessage ? (
                    <div className="flex flex-col gap-2.5 rounded-xl border border-[#DCE7E7] bg-[#F6FAFA] p-4 text-xs leading-relaxed text-[#526061]">
                      <p className="text-sm font-semibold text-[#1E2A2B]">{c.imap.emptyTitle}</p>
                      <p>{c.imap.emptyBody}</p>
                      <div className="flex flex-wrap gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => void handleFetchStatements()}
                          disabled={isBusy}
                          className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full border border-[#B8CECF] bg-white px-4 text-xs font-semibold text-[#1E2A2B] hover:bg-[#EEF6F6]"
                        >
                          <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>{c.imap.retryButton}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleLoadSandboxAlerts()}
                          disabled={isBusy}
                          className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full bg-[#1B6970] px-4 text-xs font-semibold text-white hover:bg-[#15555B]"
                        >
                          {isSandboxLoading ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                          ) : null}
                          <span>{c.imap.sandboxFallback}</span>
                        </button>
                      </div>
                    </div>
                  ) : null}

                  {errorMessage ? (
                    <div
                      role="alert"
                      className={`flex flex-col gap-2.5 rounded-xl border p-3.5 text-xs leading-relaxed ${
                        errorTone === 'warning'
                          ? 'border-[#F2C7B3] bg-[#FFF6F2] text-[#9B4500]'
                          : 'border-[#DCE7E7] bg-[#F6FAFA] text-[#526061]'
                      }`}
                    >
                      <div className="flex items-start gap-2">
                        {errorTone === 'warning' ? (
                          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                        ) : (
                          <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#1B6970]" aria-hidden="true" />
                        )}
                        <span>{errorMessage}</span>
                      </div>
                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          onClick={() => void handleFetchStatements()}
                          disabled={isBusy}
                          className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-full border bg-white px-4 text-xs font-semibold ${
                            errorTone === 'warning'
                              ? 'border-[#F2C7B3] text-[#9B4500] hover:bg-[#FFEDE5]'
                              : 'border-[#B8CECF] text-[#1E2A2B] hover:bg-[#EEF6F6]'
                          }`}
                        >
                          <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>{c.imap.retryButton}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleLoadSandboxAlerts()}
                          disabled={isBusy}
                          className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full bg-[#1B6970] px-4 text-xs font-semibold text-white hover:bg-[#15555B]"
                        >
                          {isSandboxLoading ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                          ) : null}
                          <span>{c.imap.sandboxFallback}</span>
                        </button>
                      </div>
                    </div>
                  ) : null}

                  {/* Primary CTA: Fetch Bank Statements from Gmail */}
                  <button
                    type="submit"
                    disabled={isBusy}
                    className="inline-flex min-h-[48px] w-full items-center justify-center gap-2.5 rounded-full bg-[#1B6970] px-6 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-[#15555B] disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1B6970] focus-visible:ring-offset-2"
                  >
                    <Mail className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>{c.imap.fetchButton}</span>
                    <ArrowRight className="h-4 w-4 shrink-0" aria-hidden="true" />
                  </button>

                  {/* Friendly always-accessible sandbox fallback */}
                  <button
                    type="button"
                    onClick={() => void handleLoadSandboxAlerts()}
                    disabled={isBusy}
                    className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-full border border-[#DCE7E7] bg-[#F6FAFA] px-5 text-xs font-semibold text-[#1B6970] transition-colors hover:border-[#B8CECF] hover:bg-[#E8F3F4] disabled:opacity-50"
                  >
                    {isSandboxLoading ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin shrink-0" aria-hidden="true" />
                    ) : (
                      <RefreshCw className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    )}
                    <span>{c.imap.sandboxFallback}</span>
                  </button>
                </form>
              )}

              {/* Secondary One-Click Try Demo Data button */}
              <div className="flex flex-col items-center border-t border-[#DCE7E7] pt-3.5 text-center">
                <button
                  type="button"
                  onClick={onTryDemo}
                  disabled={isBusy}
                  className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-full border border-[#B8CECF] bg-white px-5 text-sm font-semibold text-[#1B6970] transition-colors hover:border-[#1B6970] hover:bg-[#E8F3F4] disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1B6970] focus-visible:ring-offset-2"
                >
                  <PlayCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{c.actions.tryDemo}</span>
                </button>
                <p className="mt-1.5 text-xs text-[#526061]">{c.actions.demoNote}</p>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section id="how-it-works" className="mt-16 scroll-mt-20">
        <div className="grid gap-5 md:grid-cols-3">
          <Card padding="md">
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-[#E8F3F4] text-sm font-bold text-[#1B6970]">
              1
            </span>
            <h3 className="mt-3 text-base font-semibold text-[#1E2A2B]">
              {c.privacy.card1Title}
            </h3>
            <p className="mt-1.5 text-sm leading-relaxed text-[#526061]">
              {c.privacy.card1Body}
            </p>
          </Card>
          <Card padding="md">
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-[#E8F3F4] text-sm font-bold text-[#1B6970]">
              2
            </span>
            <h3 className="mt-3 text-base font-semibold text-[#1E2A2B]">
              {c.privacy.card2Title}
            </h3>
            <p className="mt-1.5 text-sm leading-relaxed text-[#526061]">
              {c.privacy.card2Body}
            </p>
          </Card>
          <Card padding="md">
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-[#E8F3F4] text-sm font-bold text-[#1B6970]">
              3
            </span>
            <h3 className="mt-3 text-base font-semibold text-[#1E2A2B]">
              {c.privacy.card3Title}
            </h3>
            <p className="mt-1.5 text-sm leading-relaxed text-[#526061]">
              {c.privacy.card3Body}
            </p>
          </Card>
        </div>
      </section>

      <section id="privacy" className="mt-8 scroll-mt-20 text-center">
        <p className="text-xs leading-relaxed text-[#526061]">{c.privacy.footerText}</p>
      </section>
    </div>
  );
}
