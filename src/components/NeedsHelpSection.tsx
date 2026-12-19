import { useRef, useState, type ChangeEvent } from 'react';
import {
  Bookmark,
  ChevronDown,
  ChevronUp,
  Download,
  HelpCircle,
  Upload,
} from 'lucide-react';
import { formatCompactDate, formatINR } from '@shared/format';
import {
  REVIEW_CHIPS,
  type EnhancedSummary,
  type PayeeRuleMap,
  type ReviewCategoryKey,
  type ReviewChipKey,
} from '@shared/smart-categories';
import { getDisplayCategoryLabel } from '@src/lib/category-labels';
import type { CopyDictionary } from '@src/lib/i18n';

interface NeedsHelpSectionProps {
  enhanced: EnhancedSummary;
  rules: PayeeRuleMap;
  copy: CopyDictionary;
  onAssignPayee: (payeeKey: string, category: ReviewCategoryKey, remember: boolean) => void;
  onSkipPayee: (payeeKey: string) => void;
  onToggleRemember: (payeeKey: string, suggestedCategory: ReviewCategoryKey) => void;
  onExportRules: () => void;
  onImportRules: (rawJson: string) => { ok: boolean; count?: number };
}

export function NeedsHelpSection({
  enhanced,
  rules,
  copy,
  onAssignPayee,
  onSkipPayee,
  onToggleRemember,
  onExportRules,
  onImportRules,
}: NeedsHelpSectionProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [showAll, setShowAll] = useState(false);
  const [rememberFlags, setRememberFlags] = useState<Record<string, boolean>>({});
  const [rulesFeedback, setRulesFeedback] = useState<{ kind: 'ok' | 'error'; text: string } | null>(
    null
  );
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const items = enhanced.pendingReviewItems;
  const visibleItems = showAll ? items : items.slice(0, 5);
  const remainingCount = Math.max(0, items.length - 5);
  const ruleCount = Object.keys(rules).length;

  const hasNetZero = enhanced.netZeroPairs.length > 0;
  const netZeroTotal = enhanced.netZeroPairs.reduce((sum, p) => sum + p.amount, 0);

  if (items.length === 0 && ruleCount === 0 && !hasNetZero) {
    return null;
  }

  function handleImportFile(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const result = onImportRules(String(reader.result ?? ''));
      if (result.ok) {
        setRulesFeedback({
          kind: 'ok',
          text: copy.needsHelp.rulesLoaded(result.count ?? 0),
        });
      } else {
        setRulesFeedback({ kind: 'error', text: copy.needsHelp.rulesError });
      }
    };
    reader.onerror = () => {
      setRulesFeedback({ kind: 'error', text: copy.needsHelp.rulesError });
    };
    reader.readAsText(file);
    e.target.value = '';
  }

  function handleChipClick(payeeKey: string, chip: ReviewChipKey) {
    if (chip === 'skip') {
      onSkipPayee(payeeKey);
      return;
    }
    const remember = rememberFlags[payeeKey] ?? Boolean(rules[payeeKey]);
    onAssignPayee(payeeKey, chip, remember);
  }

  return (
    <section
      aria-labelledby="needs-help-heading"
      className="rounded-[20px] border border-[#DCE7E7] bg-white p-5 shadow-[var(--shadow-card)] sm:p-6"
    >
      <input
        ref={fileInputRef}
        type="file"
        accept="application/json,.json"
        onChange={handleImportFile}
        className="sr-only"
        aria-label={copy.needsHelp.loadRules}
      />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 items-start gap-2.5">
          <HelpCircle
            className="mt-0.5 h-5 w-5 shrink-0 text-[#1B6970]"
            aria-hidden="true"
          />
          <div className="min-w-0">
            <h2
              id="needs-help-heading"
              className="text-[16px] font-semibold leading-relaxed text-[#2A3435]"
            >
              {items.length > 0
                ? copy.needsHelp.cardTitle(
                    items.length,
                    formatINR(enhanced.pendingReviewTotal, 'whole')
                  )
                : copy.needsHelp.downloadRules}
            </h2>
            <p className="mt-0.5 text-[13px] leading-relaxed text-[#566162]">
              <span className="font-medium text-[#2A3435]">{copy.needsHelp.whyAsking}</span>{' '}
              {copy.needsHelp.whyAskingBody}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {items.length > 0 ? (
            <button
              type="button"
              onClick={() => setIsOpen((v) => !v)}
              aria-expanded={isOpen}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg bg-[#1B6970] px-4 py-1.5 text-[14px] font-semibold leading-relaxed text-[#E9FDFF] whitespace-nowrap transition-colors hover:bg-[#155359]"
            >
              <span>{isOpen ? copy.needsHelp.hideButton : copy.needsHelp.reviewButton}</span>
              {isOpen ? (
                <ChevronUp className="h-4 w-4" aria-hidden="true" />
              ) : (
                <ChevronDown className="h-4 w-4" aria-hidden="true" />
              )}
            </button>
          ) : null}
        </div>
      </div>

      {hasNetZero ? (
        <p className="mt-2.5 rounded-[10px] bg-[#EEF5F5] px-3 py-2 text-[13px] leading-relaxed text-[#566162] tabular-nums">
          {copy.needsHelp.netZeroExcluded(
            enhanced.netZeroPairs.length,
            formatINR(netZeroTotal, 'whole')
          )}
        </p>
      ) : null}

      {isOpen && items.length > 0 ? (
        <div className="mt-4 space-y-3 border-t border-[#E1EAEB] pt-4">
          {visibleItems.map((item) => {
            const isRemembered = rememberFlags[item.payeeKey] ?? item.isRemembered;
            const dateLabel = item.dates
              .slice(0, 3)
              .map((d) => formatCompactDate(d))
              .join(', ');

            return (
              <article
                key={item.payeeKey}
                className="rounded-[12px] border border-[#E1EAEB] bg-[#F8FBFB] p-3.5 sm:p-4"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-[15px] font-semibold leading-relaxed text-[#2A3435]">
                        {item.payeeName}
                      </h3>
                      <span className="inline-flex items-center gap-1 rounded-full bg-[#A8EEF6]/65 px-2.5 py-0.5 text-[12px] font-semibold leading-relaxed text-[#005B62]">
                        <span>{getDisplayCategoryLabel(item.suggestedCategory, copy)}</span>
                        <span className="font-normal">· {copy.needsHelp.likelyBadge}</span>
                      </span>
                    </div>
                    <p className="mt-0.5 text-[13px] leading-relaxed text-[#566162] tabular-nums">
                      {copy.needsHelp.paymentsCount(item.count)}
                      {dateLabel ? ` · ${dateLabel}` : ''}
                      {' · '}
                      {copy.needsHelp.reasons[item.suggestionReason]}
                    </p>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <span className="text-[16px] font-bold text-[#2A3435] tabular-nums">
                      {formatINR(item.total, 'whole')}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        const next = !isRemembered;
                        setRememberFlags((prev) => ({ ...prev, [item.payeeKey]: next }));
                        onToggleRemember(item.payeeKey, item.suggestedCategory);
                      }}
                      aria-pressed={isRemembered}
                      className={`inline-flex min-h-[44px] items-center gap-1 rounded-lg border px-2.5 py-1 text-[12px] font-medium leading-relaxed whitespace-nowrap transition-colors md:min-h-[32px] ${
                        isRemembered
                          ? 'border-[#1B6970] bg-[#1B6970] text-white'
                          : 'border-[#A9B4B5] bg-white text-[#566162] hover:border-[#1B6970] hover:text-[#1B6970]'
                      }`}
                    >
                      <Bookmark className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>
                        {isRemembered ? copy.needsHelp.remembered : copy.needsHelp.remember}
                      </span>
                    </button>
                  </div>
                </div>

                <div className="mt-3 flex flex-wrap gap-1.5">
                  {REVIEW_CHIPS.map((chip) => {
                    const isSuggested = chip === item.suggestedCategory;
                    const label =
                      chip === 'skip'
                        ? copy.needsHelp.skip
                        : getDisplayCategoryLabel(chip, copy);
                    return (
                      <button
                        key={chip}
                        type="button"
                        onClick={() => handleChipClick(item.payeeKey, chip)}
                        className={`min-h-[44px] rounded-lg border px-3 py-1.5 text-left text-[13px] font-medium leading-relaxed transition-colors md:min-h-[34px] md:py-1 ${
                          isSuggested
                            ? 'border-[#1B6970] bg-[#EEF5F5] text-[#005B62] hover:bg-[#1B6970] hover:text-white'
                            : chip === 'skip'
                              ? 'border-transparent bg-slate-100 text-[#566162] hover:bg-slate-200'
                              : 'border-[#CBD5D6] bg-white text-[#2A3435] hover:border-[#1B6970] hover:bg-[#EEF5F5]'
                        }`}
                      >
                        {label}
                      </button>
                    );
                  })}
                </div>
              </article>
            );
          })}

          {remainingCount > 0 ? (
            <button
              type="button"
              onClick={() => setShowAll((v) => !v)}
              className="min-h-[44px] text-[14px] font-medium leading-relaxed text-[#1B6970] hover:underline md:min-h-[36px]"
            >
              {showAll ? copy.needsHelp.showLess : copy.needsHelp.showMore(remainingCount)}
            </button>
          ) : null}
        </div>
      ) : null}

      <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-[#E1EAEB] pt-3">
        <button
          type="button"
          onClick={onExportRules}
          className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border border-[#A9B4B5] bg-white px-3 py-1 text-[13px] font-medium leading-relaxed text-[#2A3435] whitespace-nowrap transition-colors hover:bg-[#EEF5F5] md:min-h-[34px]"
        >
          <Download className="h-3.5 w-3.5" aria-hidden="true" />
          <span>{copy.needsHelp.downloadRules}</span>
        </button>
        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border border-[#A9B4B5] bg-white px-3 py-1 text-[13px] font-medium leading-relaxed text-[#2A3435] whitespace-nowrap transition-colors hover:bg-[#EEF5F5] md:min-h-[34px]"
        >
          <Upload className="h-3.5 w-3.5" aria-hidden="true" />
          <span>{copy.needsHelp.loadRules}</span>
        </button>
        {rulesFeedback ? (
          <span
            className={`text-[13px] leading-relaxed ${
              rulesFeedback.kind === 'error' ? 'text-red-700' : 'text-[#1B6970]'
            }`}
          >
            {rulesFeedback.text}
          </span>
        ) : null}
      </div>
    </section>
  );
}
