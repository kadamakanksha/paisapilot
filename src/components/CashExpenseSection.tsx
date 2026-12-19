import { useState, type FormEvent } from 'react';
import { Banknote, Plus, Trash2 } from 'lucide-react';
import { formatCompactDate, formatINR } from '@shared/format';
import {
  CASH_EXPENSE_CATEGORIES,
  type ManualCashExpense,
  type ReviewCategoryKey,
} from '@shared/smart-categories';
import { getDisplayCategoryLabel } from '@src/lib/category-labels';
import type { CopyDictionary } from '@src/lib/i18n';

interface CashExpenseSectionProps {
  cashExpenses: readonly ManualCashExpense[];
  defaultDate: string;
  copy: CopyDictionary;
  onAdd: (expense: Omit<ManualCashExpense, 'id'>) => void;
  onRemove: (id: string) => void;
}

export function CashExpenseSection({
  cashExpenses,
  defaultDate,
  copy,
  onAdd,
  onRemove,
}: CashExpenseSectionProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [amount, setAmount] = useState('');
  const [category, setCategory] = useState<ReviewCategoryKey>('small_daily');
  const [date, setDate] = useState(defaultDate);
  const [note, setNote] = useState('');

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    const numericAmount = Number(amount);
    if (!Number.isFinite(numericAmount) || numericAmount <= 0) return;
    const finalDate = /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : defaultDate;
    onAdd({
      amount: Math.round(numericAmount * 100) / 100,
      category,
      date: finalDate,
      note: note.trim() || undefined,
    });
    setAmount('');
    setCategory('small_daily');
    setNote('');
    setIsOpen(false);
  }

  return (
    <section className="rounded-[20px] border border-[#DCE7E7] bg-white p-5 shadow-[var(--shadow-card)] sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#E8F3F4] text-[#1B6970]">
            <Banknote className="h-5 w-5" aria-hidden="true" />
          </div>
          <div>
            <h2 className="text-[15px] font-bold leading-relaxed text-[#1E2A2B]">
              {copy.cashExpense.listTitle}
            </h2>
            <p className="text-xs leading-relaxed text-[#526061]">
              {copy.cashExpense.separateNote}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => {
            if (!isOpen) setDate(defaultDate);
            setIsOpen((v) => !v);
          }}
          className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full border border-[#1B6970] bg-white px-4 py-1.5 text-xs font-semibold text-[#1B6970] whitespace-nowrap transition-colors hover:bg-[#E8F3F4]"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          <span>{copy.cashExpense.addButton}</span>
        </button>
      </div>

      {isOpen ? (
        <form
          onSubmit={handleSubmit}
          className="mt-4 grid grid-cols-1 gap-3 border-t border-[#E1EAEB] pt-4 sm:grid-cols-2 lg:grid-cols-4"
        >
          <label className="flex flex-col gap-1 text-[13px] font-medium leading-relaxed text-[#566162]">
            <span>{copy.cashExpense.amountLabel}</span>
            <input
              type="number"
              min="1"
              step="any"
              required
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder="150"
              className="min-h-[44px] rounded-lg border border-[#A9B4B5] bg-white px-3 text-base text-[#2A3435] focus:border-[#1B6970] focus:outline-none sm:text-sm"
            />
          </label>

          <label className="flex flex-col gap-1 text-[13px] font-medium leading-relaxed text-[#566162]">
            <span>{copy.cashExpense.categoryLabel}</span>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value as ReviewCategoryKey)}
              className="min-h-[44px] rounded-lg border border-[#A9B4B5] bg-white px-3 text-base text-[#2A3435] focus:border-[#1B6970] focus:outline-none sm:text-sm"
            >
              {CASH_EXPENSE_CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {getDisplayCategoryLabel(cat, copy)}
                </option>
              ))}
            </select>
          </label>

          <label className="flex flex-col gap-1 text-[13px] font-medium leading-relaxed text-[#566162]">
            <span>{copy.cashExpense.dateLabel}</span>
            <input
              type="date"
              required
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="min-h-[44px] rounded-lg border border-[#A9B4B5] bg-white px-3 text-base text-[#2A3435] focus:border-[#1B6970] focus:outline-none sm:text-sm"
            />
          </label>

          <label className="flex flex-col gap-1 text-[13px] font-medium leading-relaxed text-[#566162]">
            <span>{copy.cashExpense.noteLabel}</span>
            <input
              type="text"
              maxLength={60}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              className="min-h-[44px] rounded-lg border border-[#A9B4B5] bg-white px-3 text-base text-[#2A3435] focus:border-[#1B6970] focus:outline-none sm:text-sm"
            />
          </label>

          <div className="flex items-center gap-2 sm:col-span-2 lg:col-span-4">
            <button
              type="submit"
              className="inline-flex min-h-[44px] items-center justify-center rounded-lg bg-[#1B6970] px-4 text-[14px] font-semibold leading-relaxed text-[#E9FDFF] transition-colors hover:bg-[#155359]"
            >
              {copy.cashExpense.save}
            </button>
            <button
              type="button"
              onClick={() => setIsOpen(false)}
              className="inline-flex min-h-[44px] items-center justify-center rounded-lg border border-[#A9B4B5] bg-white px-4 text-[14px] font-medium leading-relaxed text-[#566162] transition-colors hover:bg-slate-50"
            >
              {copy.cashExpense.cancel}
            </button>
          </div>
        </form>
      ) : null}

      {cashExpenses.length > 0 ? (
        <ul className="mt-3 divide-y divide-[#E1EAEB] border-t border-[#E1EAEB]">
          {cashExpenses.map((exp) => (
            <li key={exp.id} className="flex items-center justify-between gap-3 py-2.5">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-[14px] font-medium leading-relaxed text-[#2A3435]">
                    {getDisplayCategoryLabel(exp.category, copy)}
                  </span>
                  <span className="inline-flex items-center rounded-md bg-[#EEF5F5] px-2 py-0.5 text-[11px] font-semibold leading-relaxed text-[#005B62]">
                    {copy.cashExpense.manualBadge}
                  </span>
                  {exp.note ? (
                    <span className="truncate text-[13px] text-[#566162]">· {exp.note}</span>
                  ) : null}
                </div>
                <p className="text-[12px] text-[#566162] tabular-nums">
                  {formatCompactDate(exp.date)}
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <span className="text-[15px] font-semibold text-[#2A3435] tabular-nums">
                  {formatINR(exp.amount)}
                </span>
                <button
                  type="button"
                  onClick={() => onRemove(exp.id)}
                  aria-label={copy.cashExpense.remove}
                  className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg text-[#566162] transition-colors hover:bg-red-50 hover:text-red-700"
                >
                  <Trash2 className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            </li>
          ))}
        </ul>
      ) : null}
    </section>
  );
}
