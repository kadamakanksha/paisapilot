import { useMemo, useState } from 'react';
import { AlertTriangle, RotateCcw, Search } from 'lucide-react';
import { formatCompactDate, formatINR } from '@shared/format';
import {
  ALL_CATEGORIES,
  type CategoryId,
  type CategoryOverrides,
  type StatementAnalysis,
} from '@shared/types';
import type { CopyDictionary } from '@src/lib/i18n';

type SortMode = 'date_desc' | 'date_asc' | 'amount_desc';

interface TransactionsViewProps {
  analysis: StatementAnalysis;
  copy: CopyDictionary;
  categoryFilter: CategoryId | 'all';
  onCategoryFilterChange: (cat: CategoryId | 'all') => void;
  overrides: CategoryOverrides;
  onChangeCategory: (txId: string, category: CategoryId) => void;
  onResetOverrides: () => void;
}

export function TransactionsView({
  analysis,
  copy,
  categoryFilter,
  onCategoryFilterChange,
  overrides,
  onChangeCategory,
  onResetOverrides,
}: TransactionsViewProps) {
  const [search, setSearch] = useState('');
  const [sortMode, setSortMode] = useState<SortMode>('date_desc');

  const overrideCount = Object.keys(overrides).length;

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = analysis.transactions.filter((tx) => {
      if (categoryFilter !== 'all' && tx.category !== categoryFilter) return false;
      if (q) {
        return (
          tx.merchant.toLowerCase().includes(q) ||
          tx.description.toLowerCase().includes(q) ||
          tx.date.includes(q)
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
  }, [analysis.transactions, categoryFilter, search, sortMode]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">
          {copy.transactions.title}
        </h1>
        <p className="mt-1 text-sm text-slate-600">{copy.transactions.subtitle}</p>
      </div>

      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        {/* Controls */}
        <div className="flex flex-col gap-3 border-b border-slate-200 p-4 sm:flex-row sm:flex-wrap sm:items-center sm:px-6">
          <div className="relative min-w-[200px] flex-1">
            <Search
              className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400"
              aria-hidden="true"
            />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={copy.transactions.searchPlaceholder}
              aria-label={copy.transactions.searchPlaceholder}
              className="min-h-[44px] w-full rounded-lg border border-slate-300 bg-white pr-3 pl-9 text-sm text-slate-900 placeholder:text-slate-400 focus:border-teal-700 focus:outline-none"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={categoryFilter}
              onChange={(e) => onCategoryFilterChange(e.target.value as CategoryId | 'all')}
              aria-label={copy.transactions.colCategory}
              className="min-h-[44px] rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-teal-700 focus:outline-none"
            >
              <option value="all">{copy.transactions.allCategories}</option>
              {ALL_CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {copy.categories[cat]}
                </option>
              ))}
            </select>

            <select
              value={sortMode}
              onChange={(e) => setSortMode(e.target.value as SortMode)}
              aria-label="Sort entries"
              className="min-h-[44px] rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-teal-700 focus:outline-none"
            >
              <option value="date_desc">{copy.transactions.sortDateDesc}</option>
              <option value="date_asc">{copy.transactions.sortDateAsc}</option>
              <option value="amount_desc">{copy.transactions.sortAmountDesc}</option>
            </select>

            {overrideCount > 0 ? (
              <button
                type="button"
                onClick={onResetOverrides}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border border-slate-300 px-3 text-sm font-medium text-slate-700 whitespace-nowrap hover:bg-slate-50"
              >
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                {copy.transactions.resetCategories}
              </button>
            ) : null}
          </div>
        </div>

        <div className="border-b border-slate-100 bg-slate-50/70 px-4 py-2 text-xs text-slate-500 sm:px-6 tabular-nums">
          {copy.transactions.showingCount(filtered.length, analysis.transactionCount)}
        </div>

        {filtered.length === 0 ? (
          <p className="p-8 text-center text-sm text-slate-500">{copy.transactions.emptyFilter}</p>
        ) : (
          <>
            {/* Desktop table */}
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-xs font-medium text-slate-500">
                    <th className="py-3 pr-3 pl-6 whitespace-nowrap">{copy.transactions.colDate}</th>
                    <th className="px-3 py-3">{copy.transactions.colDescription}</th>
                    <th className="px-3 py-3 whitespace-nowrap">{copy.transactions.colCategory}</th>
                    <th className="px-3 py-3 text-right whitespace-nowrap">{copy.transactions.colDebit}</th>
                    <th className="px-3 py-3 text-right whitespace-nowrap">{copy.transactions.colCredit}</th>
                    <th className="py-3 pr-6 pl-3 text-right whitespace-nowrap">{copy.transactions.colBalance}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filtered.map((tx) => (
                    <tr key={tx.id} className="align-top hover:bg-slate-50/70">
                      <td className="py-3 pr-3 pl-6 text-slate-600 whitespace-nowrap tabular-nums">
                        {formatCompactDate(tx.date)}
                      </td>
                      <td className="max-w-sm px-3 py-3">
                        <p className="font-medium text-slate-900">{tx.merchant}</p>
                        {tx.description.toLowerCase() !== tx.merchant.toLowerCase() ? (
                          <p className="mt-0.5 truncate text-xs text-slate-500" title={tx.description}>
                            {tx.description}
                          </p>
                        ) : null}
                        {(tx.isSip || tx.isRecurringDetected || tx.balanceMismatch) ? (
                          <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs">
                            {tx.isSip ? (
                              <span className="font-medium text-teal-800">
                                {copy.transactions.sipTag}
                              </span>
                            ) : null}
                            {tx.isRecurringDetected && !tx.isSip ? (
                              <span className="text-slate-600">{copy.transactions.recurringTag}</span>
                            ) : null}
                            {tx.balanceMismatch ? (
                              <span className="inline-flex items-center gap-1 font-medium text-amber-700">
                                <AlertTriangle className="h-3 w-3" aria-hidden="true" />
                                {copy.transactions.balanceJump}
                              </span>
                            ) : null}
                          </p>
                        ) : null}
                      </td>
                      <td className="px-3 py-2.5">
                        <select
                          value={tx.category}
                          onChange={(e) => onChangeCategory(tx.id, e.target.value as CategoryId)}
                          aria-label={`${copy.transactions.colCategory} for ${tx.merchant}`}
                          className="min-h-[36px] rounded-md border border-slate-200 bg-white px-2 text-xs text-slate-800 focus:border-teal-700 focus:outline-none"
                        >
                          {ALL_CATEGORIES.map((cat) => (
                            <option key={cat} value={cat}>
                              {copy.categories[cat]}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="px-3 py-3 text-right font-mono text-slate-900 whitespace-nowrap tabular-nums">
                        {tx.debit > 0 ? formatINR(tx.debit, 'exact') : '—'}
                      </td>
                      <td className="px-3 py-3 text-right font-mono text-emerald-700 whitespace-nowrap tabular-nums">
                        {tx.credit > 0 ? `+${formatINR(tx.credit, 'exact')}` : '—'}
                      </td>
                      <td className="py-3 pr-6 pl-3 text-right font-mono text-slate-600 whitespace-nowrap tabular-nums">
                        {tx.balance !== null ? formatINR(tx.balance, 'exact') : '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Mobile stacked list */}
            <ul className="divide-y divide-slate-100 md:hidden">
              {filtered.map((tx) => (
                <li key={tx.id} className="space-y-2 p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-slate-900">{tx.merchant}</p>
                      <p className="mt-0.5 text-xs text-slate-500">
                        {formatCompactDate(tx.date)}
                        {tx.isSip ? ` · ${copy.transactions.sipTag}` : ''}
                      </p>
                    </div>
                    <div className="text-right shrink-0">
                      <p
                        className={`font-mono text-sm font-semibold tabular-nums ${
                          tx.credit > 0 && tx.debit === 0 ? 'text-emerald-700' : 'text-slate-900'
                        }`}
                      >
                        {tx.credit > 0 && tx.debit === 0
                          ? `+${formatINR(tx.credit, 'exact')}`
                          : formatINR(tx.debit, 'exact')}
                      </p>
                      {tx.balance !== null ? (
                        <p className="mt-0.5 font-mono text-[11px] text-slate-500 tabular-nums">
                          {formatINR(tx.balance, 'exact')}
                        </p>
                      ) : null}
                    </div>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <select
                      value={tx.category}
                      onChange={(e) => onChangeCategory(tx.id, e.target.value as CategoryId)}
                      aria-label={`${copy.transactions.colCategory} for ${tx.merchant}`}
                      className="min-h-[40px] flex-1 rounded-md border border-slate-200 bg-white px-2.5 text-xs text-slate-800"
                    >
                      {ALL_CATEGORIES.map((cat) => (
                        <option key={cat} value={cat}>
                          {copy.categories[cat]}
                        </option>
                      ))}
                    </select>
                    {tx.balanceMismatch ? (
                      <span className="inline-flex items-center gap-1 text-xs font-medium text-amber-700 shrink-0">
                        <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
                        {copy.transactions.balanceJump}
                      </span>
                    ) : null}
                  </div>
                </li>
              ))}
            </ul>
          </>
        )}
      </section>
    </div>
  );
}
