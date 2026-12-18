import { AlertTriangle, CheckCircle2, Info } from 'lucide-react';
import { formatCompactDate, formatINR } from '@shared/format';
import type { LeakSeverity, StatementAnalysis } from '@shared/types';
import type { CopyDictionary } from '@src/lib/i18n';

interface LeaksViewProps {
  analysis: StatementAnalysis;
  copy: CopyDictionary;
}

function SeverityLabel({
  severity,
  copy,
}: {
  severity: LeakSeverity;
  copy: CopyDictionary;
}) {
  if (severity === 'high') {
    return (
      <span className="inline-flex items-center gap-1.5 text-sm font-medium text-red-700">
        <AlertTriangle className="h-4 w-4" aria-hidden="true" />
        {copy.leaks.severity.high}
      </span>
    );
  }
  if (severity === 'watch') {
    return (
      <span className="inline-flex items-center gap-1.5 text-sm font-medium text-amber-700">
        <Info className="h-4 w-4" aria-hidden="true" />
        {copy.leaks.severity.watch}
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 text-sm font-medium text-emerald-700">
      <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
      {copy.leaks.severity.ok}
    </span>
  );
}

export function LeaksView({ analysis, copy }: LeaksViewProps) {
  const { foodDelivery, subscriptions } = analysis.leaks;
  const foodHalfSave = Math.round(foodDelivery.monthlyAvg * 0.5);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">{copy.leaks.title}</h1>
        <p className="mt-1 text-sm text-slate-600">{copy.leaks.subtitle}</p>
      </div>

      <div className="grid gap-8 lg:grid-cols-2">
        {/* Food delivery */}
        <section className="rounded-xl border border-slate-200 bg-white p-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-lg font-semibold text-slate-900">{copy.leaks.foodTitle}</h2>
            <SeverityLabel severity={foodDelivery.severity} copy={copy} />
          </div>

          <p className="mt-4 font-mono text-3xl font-semibold tracking-tight text-slate-900 tabular-nums">
            {formatINR(foodDelivery.total)}
          </p>

          <p className="mt-1.5 text-sm text-slate-500 tabular-nums">
            {copy.workspace.orders(foodDelivery.count)}
            {foodDelivery.count > 0
              ? ` · ${copy.workspace.avgOrder(formatINR(foodDelivery.avgOrder, 'whole'))}`
              : ''}
            {analysis.monthsCovered > 1 && foodDelivery.monthlyAvg > 0
              ? ` · ${formatINR(foodDelivery.monthlyAvg, 'whole')}${copy.workspace.perMonth}`
              : ''}
          </p>

          {foodHalfSave > 0 ? (
            <p className="mt-4 border-t border-slate-100 pt-4 text-sm text-slate-700">
              {copy.leaks.foodCutTip(formatINR(foodHalfSave, 'whole'))}
            </p>
          ) : null}

          {foodDelivery.transactions.length === 0 ? (
            <p className="mt-6 border-t border-slate-100 pt-5 text-sm text-slate-500">
              {copy.leaks.foodEmpty}
            </p>
          ) : (
            <ul className="mt-5 divide-y divide-slate-100 border-t border-slate-200">
              {[...foodDelivery.transactions].reverse().map((tx) => (
                <li key={tx.id} className="flex items-center justify-between gap-4 py-3">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-slate-900">{tx.merchant}</p>
                    <p className="text-xs text-slate-500">{formatCompactDate(tx.date)}</p>
                  </div>
                  <span className="font-mono text-sm font-medium text-slate-900 tabular-nums shrink-0">
                    {formatINR(tx.debit)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>

        {/* Subscriptions */}
        <section className="rounded-xl border border-slate-200 bg-white p-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-lg font-semibold text-slate-900">{copy.leaks.subsTitle}</h2>
            <SeverityLabel severity={subscriptions.severity} copy={copy} />
          </div>

          <p className="mt-4 font-mono text-3xl font-semibold tracking-tight text-slate-900 tabular-nums">
            {formatINR(subscriptions.monthlyAvg, 'whole')}
            <span className="text-base font-normal text-slate-500">
              {copy.workspace.perMonth}
            </span>
          </p>

          <p className="mt-1.5 text-sm text-slate-500 tabular-nums">
            {analysis.monthsCovered > 1
              ? copy.leaks.periodTotal(
                  formatINR(subscriptions.total),
                  analysis.monthsCovered,
                  subscriptions.count
                )
              : copy.workspace.entries(subscriptions.count)}
            {subscriptions.yearlyEstimate > 0
              ? ` · ${formatINR(subscriptions.yearlyEstimate, 'whole')}${copy.workspace.perYear}`
              : ''}
          </p>

          <p className="mt-4 border-t border-slate-100 pt-4 text-sm text-teal-800">
            {copy.leaks.subsSipNote}
          </p>

          {subscriptions.recurringMerchants.length === 0 ? (
            <p className="mt-6 border-t border-slate-100 pt-5 text-sm text-slate-500">
              {copy.leaks.subsEmpty}
            </p>
          ) : (
            <ul className="mt-5 divide-y divide-slate-100 border-t border-slate-200">
              {subscriptions.recurringMerchants.map((item) => {
                const monthlyItem =
                  analysis.monthsCovered > 1
                    ? Math.round(item.total / analysis.monthsCovered)
                    : item.total;
                return (
                  <li key={item.merchant} className="flex items-center justify-between gap-4 py-3">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-slate-900">{item.merchant}</p>
                      <p className="text-xs text-slate-500 tabular-nums">
                        {copy.leaks.times(item.count)}
                        {analysis.monthsCovered > 1 ? ` · ${formatINR(item.total)}` : ''}
                      </p>
                    </div>
                    <span className="font-mono text-sm font-medium text-slate-900 tabular-nums shrink-0">
                      {analysis.monthsCovered > 1
                        ? `${formatINR(monthlyItem, 'whole')}${copy.workspace.perMonth}`
                        : formatINR(item.total)}
                    </span>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}
