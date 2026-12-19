import { useEffect, useRef, useState, type FormEvent } from 'react';
import {
  Briefcase,
  Check,
  Lock,
  Send,
  ShieldCheck,
  Sparkles,
  Target,
} from 'lucide-react';
import type { UserMode } from '@shared/coachModes';
import { formatINR } from '@shared/format';
import type {
  ChatMessage,
  CoachPersonaMode,
  CoachSummaryContext,
  Language,
  SurplusSnapshot,
} from '@shared/types';
import type { CopyDictionary } from '@src/lib/i18n';
import { UserModeSelector } from './UserModeSelector';
import { Card, ChatBubble, ErrorBanner, TypingDots } from './ui';

interface CoachViewProps {
  language: Language;
  onLanguageChange: (lang: Language) => void;
  userMode: UserMode;
  onUserModeChange: (mode: UserMode) => void;
  coachPersona?: CoachPersonaMode;
  onCoachPersonaChange?: (mode: CoachPersonaMode) => void;
  surplus?: SurplusSnapshot;
  onOpenCAModal?: () => void;
  onApplySurplusToGoal?: (monthlyAmount: number) => void;
  copy: CopyDictionary;
  summary: CoachSummaryContext;
  messages: ChatMessage[];
  isSending: boolean;
  isCooldown?: boolean;
  error: string | null;
  onSendMessage: (text: string) => void;
  onRetryLast?: () => void;
  onTryDemo?: () => void;
  onCancelPending?: () => void;
  onClearChat: () => void;
}

/**
 * Safe React renderer for simple markdown (headings, paragraphs, "- " / "1. " lists, **bold**).
 * Never uses dangerouslySetInnerHTML.
 */
function renderInlineBold(text: string) {
  const parts = text.split(/(\*\*[^*]+\*\*)/g);
  return parts.map((part, idx) => {
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return (
        <strong key={idx} className="font-semibold text-[#1E2A2B]">
          {part.slice(2, -2)}
        </strong>
      );
    }
    return <span key={idx}>{part}</span>;
  });
}

function FormattedReply({ text, isCA = false }: { text: string; isCA?: boolean }) {
  const lines = text.split(/\r?\n/);
  const blocks: Array<
    | { type: 'list'; items: string[] }
    | { type: 'heading'; text: string }
    | { type: 'para'; text: string }
  > = [];
  let currentList: string[] = [];

  const flushList = () => {
    if (currentList.length > 0) {
      blocks.push({ type: 'list', items: currentList });
      currentList = [];
    }
  };

  for (const raw of lines) {
    const line = raw.trim();
    if (!line) {
      flushList();
      continue;
    }
    const heading = line.match(/^#{1,4}\s+(.*)$/);
    if (heading && heading[1]) {
      flushList();
      blocks.push({ type: 'heading', text: heading[1].replace(/\*\*/g, '') });
      continue;
    }
    const bullet = line.match(/^[-*•]\s+(.*)$/);
    const numbered = line.match(/^\d+[.)]\s+(.*)$/);
    if (bullet && bullet[1]) {
      currentList.push(bullet[1]);
    } else if (numbered && numbered[1]) {
      currentList.push(numbered[1]);
    } else {
      flushList();
      blocks.push({ type: 'para', text: line });
    }
  }
  flushList();

  return (
    <div className="space-y-2.5 text-sm leading-relaxed text-[#1E2A2B]">
      {blocks.map((block, idx) => {
        if (block.type === 'heading') {
          return (
            <h3
              key={idx}
              className={`pt-1 text-[13px] font-bold tracking-tight ${
                isCA ? 'text-[#176B45]' : 'text-[#1B6970]'
              }`}
            >
              {block.text}
            </h3>
          );
        }
        if (block.type === 'list') {
          return (
            <ul key={idx} className="list-disc space-y-1.5 pl-5">
              {block.items.map((item, i) => (
                <li key={i}>{renderInlineBold(item)}</li>
              ))}
            </ul>
          );
        }
        return <p key={idx}>{renderInlineBold(block.text)}</p>;
      })}
    </div>
  );
}

export function CoachView({
  userMode,
  onUserModeChange,
  coachPersona = 'coach',
  onCoachPersonaChange,
  surplus,
  onOpenCAModal,
  onApplySurplusToGoal,
  copy,
  summary,
  messages,
  isSending,
  isCooldown = false,
  error,
  onSendMessage,
  onRetryLast,
  onTryDemo,
  onCancelPending,
  onClearChat,
}: CoachViewProps) {
  const [draft, setDraft] = useState('');
  const [appliedMsgIdx, setAppliedMsgIdx] = useState<number | null>(null);
  const bottomRef = useRef<HTMLDivElement | null>(null);
  const actionsDisabled = isSending || isCooldown;

  const isCA = coachPersona === 'ca';
  const deployableSurplus = Math.max(
    0,
    surplus?.currentMonthSaved ?? Math.round(summary.totals.monthlyCashSurplus || 0)
  );
  const deployableText = formatINR(deployableSurplus, 'whole');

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

  const activeStarters = isCA
    ? [
        copy.virtualCA.prompts.allocate(deployableText),
        copy.virtualCA.prompts.audit,
        copy.virtualCA.prompts.tax,
        copy.virtualCA.prompts.compare,
      ]
    : copy.coach.starters;

  return (
    <div className="grid items-start gap-6 lg:grid-cols-12">
      {/* Main chat panel */}
      <Card
        padding="none"
        className="flex min-h-[560px] flex-col overflow-hidden lg:col-span-8"
      >
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#DCE7E7] px-5 py-4 sm:px-6">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-lg font-bold text-[#1E2A2B]">
                {isCA ? copy.virtualCA.badgeTitle : copy.coach.title}
              </h1>
              {isCA ? (
                <span className="inline-flex items-center gap-1 rounded-full bg-[#A8EEF6] px-2.5 py-0.5 text-[11px] font-semibold text-[#002022] tabular-nums whitespace-nowrap">
                  <Sparkles className="h-3 w-3 shrink-0" aria-hidden="true" />
                  <span>{copy.virtualCA.surplusPill(deployableText)}</span>
                </span>
              ) : null}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {onCoachPersonaChange ? (
              <div
                role="group"
                aria-label="Advisor mode"
                className="inline-flex rounded-full border border-[#DCE7E7] bg-[#EEF6F6] p-1"
              >
                <button
                  type="button"
                  onClick={() => onCoachPersonaChange('coach')}
                  aria-pressed={!isCA}
                  className={`min-h-[44px] rounded-full px-3.5 text-xs font-semibold whitespace-nowrap transition-colors md:min-h-[34px] ${
                    !isCA
                      ? 'bg-[#FFFFFF] text-[#1B6970] shadow-xs'
                      : 'text-[#526061] hover:text-[#1E2A2B]'
                  }`}
                >
                  {copy.virtualCA.modeCoach}
                </button>
                <button
                  type="button"
                  onClick={() => onCoachPersonaChange('ca')}
                  aria-pressed={isCA}
                  className={`inline-flex min-h-[44px] items-center gap-1 rounded-full px-3.5 text-xs font-semibold whitespace-nowrap transition-colors md:min-h-[34px] ${
                    isCA
                      ? 'bg-[#1B6970] text-white shadow-xs'
                      : 'text-[#526061] hover:text-[#1E2A2B]'
                  }`}
                >
                  <Briefcase className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>{copy.virtualCA.modeCA}</span>
                </button>
              </div>
            ) : null}
            {messages.length > 0 ? (
              <button
                type="button"
                onClick={onClearChat}
                className="min-h-[44px] px-2.5 text-xs font-semibold text-[#526061] whitespace-nowrap hover:text-[#1E2A2B] md:min-h-[36px]"
              >
                {copy.coach.clearChat}
              </button>
            ) : null}
          </div>
        </div>

        {/* Always-visible transparency strip */}
        <div className="flex items-start gap-2 border-b border-[#DCE7E7] bg-[#EEF6F6] px-5 py-2.5 text-xs leading-relaxed text-[#526061] sm:px-6">
          <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#1B6970]" aria-hidden="true" />
          <span>
            Your co-pilot explains your spending data in plain words and does not recommend specific
            investments.
          </span>
        </div>

        {/* Mode selector row */}
        <div className="flex flex-wrap items-end justify-between gap-3 border-b border-[#EEF6F6] bg-[#F6FAFA] px-5 py-3.5 sm:px-6">
          <UserModeSelector
            label={copy.coach.userModeLabel}
            value={userMode}
            labels={copy.coach.userModes}
            onChange={onUserModeChange}
          />
          {isCA && onOpenCAModal ? (
            <button
              type="button"
              onClick={onOpenCAModal}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full border border-[#1B6970] bg-[#FFFFFF] px-4 text-xs font-semibold text-[#1B6970] whitespace-nowrap transition-colors hover:bg-[#E8F3F4]"
            >
              <Briefcase className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>{copy.virtualCA.connectButton}</span>
            </button>
          ) : null}
        </div>

        {/* Messages area */}
        <div className="flex-1 space-y-5 overflow-y-auto px-5 py-6 sm:px-6">
          {messages.length === 0 ? (
            <div className="space-y-4">
              <p className="text-sm leading-relaxed text-[#526061]">
                {isCA ? copy.virtualCA.subtitle : copy.coach.subtitle}
              </p>
              <div>
                <p className="text-xs font-semibold tracking-wide text-[#526061]">
                  {copy.coach.starterLabel}
                </p>
                <div className="mt-2.5 flex flex-wrap gap-2">
                  {activeStarters.map((prompt) => (
                    <button
                      key={prompt}
                      type="button"
                      disabled={actionsDisabled}
                      onClick={() => onSendMessage(prompt)}
                      className={`min-h-[44px] rounded-full border px-4 py-2 text-left text-sm font-medium leading-snug transition-all duration-200 disabled:opacity-50 ${
                        isCA
                          ? 'border-[#BCE2CD] bg-[#E7F6EE]/70 text-[#176B45] hover:border-[#176B45] hover:bg-[#E7F6EE]'
                          : 'border-[#DCE7E7] bg-[#FFFFFF] text-[#1E2A2B] hover:border-[#1B6970] hover:bg-[#E8F3F4]'
                      }`}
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
                <ChatBubble key={idx} role="user">
                  {msg.text}
                </ChatBubble>
              ) : (
                <div key={idx} className="space-y-2">
                  <ChatBubble
                    role="assistant"
                    isVirtualCA={msg.persona === 'ca' || isCA}
                    badgeLabel={
                      msg.persona === 'ca' || isCA ? copy.virtualCA.modeCA : undefined
                    }
                  >
                    <FormattedReply text={msg.text} isCA={msg.persona === 'ca' || isCA} />
                  </ChatBubble>
                  {(msg.persona === 'ca' || isCA) &&
                  deployableSurplus > 0 &&
                  onApplySurplusToGoal ? (
                    <div className="pl-10">
                      <button
                        type="button"
                        onClick={() => {
                          onApplySurplusToGoal(deployableSurplus);
                          setAppliedMsgIdx(idx);
                        }}
                        className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full border border-[#1B6970] bg-[#FFFFFF] px-3.5 text-xs font-semibold text-[#1B6970] transition-colors hover:bg-[#E8F3F4]"
                      >
                        {appliedMsgIdx === idx ? (
                          <>
                            <Check className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>{copy.virtualCA.appliedToGoal}</span>
                          </>
                        ) : (
                          <>
                            <Target className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>{copy.virtualCA.applyToGoal(deployableText)}</span>
                          </>
                        )}
                      </button>
                    </div>
                  ) : null}
                </div>
              )
            )
          )}

          {isSending ? (
            <ChatBubble role="assistant" isVirtualCA={isCA}>
              <TypingDots label={copy.coach.thinking} />
            </ChatBubble>
          ) : null}

          {error ? (
            <ErrorBanner
              message={error}
              retryLabel={copy.coach.retry}
              onRetry={onRetryLast && !actionsDisabled ? onRetryLast : undefined}
              onTryDemo={onTryDemo}
            />
          ) : null}

          <div ref={bottomRef} />
        </div>

        <form
          onSubmit={handleSubmit}
          className="flex items-center gap-2.5 border-t border-[#DCE7E7] bg-[#F6FAFA] p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:px-5 sm:py-4"
        >
          <input
            type="text"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder={copy.coach.inputPlaceholder}
            aria-label={copy.coach.inputPlaceholder}
            disabled={isSending}
            maxLength={1200}
            className="min-h-[44px] flex-1 rounded-full border border-[#DCE7E7] bg-[#FFFFFF] px-4 text-base text-[#1E2A2B] placeholder:text-[#526061]/70 focus:border-[#1B6970] focus:outline-none disabled:bg-[#EEF6F6] sm:text-sm"
          />
          <button
            type="submit"
            aria-label={copy.coach.send}
            disabled={actionsDisabled || !draft.trim()}
            className="inline-flex h-[44px] w-[44px] shrink-0 items-center justify-center rounded-full bg-[#1B6970] text-white transition-colors hover:bg-[#15555B] disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Send className="h-4 w-4" aria-hidden="true" />
          </button>
        </form>

        {isCA ? (
          <div className="flex items-start gap-2 border-t border-[#DCE7E7] bg-[#EEF6F6] px-5 py-2.5 text-[11px] leading-relaxed text-[#526061]">
            <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#176B45]" aria-hidden="true" />
            <span>{copy.virtualCA.disclaimerFooter}</span>
          </div>
        ) : null}
      </Card>

      {/* Transparency sidebar: exact aggregate numbers shared */}
      <Card padding="lg" className="lg:col-span-4">
        <div className="flex items-center gap-2">
          <Lock className="h-4 w-4 text-[#1B6970]" aria-hidden="true" />
          <h2 className="text-base font-bold text-[#1E2A2B]">{copy.coach.sharedTitle}</h2>
        </div>
        <p className="mt-1.5 text-xs leading-relaxed text-[#526061]">{copy.coach.sharedNote}</p>

        <dl className="mt-4 divide-y divide-[#EEF6F6] text-sm">
          <div className="flex justify-between gap-3 py-2.5">
            <dt className="text-[#526061]">{copy.coach.sharedItems.userMode}</dt>
            <dd className="text-right font-semibold text-[#1E2A2B]">
              {copy.coach.userModes[userMode]}
            </dd>
          </div>
          {isCA ? (
            <div className="flex justify-between gap-3 py-2.5">
              <dt className="text-[#526061]">{copy.caModal.deployableSurplus}</dt>
              <dd className="font-bold text-[#176B45] tabular-nums">
                {deployableText}/mo
              </dd>
            </div>
          ) : null}
          <div className="flex justify-between gap-3 py-2.5">
            <dt className="text-[#526061]">{copy.coach.sharedItems.income}</dt>
            <dd className="font-semibold text-[#1E2A2B] tabular-nums">
              {formatINR(summary.totals.totalCredits)}
            </dd>
          </div>
          <div className="flex justify-between gap-3 py-2.5">
            <dt className="text-[#526061]">{copy.coach.sharedItems.spending}</dt>
            <dd className="font-semibold text-[#1E2A2B] tabular-nums">
              {formatINR(summary.totals.totalSpending)}
            </dd>
          </div>
          <div className="flex justify-between gap-3 py-2.5">
            <dt className="text-[#526061]">{copy.coach.sharedItems.sips}</dt>
            <dd className="font-semibold text-[#176B45] tabular-nums">
              {formatINR(summary.sipSummary.total)}
            </dd>
          </div>
          <div className="flex justify-between gap-3 py-2.5">
            <dt className="text-[#526061]">{copy.coach.sharedItems.foodDelivery}</dt>
            <dd className="font-semibold text-[#1E2A2B] tabular-nums">
              {formatINR(summary.foodDelivery.total)}
            </dd>
          </div>
          <div className="flex justify-between gap-3 py-2.5">
            <dt className="text-[#526061]">{copy.coach.sharedItems.subscriptions}</dt>
            <dd className="text-right font-semibold text-[#1E2A2B] tabular-nums">
              <span>
                {formatINR(summary.subscriptions.monthlyAvg, 'whole')}
                {copy.workspace.perMonth}
              </span>
              {summary.monthsCovered > 1 ? (
                <span className="block text-xs font-normal text-[#526061]">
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
            <dt className="text-[#526061]">{copy.coach.sharedItems.balanceCheck}</dt>
            <dd className="text-right text-xs font-semibold text-[#1E2A2B]">
              {reconciliationLabel}
            </dd>
          </div>
          {summary.activeGoal ? (
            <div className="flex justify-between gap-3 py-2.5">
              <dt className="text-[#526061]">{copy.coach.sharedItems.activeGoal}</dt>
              <dd className="text-right text-xs font-semibold text-[#1E2A2B] tabular-nums">
                {formatINR(summary.activeGoal.goalAmount, 'whole')} · {summary.activeGoal.months}m
              </dd>
            </div>
          ) : null}
        </dl>
      </Card>
    </div>
  );
}
