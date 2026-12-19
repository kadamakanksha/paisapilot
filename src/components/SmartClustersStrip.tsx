import { useState } from 'react';
import {
  BookmarkCheck,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Coffee,
  RotateCcw,
  Sparkles,
  TrainFront,
  Wallet,
} from 'lucide-react';
import { formatCompactDate, formatINR } from '@shared/format';
import type { ReviewCategoryKey } from '@shared/smart-categories';
import type { Language } from '@shared/types';
import { MICRO_SPEND_COPY } from '@src/lib/microSpendCopy';
import type {
  MicroSpendSummary,
  WalletCashSplit,
} from '@src/utils/microSpends';
import { Card } from './ui';

export interface SmartClustersStripProps {
  microSpends: MicroSpendSummary;
  language: Language;
  onTagRecurringPayee: (
    payeeKey: string,
    vpa: string | null,
    category: ReviewCategoryKey
  ) => void;
  onConfirmAutoCluster: (txIds: string[]) => void;
  onApplyWalletSplit: (txId: string, split: WalletCashSplit) => void;
  onClearWalletSplit: (txId: string) => void;
}

function makeSplit(total: number, autoRatio: number, chaiRatio: number): WalletCashSplit {
  const autoAmt = Math.round(total * autoRatio);
  const chaiAmt = Math.round(total * chaiRatio);
  const miscAmt = Math.max(0, Math.round(total) - autoAmt - chaiAmt);
  return {
    auto_commute: autoAmt,
    breakfast_chai: chaiAmt,
    impulse_misc: miscAmt,
  };
}

export function SmartClustersStrip({
  microSpends,
  language,
  onTagRecurringPayee,
  onConfirmAutoCluster,
  onApplyWalletSplit,
  onClearWalletSplit,
}: SmartClustersStripProps) {
  const c = MICRO_SPEND_COPY[language].clusters;
  const [showAutoList, setShowAutoList] = useState(false);

  const hasRecurring = microSpends.recurringPayeeClusters.length > 0;
  const hasAutoCluster = Boolean(microSpends.suspectedAutoCluster);
  const hasWalletItems = microSpends.walletCashItems.length > 0;

  if (!hasRecurring && !hasAutoCluster && !hasWalletItems) {
    return (
      <div className="inline-flex items-center gap-2 rounded-full bg-[#E7F6EE] px-3.5 py-1.5 text-xs font-semibold text-[#176B45]">
        <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
        <span>{MICRO_SPEND_COPY[language].allSorted}</span>
      </div>
    );
  }

  return (
    <Card variant="muted" padding="md" className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="flex items-start gap-2.5">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#FFFFFF] text-[#1B6970] shadow-xs">
            <Sparkles className="h-4 w-4" aria-hidden="true" />
          </div>
          <div>
            <h2 className="text-sm font-bold text-[#1E2A2B] sm:text-base">
              {c.stripTitle}
            </h2>
            <p className="mt-0.5 text-xs leading-relaxed text-[#526061]">
              {c.stripSubtitle}
            </p>
          </div>
        </div>
        <span className="inline-flex items-center gap-1 rounded-full bg-[#E7F6EE] px-2.5 py-1 text-[11px] font-semibold text-[#176B45]">
          <BookmarkCheck className="h-3.5 w-3.5" aria-hidden="true" />
          {c.memoryBadge}
        </span>
      </div>

      {/* 1. Recurring Payee Clusters */}
      {hasRecurring ? (
        <div className="space-y-2.5">
          {microSpends.recurringPayeeClusters.map((cluster) => (
            <div
              key={cluster.id}
              className="rounded-2xl border border-[#DCE7E7] bg-[#FFFFFF] p-4"
            >
              <div className="flex items-start gap-2.5">
                <Coffee
                  className="mt-0.5 h-4 w-4 shrink-0 text-[#1B6970]"
                  aria-hidden="true"
                />
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold leading-snug text-[#1E2A2B]">
                    {c.recurringPrompt(
                      cluster.payeeName,
                      cluster.count,
                      formatINR(cluster.total, 'whole'),
                      formatINR(cluster.avg, 'whole')
                    )}
                  </p>
                  {cluster.vpa ? (
                    <p className="mt-0.5 text-[11px] font-mono text-[#526061] truncate">
                      {cluster.vpa}
                    </p>
                  ) : null}
                  <div className="mt-3 flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        onTagRecurringPayee(cluster.payeeKey, cluster.vpa, 'snacks_chai')
                      }
                      className="min-h-[44px] rounded-full border border-[#1B6970] bg-[#E8F3F4] px-3.5 text-xs font-semibold text-[#1B6970] transition-colors hover:bg-[#1B6970] hover:text-white"
                    >
                      {c.chipChai}
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        onTagRecurringPayee(cluster.payeeKey, cluster.vpa, 'auto_travel')
                      }
                      className="min-h-[44px] rounded-full border border-[#DCE7E7] bg-[#FFFFFF] px-3.5 text-xs font-semibold text-[#1E2A2B] transition-colors hover:border-[#1B6970] hover:bg-[#EEF6F6]"
                    >
                      {c.chipAuto}
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        onTagRecurringPayee(cluster.payeeKey, cluster.vpa, 'groceries')
                      }
                      className="min-h-[44px] rounded-full border border-[#DCE7E7] bg-[#FFFFFF] px-3.5 text-xs font-semibold text-[#1E2A2B] transition-colors hover:border-[#1B6970] hover:bg-[#EEF6F6]"
                    >
                      {c.chipGroceries}
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        onTagRecurringPayee(cluster.payeeKey, cluster.vpa, 'other')
                      }
                      className="min-h-[44px] rounded-full border border-[#DCE7E7] bg-[#F6FAFA] px-3.5 text-xs font-semibold text-[#526061] transition-colors hover:bg-[#EEF6F6] hover:text-[#1E2A2B]"
                    >
                      {c.chipOther}
                    </button>
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>
      ) : null}

      {/* 2. Suspected Auto-Rickshaw Cluster */}
      {microSpends.suspectedAutoCluster ? (
        <div className="rounded-2xl border border-[#F2C7B3] bg-[#FFEDE5] p-4">
          <div className="flex items-start gap-2.5">
            <TrainFront
              className="mt-0.5 h-5 w-5 shrink-0 text-[#9B4500]"
              aria-hidden="true"
            />
            <div className="min-w-0 flex-1">
              <p className="text-xs font-bold uppercase tracking-wide text-[#9B4500]">
                {c.autoClusterTitle}
              </p>
              <p className="mt-1 text-sm font-medium leading-relaxed text-[#1E2A2B]">
                {c.autoClusterPrompt(
                  microSpends.suspectedAutoCluster.count,
                  formatINR(microSpends.suspectedAutoCluster.total, 'whole')
                )}
              </p>

              <div className="mt-3 flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() =>
                    onConfirmAutoCluster(microSpends.suspectedAutoCluster!.txIds)
                  }
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full bg-[#9B4500] px-4 text-xs font-semibold text-white transition-colors hover:bg-[#7F3800]"
                >
                  <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                  <span>{c.confirmAllAuto}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setShowAutoList((v) => !v)}
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full border border-[#F2C7B3] bg-[#FFFFFF] px-4 text-xs font-semibold text-[#9B4500] transition-colors hover:bg-[#FFF8F5]"
                >
                  <span>{showAutoList ? c.hideList : c.reviewList}</span>
                  {showAutoList ? (
                    <ChevronUp className="h-4 w-4" aria-hidden="true" />
                  ) : (
                    <ChevronDown className="h-4 w-4" aria-hidden="true" />
                  )}
                </button>
              </div>

              {showAutoList ? (
                <ul className="mt-3 divide-y divide-[#F2C7B3]/60 rounded-xl border border-[#F2C7B3] bg-[#FFFFFF] px-3 py-1">
                  {microSpends.suspectedAutoCluster.txIds.map((id) => {
                    const tag = microSpends.tagsByTxId[id];
                    if (!tag) return null;
                    return (
                      <li
                        key={id}
                        className="flex items-center justify-between gap-3 py-2 text-xs"
                      >
                        <div className="min-w-0">
                          <span className="font-semibold text-[#1E2A2B] truncate block">
                            {tag.payeeName}
                          </span>
                          <span className="text-[#526061]">
                            {formatCompactDate(tag.date)}
                            {tag.signals.timestamp ? ` · ${tag.signals.timestamp}` : ''}
                          </span>
                        </div>
                        <span className="shrink-0 font-bold text-[#1E2A2B] tabular-nums">
                          {formatINR(tag.amount, 'whole')}
                        </span>
                      </li>
                    );
                  })}
                </ul>
              ) : null}
            </div>
          </div>
        </div>
      ) : null}

      {/* 3. UPI Lite / Wallet / ATM Cash Split Helper */}
      {hasWalletItems ? (
        <div className="space-y-2.5">
          <div className="flex items-center gap-2 pt-1 text-xs font-bold uppercase tracking-wide text-[#526061]">
            <Wallet className="h-4 w-4 text-[#1B6970]" aria-hidden="true" />
            <span>{c.walletTitle}</span>
          </div>
          {microSpends.walletCashItems.map((item) => {
            const kindLabel = c.walletKinds[item.kind];
            return (
              <div
                key={item.txId}
                className="rounded-2xl border border-[#DCE7E7] bg-[#FFFFFF] p-4"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-[#1E2A2B]">
                      {c.walletPrompt(kindLabel, formatINR(item.amount, 'whole'))}
                    </p>
                    <p className="mt-0.5 text-xs text-[#526061]">
                      {formatCompactDate(item.date)} · {item.merchant}
                    </p>
                  </div>
                  {item.split ? (
                    <button
                      type="button"
                      onClick={() => onClearWalletSplit(item.txId)}
                      className="inline-flex min-h-[44px] items-center gap-1 rounded-full border border-[#DCE7E7] px-3 text-xs font-semibold text-[#526061] hover:bg-[#EEF6F6] hover:text-[#1E2A2B]"
                    >
                      <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                      {c.undoSplit}
                    </button>
                  ) : null}
                </div>

                {item.split ? (
                  <div className="mt-3 flex flex-wrap items-center gap-2 text-xs font-semibold text-[#176B45]">
                    <span className="inline-flex items-center gap-1 rounded-full bg-[#E7F6EE] px-3 py-1">
                      <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                      {c.splitApplied}
                    </span>
                    <span className="text-[#526061] font-medium tabular-nums">
                      {c.chipAuto}: {formatINR(item.split.auto_commute, 'whole')} · {c.chipChai}:{' '}
                      {formatINR(item.split.breakfast_chai, 'whole')} · {c.chipOther}:{' '}
                      {formatINR(item.split.impulse_misc, 'whole')}
                    </span>
                  </div>
                ) : (
                  <div className="mt-3 flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        onApplyWalletSplit(item.txId, makeSplit(item.amount, 0.5, 0.3))
                      }
                      className="min-h-[44px] rounded-full border border-[#1B6970] bg-[#E8F3F4] px-3.5 text-xs font-semibold text-[#1B6970] transition-colors hover:bg-[#1B6970] hover:text-white"
                    >
                      {c.presetBalanced}
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        onApplyWalletSplit(item.txId, makeSplit(item.amount, 0.7, 0.15))
                      }
                      className="min-h-[44px] rounded-full border border-[#DCE7E7] bg-[#FFFFFF] px-3.5 text-xs font-semibold text-[#1E2A2B] transition-colors hover:border-[#1B6970] hover:bg-[#EEF6F6]"
                    >
                      {c.presetMostlyAuto}
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        onApplyWalletSplit(item.txId, makeSplit(item.amount, 0.25, 0.55))
                      }
                      className="min-h-[44px] rounded-full border border-[#DCE7E7] bg-[#FFFFFF] px-3.5 text-xs font-semibold text-[#1E2A2B] transition-colors hover:border-[#1B6970] hover:bg-[#EEF6F6]"
                    >
                      {c.presetMostlyChai}
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      ) : null}
    </Card>
  );
}
