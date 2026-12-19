import { useState } from 'react';
import {
  ArrowDownLeft,
  ArrowUpRight,
  CheckCircle2,
  ClipboardPaste,
  Loader2,
  Lock,
  Sparkles,
  X,
} from 'lucide-react';
import { formatCompactDate, formatINR } from '@shared/format';
import type { Language } from '@shared/types';
import { SYNC_HUB_COPY } from '@src/data/translations';
import type { RawExtractedTransaction } from '@src/types/statement';
import { SAMPLE_SMS_ALERTS, parseSmsAlertsText } from '@src/utils/smsParser';

export interface SmsPastePanelProps {
  language: Language;
  onMergeTransactions: (transactions: RawExtractedTransaction[]) => void;
  onClose?: () => void;
}

export function SmsPastePanel({
  language,
  onMergeTransactions,
  onClose,
}: SmsPastePanelProps) {
  const c = SYNC_HUB_COPY[language].sms;
  const [rawText, setRawText] = useState('');
  const [isParsing, setIsParsing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [preview, setPreview] = useState<{
    transactions: RawExtractedTransaction[];
    parsedCount: number;
    skippedCount: number;
  } | null>(null);

  async function handleParse() {
    setError(null);
    const trimmed = rawText.trim();
    if (!trimmed) {
      setError(c.emptyInput);
      return;
    }

    setIsParsing(true);
    try {
      const response = await fetch('api/sync/sms-parse', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: trimmed }),
      });

      const data = (await response.json().catch(() => null)) as {
        transactions?: RawExtractedTransaction[];
        parsedCount?: number;
        skippedCount?: number;
      } | null;

      if (response.ok && Array.isArray(data?.transactions)) {
        const result = {
          transactions: data.transactions,
          parsedCount: data.parsedCount ?? data.transactions.length,
          skippedCount: data.skippedCount ?? 0,
        };
        setPreview(result);
        if (result.parsedCount === 0) setError(c.noMatches);
        return;
      }
    } catch {
      // Fall back to identical deterministic client-side parser when offline
    } finally {
      setIsParsing(false);
    }

    const local = parseSmsAlertsText(trimmed);
    setPreview(local);
    if (local.parsedCount === 0) {
      setError(c.noMatches);
    }
  }

  function handleConfirmMerge() {
    if (!preview || preview.transactions.length === 0) return;
    onMergeTransactions(preview.transactions);
    setRawText('');
    setPreview(null);
    setError(null);
    onClose?.();
  }

  return (
    <div className="space-y-4">
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#E8F3F4] text-[#1B6970]">
            <ClipboardPaste className="h-5 w-5" aria-hidden="true" />
          </div>
          <div>
            <h2 className="text-base font-bold text-[#1E2A2B] sm:text-lg">{c.title}</h2>
            <p className="mt-0.5 text-xs leading-relaxed text-[#526061] sm:text-sm">
              {c.subtitle}
            </p>
          </div>
        </div>
        {onClose ? (
          <button
            type="button"
            onClick={onClose}
            aria-label={c.close}
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-[#DCE7E7] bg-white text-[#526061] transition-colors hover:bg-[#EEF6F6] hover:text-[#1E2A2B]"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        ) : null}
      </div>

      <div>
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <label htmlFor="sms-paste-input" className="text-xs font-semibold text-[#1E2A2B]">
            {c.inputLabel}
          </label>
          <button
            type="button"
            onClick={() => {
              setRawText(SAMPLE_SMS_ALERTS);
              setError(null);
              setPreview(null);
            }}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full bg-[#E8F3F4] px-3.5 text-xs font-semibold text-[#1B6970] transition-colors hover:bg-[#1B6970] hover:text-white"
          >
            <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{c.loadSample}</span>
          </button>
        </div>

        <textarea
          id="sms-paste-input"
          rows={5}
          value={rawText}
          onChange={(e) => {
            setRawText(e.target.value);
            if (error) setError(null);
          }}
          placeholder={c.placeholder}
          className="w-full rounded-2xl border border-[#DCE7E7] bg-[#F6FAFA] p-3.5 text-base leading-relaxed text-[#1E2A2B] placeholder:text-[#526061]/65 focus:border-[#1B6970] focus:bg-[#FFFFFF] focus:outline-none sm:text-sm"
        />
      </div>

      {error ? (
        <p
          role="alert"
          className="rounded-xl border border-[#F2C7B3] bg-[#FFEDE5] px-3.5 py-2.5 text-xs font-medium text-[#9B4500]"
        >
          {error}
        </p>
      ) : null}

      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={() => void handleParse()}
          disabled={isParsing}
          className="inline-flex min-h-[46px] items-center justify-center gap-2 rounded-full bg-[#1B6970] px-5 text-sm font-semibold text-white transition-colors hover:bg-[#15555B] disabled:opacity-50"
        >
          {isParsing ? (
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
          ) : (
            <ClipboardPaste className="h-4 w-4" aria-hidden="true" />
          )}
          <span>{isParsing ? c.parsing : c.parsePreview}</span>
        </button>

        {preview && preview.transactions.length > 0 ? (
          <button
            type="button"
            onClick={handleConfirmMerge}
            className="inline-flex min-h-[46px] items-center justify-center gap-2 rounded-full bg-[#176B45] px-5 text-sm font-semibold text-white transition-colors hover:bg-[#135637]"
          >
            <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
            <span>{c.mergeCta(preview.transactions.length)}</span>
          </button>
        ) : null}
      </div>

      {preview && preview.transactions.length > 0 ? (
        <div className="rounded-2xl border border-[#DCE7E7] bg-[#F6FAFA] p-4">
          <p className="mb-3 text-xs font-semibold text-[#176B45]">
            {c.previewSummary(preview.parsedCount, preview.skippedCount)}
          </p>
          <ul className="max-h-[240px] divide-y divide-[#DCE7E7] overflow-y-auto rounded-xl border border-[#DCE7E7] bg-white px-3">
            {preview.transactions.map((tx) => (
              <li key={tx.id} className="flex items-center justify-between gap-3 py-2.5 text-xs">
                <div className="flex min-w-0 items-center gap-2.5">
                  <div
                    className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg ${
                      tx.direction === 'credit'
                        ? 'bg-[#E7F6EE] text-[#176B45]'
                        : 'bg-[#E8F3F4] text-[#1B6970]'
                    }`}
                  >
                    {tx.direction === 'credit' ? (
                      <ArrowDownLeft className="h-3.5 w-3.5" aria-hidden="true" />
                    ) : (
                      <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                    )}
                  </div>
                  <div className="min-w-0">
                    <p className="truncate font-semibold text-[#1E2A2B]">{tx.payeeName}</p>
                    <p className="truncate text-[11px] text-[#526061]">
                      {formatCompactDate(tx.date)}
                      {tx.time ? ` · ${tx.time}` : ''}
                      {tx.upiId ? ` · ${tx.upiId}` : ''}
                      {tx.upiRrn ? ` · RRN ···${tx.upiRrn.slice(-4)}` : ''}
                    </p>
                  </div>
                </div>
                <span
                  className={`shrink-0 font-bold tabular-nums ${
                    tx.direction === 'credit' ? 'text-[#176B45]' : 'text-[#1E2A2B]'
                  }`}
                >
                  {tx.direction === 'credit' ? '+' : '-'}
                  {formatINR(tx.amount, 'exact')}
                </span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      <p className="flex items-center gap-2 text-xs text-[#526061]">
        <Lock className="h-3.5 w-3.5 shrink-0 text-[#176B45]" aria-hidden="true" />
        <span>{c.privacyNote}</span>
      </p>
    </div>
  );
}

export interface QuickSmsDrawerProps {
  isOpen: boolean;
  language: Language;
  onClose: () => void;
  onMergeTransactions: (transactions: RawExtractedTransaction[]) => void;
}

export function QuickSmsDrawer({
  isOpen,
  language,
  onClose,
  onMergeTransactions,
}: QuickSmsDrawerProps) {
  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-[#002022]/40 backdrop-blur-[2px] sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={SYNC_HUB_COPY[language].sms.title}
    >
      <div className="max-h-[92dvh] w-full max-w-xl overflow-y-auto rounded-t-[24px] border border-[#DCE7E7] bg-[#FFFFFF] p-5 shadow-2xl sm:rounded-[24px] sm:p-6">
        <SmsPastePanel
          language={language}
          onMergeTransactions={onMergeTransactions}
          onClose={onClose}
        />
      </div>
    </div>
  );
}
