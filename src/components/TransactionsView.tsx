import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  RotateCcw,
  Search,
  Sparkles,
  X,
} from 'lucide-react';
import { formatCompactDate, formatINR } from '@shared/format';
import type { EnhancedSummary, ReviewCategoryKey } from '@shared/smart-categories';
import {
  ALL_CATEGORIES,
  type CategoryId,
  type CategoryOverrides,
  type Language,
  type StatementAnalysis,
} from '@shared/types';
import type { CopyDictionary } from '@src/lib/i18n';
import type { MicroSpendSummary, WalletCashSplit } from '@src/utils/microSpends';
import type { RawExtractedTransaction } from '@src/types/statement';
import { SmartClustersStrip } from './SmartClustersStrip';
import { Card, ChipGroup, EmptyState } from './ui';

type SortMode = 'date_desc' | 'date_asc' | 'amount_desc';

interface TransactionsViewProps {
  analysis: StatementAnalysis;
  copy: CopyDictionary;
  categoryFilter: CategoryId | 'all';
  onCategoryFilterChange: (cat: CategoryId | 'all') => void;
  overrides: CategoryOverrides;
  onChangeCategory: (txId: string, category: CategoryId) => void;
  onResetOverrides: () => void;
  enhanced?: EnhancedSummary;
  onOpenNeedsHelp?: () => void;
  language?: Language;
  microSpends?: MicroSpendSummary;
  onTagRecurringPayee?: (
    payeeKey: string,
    vpa: string | null,
    category: ReviewCategoryKey
  ) => void;
  onConfirmAutoCluster?: (txIds: string[]) => void;
  onApplyWalletSplit?: (txId: string, split: WalletCashSplit) => void;
  onClearWalletSplit?: (txId: string) => void;
  rawTransactions?: RawExtractedTransaction[];
  isMergedSources?: boolean;
}

export function TransactionsView({
  analysis,
  copy,
  categoryFilter,
  onCategoryFilterChange,
  overrides,
  onChangeCategory,
  onResetOverrides,
  enhanced,
  onOpenNeedsHelp,
  language = 'en',
  microSpends,
  onTagRecurringPayee,
  onConfirmAutoCluster,
  onApplyWalletSplit,
  onClearWalletSplit,
  rawTransactions,
  isMergedSources = false,
}: TransactionsViewProps) {
  const [search, setSearch] = useState('');
  const [sortMode, setSortMode] = useState<SortMode>('date_desc');

  const overrideCount = Object.keys(overrides).length;
  const pendingReviewCount = enhanced ? enhanced.pendingReviewCount : 0;

  const categoryCounts = useMemo(() => {
    const map = new Map<CategoryId, number>();
    for (const tx of analysis.transactions) {
      map.set(tx.category, (map.get(tx.category) ?? 0) + 1);
    }
    return map;
  }, [analysis.transactions]);

  const filterChips = useMemo(() => {
    const present = ALL_CATEGORIES.filter((cat) => (categoryCounts.get(cat) ?? 0) > 0);
    return [
      { value: 'all' as CategoryId | 'all', label: copy.transactions.allCategories, count: analysis.transactionCount },
      ...present.map((cat) => ({
        value: cat as CategoryId | 'all',
        label: copy.categories[cat],
        count: categoryCounts.get(cat) ?? 0,
      })),
    ];
  }, [analysis.transactionCount, categoryCounts, copy]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = analysis.transactions.filter((tx) => {
      if (categoryFilter !== 'all' && tx.category !== categoryFilter) return false;
      if (q) {
        const raw = rawTransactions?.[tx.index];
        return (
          tx.merchant.toLowerCase().includes(q) ||
          tx.description.toLowerCase().includes(q) ||
          tx.date.includes(q) ||
          Boolean(raw?.upiId?.toLowerCase().includes(q)) ||
          Boolean(raw?.upiRrn?.includes(q)) ||
          Boolean(raw?.userNote?.toLowerCase().includes(q))
        );
      }
      return true;
    });

    if (sortMode === 'date_desc') {
      return [...list].sort((a, b) => b.index - a.index);
    }
    if (sortMode === 'amount_desc') {
      return [...list].sort(
        (a, b) => Math.max(b.debitPaise, b.creditPaise) - Math.max(a.debitPaise, a.creditPaise)
      );
    }
    return list;
  }, [analysis.transactions, categoryFilter, search, sortMode, rawTransactions]);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#1E2A2B]">
            {copy.transactions.title}
          </h1>
          <p className="mt-1 text-sm text-[#526061]">{copy.transactions.subtitle}</p>
        </div>
        {overrideCount > 0 ? (
          <button
            type="button"
            onClick={onResetOverrides}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full border border-[#DCE7E7] bg-[#FFFFFF] px-4 text-xs font-semibold text-[#1E2A2B] whitespace-nowrap transition-colors hover:bg-[#EEF6F6]"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            {copy.transactions.resetCategories}
          </button>
        ) : null}
      </div>

      {/* Smart Clusters ("Needs Your Help" Strip for micro-spends & UPI Lite/ATM splits) */}
      {microSpends &&
      onTagRecurringPayee &&
      onConfirmAutoCluster &&
      onApplyWalletSplit &&
      onClearWalletSplit ? (
        <SmartClustersStrip
          microSpends={microSpends}
          language={language}
          onTagRecurringPayee={onTagRecurringPayee}
          onConfirmAutoCluster={onConfirmAutoCluster}
          onApplyWalletSplit={onApplyWalletSplit}
          onClearWalletSplit={onClearWalletSplit}
        />
      ) : enhanced ? (
        pendingReviewCount > 0 ? (
          <Card variant="warning" padding="sm">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white/80 text-[#9B4500]">
                  <Sparkles className="h-4 w-4" aria-hidden="true" />
                </div>
                <div className="min-w-0">
                  <p className="text-sm font-bold text-[#9B4500]">
                    {copy.needsHelp.cardTitle(pendingReviewCount, '')}
                  </p>
                  <p className="text-xs text-[#1E2A2B]">{copy.needsHelp.whyAskingBody}</p>
                </div>
              </div>
              {onOpenNeedsHelp ? (
                <button
                  type="button"
                  onClick={onOpenNeedsHelp}
                  className="inline-flex min-h-[44px] items-center rounded-full bg-[#9B4500] px-4 text-xs font-semibold text-white transition-colors hover:bg-[#7F3800]"
                >
                  Review payees
                </button>
              ) : null}
            </div>
          </Card>
        ) : (
          <div className="inline-flex items-center gap-2 rounded-full bg-[#E7F6EE] px-3.5 py-1.5 text-xs font-semibold text-[#176B45]">
            <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>All sorted</span>
          </div>
        )
      ) : null}

      <Card padding="none" className="overflow-hidden">
        {/* Search + Sort Controls */}
        <div className="space-y-3 border-b border-[#DCE7E7] p-4 sm:p-5">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
            <div className="relative min-w-[200px] flex-1">
              <Search
                className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#526061]"
                aria-hidden="true"
              />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={copy.transactions.searchPlaceholder}
                aria-label={copy.transactions.searchPlaceholder}
                className="min-h-[44px] w-full rounded-full border border-[#DCE7E7] bg-[#F6FAFA] pr-11 pl-10 text-base text-[#1E2A2B] placeholder:text-[#526061]/70 transition-colors focus:border-[#1B6970] focus:bg-[#FFFFFF] focus:outline-none sm:text-sm"
              />
              {search ? (
                <button
                  type="button"
                  onClick={() => setSearch('')}
                  aria-label="Clear search"
                  className="absolute top-1/2 right-1 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full text-[#526061] hover:bg-[#E8F3F4] hover:text-[#1E2A2B]"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              ) : null}
            </div>

            <select
              value={sortMode}
              onChange={(e) => setSortMode(e.target.value as SortMode)}
              aria-label="Sort entries"
              className="min-h-[44px] rounded-full border border-[#DCE7E7] bg-[#FFFFFF] px-4 text-base font-medium text-[#1E2A2B] focus:border-[#1B6970] focus:outline-none sm:text-sm"
            >
              <option value="date_desc">{copy.transactions.sortDateDesc}</option>
              <option value="date_asc">{copy.transactions.sortDateAsc}</option>
              <option value="amount_desc">{copy.transactions.sortAmountDesc}</option>
            </select>
          </div>

          <ChipGroup
            options={filterChips}
            value={categoryFilter}
            onChange={onCategoryFilterChange}
            ariaLabel={copy.transactions.colCategory}
            layout="scroll"
            size="sm"
          />
        </div>

        <div className="border-b border-[#EEF6F6] bg-[#F6FAFA] px-4 py-2 text-xs font-medium text-[#526061] sm:px-6 tabular-nums">
          {copy.transactions.showingCount(filtered.length, analysis.transactionCount)}
        </div>

        {filtered.length === 0 ? (
          <div className="p-6">
            <EmptyState
              icon={<Search className="h-6 w-6" />}
              title={copy.transactions.emptyFilter}
              description="Try clearing your search or switching back to all categories."
              action={
                <button
                  type="button"
                  onClick={() => {
                    setSearch('');
                    onCategoryFilterChange('all');
                  }}
                  className="inline-flex min-h-[44px] items-center rounded-full bg-[#1B6970] px-5 text-sm font-semibold text-white transition-colors hover:bg-[#15555B]"
                >
                  Show all entries
                </button>
              }
            />
          </div>
        ) : (
          <>
            {/* Desktop table */}
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-[#DCE7E7] text-xs font-semibold uppercase tracking-wide text-[#526061]">
                    <th className="py-3 pr-3 pl-6 whitespace-nowrap">{copy.transactions.colDate}</th>
                    <th className="px-3 py-3">{copy.transactions.colDescription}</th>
                    <th className="px-3 py-3 whitespace-nowrap">{copy.transactions.colCategory}</th>
                    <th className="px-3 py-3 text-right whitespace-nowrap">{copy.transactions.colDebit}</th>
                    <th className="px-3 py-3 text-right whitespace-nowrap">{copy.transactions.colCredit}</th>
                    <th className="py-3 pr-6 pl-3 text-right whitespace-nowrap">{copy.transactions.colBalance}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EEF6F6]">
                  {filtered.map((tx) => {
                    const raw = rawTransactions?.[tx.index];
                    return (
                    <tr key={tx.id} className="align-top transition-colors hover:bg-[#F6FAFA]">
                      <td className="py-3.5 pr-3 pl-6 text-[#526061] whitespace-nowrap tabular-nums">
                        <span className="block">{formatCompactDate(tx.date)}</span>
                        {raw?.time ? (
                          <span className="block text-[11px] text-[#526061]/80">{raw.time}</span>
                        ) : null}
                      </td>
                      <td className="max-w-sm px-3 py-3.5">
                        <p className="font-semibold text-[#1E2A2B]">
                          {raw?.payeeName || tx.merchant}
                        </p>
                        {tx.description.toLowerCase() !== tx.merchant.toLowerCase() ? (
                          <p className="mt-0.5 truncate text-xs text-[#526061]" title={tx.description}>
                            {tx.description}
                          </p>
                        ) : null}
                        {raw?.upiId || raw?.upiRrn || raw?.userNote || isMergedSources ? (
                          <p className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px]">
                            {isMergedSources && raw ? (
                              <span className="rounded-full bg-[#EEF6F6] px-2 py-0.5 font-semibold text-[#1B6970]">
                                {raw.sourceType === 'bank_pdf' ? 'Bank' : 'UPI App'}
                              </span>
                            ) : null}
                            {raw?.upiId ? (
                              <span className="font-mono text-[#526061]">{raw.upiId}</span>
                            ) : null}
                            {raw?.upiRrn ? (
                              <span
                                className="rounded bg-[#F6FAFA] px-1.5 py-0.5 font-mono text-[#526061]"
                                title={`UPI RRN: ${raw.upiRrn}`}
                              >
                                RRN ···{raw.upiRrn.slice(-4)}
                              </span>
                            ) : null}
                            {raw?.userNote ? (
                              <span className="italic text-[#1B6970]">
                                Note: {raw.userNote}
                              </span>
                            ) : null}
                          </p>
                        ) : null}
                        {(tx.isSip || tx.isRecurringDetected || tx.balanceMismatch) ? (
                          <p className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-xs">
                            {tx.isSip ? (
                              <span className="font-semibold text-[#176B45]">
                                {copy.transactions.sipTag}
                              </span>
                            ) : null}
                            {tx.isRecurringDetected && !tx.isSip ? (
                              <span className="font-medium text-[#1B6970]">{copy.transactions.recurringTag}</span>
                            ) : null}
                            {tx.balanceMismatch ? (
                              <span className="inline-flex items-center gap-1 font-semibold text-[#9B4500]">
                                <AlertTriangle className="h-3 w-3" aria-hidden="true" />
                                {copy.transactions.balanceJump}
                              </span>
                            ) : null}
                          </p>
                        ) : null}
                      </td>
                      <td className="px-3 py-3">
                        <select
                          value={tx.category}
                          onChange={(e) => onChangeCategory(tx.id, e.target.value as CategoryId)}
                          aria-label={`${copy.transactions.colCategory} for ${tx.merchant}`}
                          className="min-h-[44px] rounded-xl border border-[#DCE7E7] bg-[#FFFFFF] px-2.5 text-base font-medium text-[#1E2A2B] focus:border-[#1B6970] focus:outline-none md:min-h-[38px] md:text-xs"
                        >
                          {ALL_CATEGORIES.map((cat) => (
                            <option key={cat} value={cat}>
                              {copy.categories[cat]}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="px-3 py-3.5 text-right font-semibold text-[#1E2A2B] whitespace-nowrap tabular-nums">
                        {tx.debit > 0 ? formatINR(tx.debit, 'exact') : '—'}
                      </td>
                      <td className="px-3 py-3.5 text-right font-semibold text-[#176B45] whitespace-nowrap tabular-nums">
                        {tx.credit > 0 ? `+${formatINR(tx.credit, 'exact')}` : '—'}
                      </td>
                      <td className="py-3.5 pr-6 pl-3 text-right text-[#526061] whitespace-nowrap tabular-nums">
                        {tx.balance !== null ? formatINR(tx.balance, 'exact') : '—'}
                      </td>
                    </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Mobile stacked list */}
            <ul className="divide-y divide-[#EEF6F6] md:hidden">
              {filtered.map((tx) => {
                const raw = rawTransactions?.[tx.index];
                return (
                <li key={tx.id} className="space-y-2.5 p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-[#1E2A2B]">
                        {raw?.payeeName || tx.merchant}
                      </p>
                      <p className="mt-0.5 text-xs text-[#526061]">
                        {formatCompactDate(tx.date)}
                        {raw?.time ? ` · ${raw.time}` : ''}
                        {tx.isSip ? ` · ${copy.transactions.sipTag}` : ''}
                      </p>
                      {raw?.upiId || raw?.userNote ? (
                        <p className="mt-0.5 break-all text-[11px] text-[#526061]">
                          {raw.upiId ? <span className="font-mono">{raw.upiId}</span> : null}
                          {raw.upiId && raw.userNote ? ' · ' : ''}
                          {raw.userNote ? <span className="break-words italic text-[#1B6970]">{raw.userNote}</span> : null}
                        </p>
                      ) : null}
                    </div>
                    <div className="text-right shrink-0">
                      <p
                        className={`text-sm font-bold tabular-nums ${
                          tx.credit > 0 && tx.debit === 0 ? 'text-[#176B45]' : 'text-[#1E2A2B]'
                        }`}
                      >
                        {tx.credit > 0 && tx.debit === 0
                          ? `+${formatINR(tx.credit, 'exact')}`
                          : formatINR(tx.debit, 'exact')}
                      </p>
                      {tx.balance !== null ? (
                        <p className="mt-0.5 text-[11px] text-[#526061] tabular-nums">
                          {formatINR(tx.balance, 'exact')}
                        </p>
                      ) : null}
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <select
                      value={tx.category}
                      onChange={(e) => onChangeCategory(tx.id, e.target.value as CategoryId)}
                      aria-label={`${copy.transactions.colCategory} for ${tx.merchant}`}
                      className="min-h-[44px] min-w-[160px] flex-1 rounded-xl border border-[#DCE7E7] bg-[#F6FAFA] px-3 text-base font-medium text-[#1E2A2B] sm:text-sm"
                    >
                      {ALL_CATEGORIES.map((cat) => (
                        <option key={cat} value={cat}>
                          {copy.categories[cat]}
                        </option>
                      ))}
                    </select>
                    {tx.balanceMismatch ? (
                      <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#9B4500] shrink-0">
                        <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
                        {copy.transactions.balanceJump}
                      </span>
                    ) : null}
                  </div>
                </li>
                );
              })}
            </ul>
          </>
        )}
      </Card>
    </div>
  );
}
