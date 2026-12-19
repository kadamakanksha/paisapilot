import { useEffect, useRef, useState, type FormEvent } from 'react';
import { AlertCircle, Loader2, Lock, RotateCw, Send } from 'lucide-react';
import type { UserMode } from '@shared/coachModes';
import { formatINR } from '@shared/format';
import type { ChatMessage, CoachSummaryContext, Language } from '@shared/types';
import type { CopyDictionary } from '@src/lib/i18n';
import { LanguageSwitcher } from './LanguageSwitcher';
import { UserModeSelector } from './UserModeSelector';

interface CoachViewProps {
  language: Language;
  onLanguageChange: (lang: Language) => void;
  userMode: UserMode;
  onUserModeChange: (mode: UserMode) => void;
  copy: CopyDictionary;
  summary: CoachSummaryContext;
  messages: ChatMessage[];
  isSending: boolean;
  isCooldown?: boolean;
  error: string | null;
  onSendMessage: (text: string) => void;
  onRetryLast?: () => void;
  onCancelPending?: () => void;
  onClearChat: () => void;
}

/**
 * Safe React renderer for simple markdown (paragraphs, "- " bullets, **bold**).
 * Never uses dangerouslySetInnerHTML.
 */
function renderInlineBold(text: string) {
  const parts = text.split(/(\*\*[^*]+\*\*)/g);
  return parts.map((part, idx) => {
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return (
        <strong key={idx} className="font-semibold text-slate-900">
          {part.slice(2, -2)}
        </strong>
      );
    }
    return <span key={idx}>{part}</span>;
  });
}

function FormattedReply({ text }: { text: string }) {
  const lines = text.split(/\r?\n/);
  const blocks: Array<{ type: 'list'; items: string[] } | { type: 'para'; text: string }> = [];
  let currentList: string[] = [];

  for (const raw of lines) {
    const line = raw.trim();
    if (!line) {
      if (currentList.length > 0) {
        blocks.push({ type: 'list', items: currentList });
        currentList = [];
      }
      continue;
    }
    const bullet = line.match(/^[-*•]\s+(.*)$/);
    if (bullet && bullet[1]) {
      currentList.push(bullet[1]);
    } else {
      if (currentList.length > 0) {
        blocks.push({ type: 'list', items: currentList });
        currentList = [];
      }
      blocks.push({ type: 'para', text: line });
    }
  }
  if (currentList.length > 0) {
    blocks.push({ type: 'list', items: currentList });
  }

  return (
    <div className="space-y-2.5 text-sm leading-relaxed text-slate-800">
      {blocks.map((block, idx) =>
        block.type === 'list' ? (
          <ul key={idx} className="list-disc space-y-1.5 pl-5">
            {block.items.map((item, i) => (
              <li key={i}>{renderInlineBold(item)}</li>
            ))}
          </ul>
        ) : (
          <p key={idx}>{renderInlineBold(block.text)}</p>
        )
      )}
    </div>
  );
}

export function CoachView({
  language,
  onLanguageChange,
  userMode,
  onUserModeChange,
  copy,
  summary,
  messages,
  isSending,
  isCooldown = false,
  error,
  onSendMessage,
  onRetryLast,
  onCancelPending,
  onClearChat,
}: CoachViewProps) {
  const [draft, setDraft] = useState('');
  const bottomRef = useRef<HTMLDivElement | null>(null);
  const actionsDisabled = isSending || isCooldown;

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }, [messages.length, isSending]);

  useEffect(() => {
    return () => {
      onCancelPending?.();
    };
  }, [onCancelPending]);

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    const trimmed = draft.trim();
    if (!trimmed || actionsDisabled) return;
    setDraft('');
    onSendMessage(trimmed);
  }

  const reconciliationLabel =
    summary.reconciliation.status === 'matched'
      ? copy.workspace.balanceMatched
      : summary.reconciliation.status === 'mismatch'
        ? copy.workspace.balanceMismatch(
            formatINR(Math.abs(summary.reconciliation.difference ?? 0), 'exact')
          )
        : copy.workspace.balanceUnavailable;

  return (
    <div className="grid items-start gap-8 lg:grid-cols-12">
      {/* Main chat panel */}
      <section className="flex min-h-[540px] flex-col overflow-hidden rounded-xl border border-slate-200 bg-white lg:col-span-8">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-4 sm:px-6">
          <div>
            <h1 className="text-lg font-semibold text-slate-900">{copy.coach.title}</h1>
            <p className="text-xs text-slate-500">{copy.coach.disclaimer}</p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <LanguageSwitcher language={language} onChange={onLanguageChange} />
            {messages.length > 0 ? (
              <button
                type="button"
                onClick={onClearChat}
                className="min-h-[36px] text-xs font-medium text-slate-500 whitespace-nowrap hover:text-slate-900"
              >
                {copy.coach.clearChat}
              </button>
            ) : null}
          </div>
        </div>

        <div className="border-b border-slate-200 bg-slate-50/50 px-5 py-3 sm:px-6">
          <UserModeSelector
            label={copy.coach.userModeLabel}
            value={userMode}
            labels={copy.coach.userModes}
            onChange={onUserModeChange}
          />
        </div>

        <div className="flex-1 space-y-5 overflow-y-auto px-5 py-6 sm:px-6">
          {messages.length === 0 ? (
            <div className="space-y-4">
              <p className="text-sm leading-relaxed text-slate-600">{copy.coach.subtitle}</p>
              <div>
                <p className="text-xs font-medium leading-relaxed text-slate-500">
                  {copy.coach.starterLabel}
                </p>
                <div className="mt-2.5 flex flex-wrap gap-2">
                  {copy.coach.starters.map((prompt) => (
                    <button
                      key={prompt}
                      type="button"
                      disabled={actionsDisabled}
                      onClick={() => onSendMessage(prompt)}
                      className="min-h-[40px] rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2 text-left text-sm leading-relaxed text-slate-800 transition-colors hover:border-teal-700 hover:bg-teal-50/40 hover:text-teal-900 disabled:opacity-50"
                    >
                      {prompt}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          ) : (
            messages.map((msg, idx) =>
              msg.role === 'user' ? (
                <div key={idx} className="flex justify-end">
                  <div className="max-w-[85%] rounded-2xl rounded-br-sm bg-teal-700 px-4 py-3 text-sm leading-relaxed text-white sm:max-w-[75%]">
                    {msg.text}
                  </div>
                </div>
              ) : (
                <div key={idx} className="flex justify-start">
                  <div className="max-w-[92%] rounded-2xl rounded-bl-sm bg-slate-100/90 px-4 py-3 sm:max-w-[85%]">
                    <FormattedReply text={msg.text} />
                  </div>
                </div>
              )
            )
          )}

          {isSending ? (
            <div className="flex items-center gap-2 text-sm text-slate-500">
              <Loader2 className="h-4 w-4 animate-spin text-teal-700" aria-hidden="true" />
              <span>{copy.coach.thinking}</span>
            </div>
          ) : null}

          {error ? (
            <div
              role="alert"
              className="flex flex-wrap items-center justify-between gap-3 rounded-lg bg-red-50 px-4 py-3 text-sm leading-relaxed text-red-800"
            >
              <div className="flex items-start gap-2">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-700" aria-hidden="true" />
                <span>{error}</span>
              </div>
              {onRetryLast ? (
                <button
                  type="button"
                  disabled={actionsDisabled}
                  onClick={onRetryLast}
                  className="inline-flex min-h-[34px] items-center gap-1.5 rounded-md border border-red-200 bg-white px-3 py-1 text-xs font-semibold leading-relaxed text-red-800 whitespace-nowrap transition-colors hover:bg-red-100 disabled:opacity-50"
                >
                  <RotateCw className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{copy.coach.retry}</span>
                </button>
              ) : null}
            </div>
          ) : null}

          <div ref={bottomRef} />
        </div>

        <form
          onSubmit={handleSubmit}
          className="flex items-center gap-2 border-t border-slate-200 bg-slate-50/70 p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:px-5 sm:py-4"
        >
          <input
            type="text"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder={copy.coach.inputPlaceholder}
            aria-label={copy.coach.inputPlaceholder}
            disabled={isSending}
            maxLength={1200}
            className="min-h-[44px] flex-1 rounded-lg border border-slate-300 bg-white px-3.5 text-sm leading-relaxed text-slate-900 placeholder:text-slate-400 focus:border-teal-700 focus:outline-none disabled:bg-slate-100"
          />
          <button
            type="submit"
            disabled={actionsDisabled || !draft.trim()}
            className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center gap-2 rounded-lg bg-teal-700 px-4 text-sm font-medium leading-relaxed text-white whitespace-nowrap shrink-0 transition-colors hover:bg-teal-800 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Send className="h-4 w-4" aria-hidden="true" />
            <span className="hidden sm:inline">{copy.coach.send}</span>
          </button>
        </form>
      </section>

      {/* Transparency sidebar: exact aggregate numbers shared */}
      <aside className="rounded-xl border border-slate-200 bg-white p-6 lg:col-span-4">
        <div className="flex items-center gap-2">
          <Lock className="h-4 w-4 text-slate-500" aria-hidden="true" />
          <h2 className="text-base font-semibold text-slate-900">{copy.coach.sharedTitle}</h2>
        </div>
        <p className="mt-1.5 text-xs leading-relaxed text-slate-500">{copy.coach.sharedNote}</p>

        <dl className="mt-4 divide-y divide-slate-100 text-sm">
          <div className="flex justify-between gap-3 py-2.5">
            <dt className="text-slate-600">{copy.coach.sharedItems.userMode}</dt>
            <dd className="text-right font-medium text-slate-900">
              {copy.coach.userModes[userMode]}
            </dd>
          </div>
          <div className="flex justify-between gap-3 py-2.5">
            <dt className="text-slate-600">{copy.coach.sharedItems.income}</dt>
            <dd className="font-mono text-slate-900 tabular-nums">
              {formatINR(summary.totals.totalCredits)}
            </dd>
          </div>
          <div className="flex justify-between gap-3 py-2.5">
            <dt className="text-slate-600">{copy.coach.sharedItems.spending}</dt>
            <dd className="font-mono text-slate-900 tabular-nums">
              {formatINR(summary.totals.totalSpending)}
            </dd>
          </div>
          <div className="flex justify-between gap-3 py-2.5">
            <dt className="text-slate-600">{copy.coach.sharedItems.sips}</dt>
            <dd className="font-mono text-teal-800 tabular-nums">
              {formatINR(summary.sipSummary.total)}
            </dd>
          </div>
          <div className="flex justify-between gap-3 py-2.5">
            <dt className="text-slate-600">{copy.coach.sharedItems.foodDelivery}</dt>
            <dd className="font-mono text-slate-900 tabular-nums">
              {formatINR(summary.foodDelivery.total)}
            </dd>
          </div>
          <div className="flex justify-between gap-3 py-2.5">
            <dt className="text-slate-600">{copy.coach.sharedItems.subscriptions}</dt>
            <dd className="text-right font-mono text-slate-900 tabular-nums">
              <span>
                {formatINR(summary.subscriptions.monthlyAvg, 'whole')}
                {copy.workspace.perMonth}
              </span>
              {summary.monthsCovered > 1 ? (
                <span className="block font-sans text-xs text-slate-500">
                  {copy.leaks.periodTotal(
                    formatINR(summary.subscriptions.total),
                    summary.monthsCovered,
                    summary.subscriptions.count
                  )}
                </span>
              ) : null}
            </dd>
          </div>
          <div className="flex justify-between gap-3 py-2.5">
            <dt className="text-slate-600">{copy.coach.sharedItems.balanceCheck}</dt>
            <dd className="text-right text-xs font-medium text-slate-800">{reconciliationLabel}</dd>
          </div>
          {summary.activeGoal ? (
            <div className="flex justify-between gap-3 py-2.5">
              <dt className="text-slate-600">{copy.coach.sharedItems.activeGoal}</dt>
              <dd className="text-right font-mono text-xs text-slate-900 tabular-nums">
                {formatINR(summary.activeGoal.goalAmount, 'whole')} · {summary.activeGoal.months}m
              </dd>
            </div>
          ) : null}
        </dl>
      </aside>
    </div>
  );
}
