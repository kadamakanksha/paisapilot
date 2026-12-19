import { AlertTriangle, CheckCircle2, Info, Repeat, UtensilsCrossed } from 'lucide-react';
import { formatCompactDate, formatINR } from '@shared/format';
import type { LeakSeverity, StatementAnalysis } from '@shared/types';
import type { CopyDictionary } from '@src/lib/i18n';
import { Card, StatNumber } from './ui';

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
  if (severity === 'high' || severity === 'watch') {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full bg-[#FFEDE5] px-3 py-1 text-xs font-semibold text-[#9B4500]">
        {severity === 'high' ? (
          <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
        ) : (
          <Info className="h-3.5 w-3.5" aria-hidden="true" />
        )}
        {copy.leaks.severity[severity]}
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full bg-[#E7F6EE] px-3 py-1 text-xs font-semibold text-[#176B45]">
      <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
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
        <h1 className="text-2xl font-bold tracking-tight text-[#1E2A2B]">{copy.leaks.title}</h1>
        <p className="mt-1 text-sm text-[#526061]">{copy.leaks.subtitle}</p>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        {/* Food delivery */}
        <Card padding="lg">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <div
                className={`flex h-10 w-10 items-center justify-center rounded-xl ${
                  foodDelivery.severity === 'ok'
                    ? 'bg-[#E8F3F4] text-[#1B6970]'
                    : 'bg-[#FFEDE5] text-[#9B4500]'
                }`}
                aria-hidden="true"
              >
                <UtensilsCrossed className="h-5 w-5" />
              </div>
              <h2 className="text-lg font-bold text-[#1E2A2B]">{copy.leaks.foodTitle}</h2>
            </div>
            <SeverityLabel severity={foodDelivery.severity} copy={copy} />
          </div>

          <p className="mt-5 text-[34px] font-bold tracking-tight text-[#1E2A2B]">
            <StatNumber value={foodDelivery.total} animate />
          </p>

          <p className="mt-1 text-xs font-medium text-[#526061] tabular-nums">
            {copy.workspace.orders(foodDelivery.count)}
            {foodDelivery.count > 0
              ? ` · ${copy.workspace.avgOrder(formatINR(foodDelivery.avgOrder, 'whole'))}`
              : ''}
            {analysis.monthsCovered > 1 && foodDelivery.monthlyAvg > 0
              ? ` · ${formatINR(foodDelivery.monthlyAvg, 'whole')}${copy.workspace.perMonth}`
              : ''}
          </p>

          {foodHalfSave > 0 ? (
            <p className="mt-4 rounded-2xl bg-[#FFEDE5] px-4 py-3 text-sm font-medium text-[#9B4500]">
              {copy.leaks.foodCutTip(formatINR(foodHalfSave, 'whole'))}
            </p>
          ) : null}

          {foodDelivery.transactions.length === 0 ? (
            <p className="mt-6 border-t border-[#DCE7E7] pt-5 text-sm text-[#526061]">
              {copy.leaks.foodEmpty}
            </p>
          ) : (
            <ul className="mt-5 divide-y divide-[#EEF6F6] border-t border-[#DCE7E7]">
              {[...foodDelivery.transactions].reverse().map((tx) => (
                <li key={tx.id} className="flex items-center justify-between gap-4 py-3">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-[#1E2A2B]">{tx.merchant}</p>
                    <p className="text-xs text-[#526061]">{formatCompactDate(tx.date)}</p>
                  </div>
                  <span className="shrink-0 text-sm font-semibold text-[#1E2A2B] tabular-nums">
                    {formatINR(tx.debit)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Card>

        {/* Subscriptions */}
        <Card padding="lg">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <div
                className={`flex h-10 w-10 items-center justify-center rounded-xl ${
                  subscriptions.severity === 'ok'
                    ? 'bg-[#E8F3F4] text-[#1B6970]'
                    : 'bg-[#FFEDE5] text-[#9B4500]'
                }`}
                aria-hidden="true"
              >
                <Repeat className="h-5 w-5" />
              </div>
              <h2 className="text-lg font-bold text-[#1E2A2B]">{copy.leaks.subsTitle}</h2>
            </div>
            <SeverityLabel severity={subscriptions.severity} copy={copy} />
          </div>

          <p className="mt-5 text-[34px] font-bold tracking-tight text-[#1E2A2B]">
            <StatNumber value={subscriptions.monthlyAvg} animate />
            <span className="ml-1 text-base font-medium text-[#526061]">
              {copy.workspace.perMonth}
            </span>
          </p>

          <p className="mt-1 text-xs font-medium text-[#526061] tabular-nums">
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

          <p className="mt-4 rounded-2xl bg-[#E7F6EE] px-4 py-3 text-sm font-medium text-[#176B45]">
            {copy.leaks.subsSipNote}
          </p>

          {subscriptions.recurringMerchants.length === 0 ? (
            <p className="mt-6 border-t border-[#DCE7E7] pt-5 text-sm text-[#526061]">
              {copy.leaks.subsEmpty}
            </p>
          ) : (
            <ul className="mt-5 divide-y divide-[#EEF6F6] border-t border-[#DCE7E7]">
              {subscriptions.recurringMerchants.map((item) => {
                const monthlyItem =
                  analysis.monthsCovered > 1
                    ? Math.round(item.total / analysis.monthsCovered)
                    : item.total;
                return (
                  <li key={item.merchant} className="flex items-center justify-between gap-4 py-3">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-[#1E2A2B]">
                        {item.merchant}
                      </p>
                      <p className="text-xs text-[#526061] tabular-nums">
                        {copy.leaks.times(item.count)}
                        {analysis.monthsCovered > 1 ? ` · ${formatINR(item.total)}` : ''}
                      </p>
                    </div>
                    <span className="shrink-0 text-sm font-semibold text-[#1E2A2B] tabular-nums">
                      {analysis.monthsCovered > 1
                        ? `${formatINR(monthlyItem, 'whole')}${copy.workspace.perMonth}`
                        : formatINR(item.total)}
                    </span>
                  </li>
                );
              })}
            </ul>
          )}
        </Card>
      </div>
    </div>
  );
}
