import { useState, type FormEvent } from 'react';
import { Briefcase, CheckCircle2, Copy, Download, ShieldCheck, X } from 'lucide-react';
import { buildCASnapshotBriefText, type RangeMetrics } from '@shared/envelopes';
import { formatINR, formatPercent } from '@shared/format';
import type { GoalPlanResult, SurplusSnapshot } from '@shared/types';
import type { CopyDictionary } from '@src/lib/i18n';

interface CAConnectModalProps {
  isOpen: boolean;
  onClose: () => void;
  surplus: SurplusSnapshot;
  yearlyMetrics: RangeMetrics;
  goalPlan: GoalPlanResult;
  copy: CopyDictionary;
}

export function CAConnectModal({
  isOpen,
  onClose,
  surplus,
  yearlyMetrics,
  goalPlan,
  copy,
}: CAConnectModalProps) {
  const [name, setName] = useState('');
  const [contact, setContact] = useState('');
  const [slot, setSlot] = useState(copy.caModal.slots[0] ?? 'Tomorrow · 11:00 AM');
  const [topic, setTopic] = useState(copy.caModal.topics[0] ?? 'Deploy monthly surplus & SIP plan');
  const [submitted, setSubmitted] = useState(false);
  const [copied, setCopied] = useState(false);

  if (!isOpen) return null;

  const annualSpendRatio =
    yearlyMetrics.totalIncome > 0
      ? formatPercent((yearlyMetrics.totalSpent / yearlyMetrics.totalIncome) * 100, 1)
      : '—';

  const briefText = buildCASnapshotBriefText({
    surplus,
    yearlyMetrics,
    goalPlan,
    categoryLabels: copy.spendingAnalytics.categories,
  });

  function handleDownload() {
    const blob = new Blob([briefText], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `paisapilot-ca-snapshot-${surplus.monthKey || 'brief'}.txt`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(briefText);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  }

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!name.trim() || !contact.trim()) return;
    setSubmitted(true);
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="ca-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs"
    >
      <div className="flex max-h-[90dvh] w-full max-w-2xl flex-col overflow-hidden rounded-[24px] border border-[#DCE7E7] bg-white shadow-2xl">
        <div className="flex items-start justify-between gap-3 border-b border-[#DCE7E7] bg-[#EEF6F6] px-5 py-4 sm:px-6">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#1B6970] text-white">
              <Briefcase className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <h2
                id="ca-modal-title"
                className="text-[18px] font-bold leading-snug text-[#2A3435]"
              >
                {copy.caModal.title}
              </h2>
              <p className="mt-0.5 text-[13px] leading-relaxed text-[#566162]">
                {copy.caModal.subtitle}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={copy.caModal.close}
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-[#A9B4B5]/60 bg-white text-[#566162] hover:bg-slate-50 hover:text-[#2A3435] md:h-9 md:w-9"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="flex-1 space-y-5 overflow-y-auto px-5 py-5 sm:px-6">
          {/* Structured CA Financial Snapshot */}
          <section className="rounded-[16px] border border-[#A9B4B5]/70 bg-[#F8FAFC] p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-[14px] font-bold text-[#2A3435]">
                {copy.caModal.snapshotTitle} ({surplus.monthKey})
              </h3>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => void handleCopy()}
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full border border-[#A9B4B5] bg-white px-3 text-[12px] font-semibold text-[#2A3435] hover:bg-[#EEF5F5] md:min-h-[34px]"
                >
                  <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{copied ? copy.caModal.copied : copy.caModal.copyBrief}</span>
                </button>
                <button
                  type="button"
                  onClick={handleDownload}
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full bg-[#1B6970] px-3.5 text-[12px] font-semibold text-white hover:bg-[#155359] md:min-h-[34px]"
                >
                  <Download className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{copy.caModal.downloadBrief}</span>
                </button>
              </div>
            </div>

            <dl className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2 md:grid-cols-4">
              <div className="rounded-xl bg-white p-3 ring-1 ring-[#E1EAEB]">
                <dt className="text-[11px] font-medium text-[#566162]">
                  {copy.caModal.monthlyIncome}
                </dt>
                <dd className="mt-0.5 text-[15px] font-bold text-[#2A3435] tabular-nums">
                  {formatINR(surplus.income, 'whole')}
                </dd>
              </div>
              <div className="rounded-xl bg-white p-3 ring-1 ring-[#E1EAEB]">
                <dt className="text-[11px] font-medium text-[#566162]">
                  {copy.caModal.monthlySpend}
                </dt>
                <dd className="mt-0.5 text-[15px] font-bold text-[#2A3435] tabular-nums">
                  {formatINR(surplus.actualSpent, 'whole')}
                </dd>
              </div>
              <div className="rounded-xl bg-white p-3 ring-1 ring-[#E1EAEB]">
                <dt className="text-[11px] font-medium text-[#566162]">
                  {copy.caModal.annualSpendRatio}
                </dt>
                <dd className="mt-0.5 text-[15px] font-bold text-[#2A3435] tabular-nums">
                  {annualSpendRatio}
                </dd>
              </div>
              <div className="rounded-xl bg-[#EEF5F5] p-3 ring-1 ring-[#1B6970]/25">
                <dt className="text-[11px] font-semibold text-[#005B62]">
                  {copy.caModal.deployableSurplus}
                </dt>
                <dd className="mt-0.5 text-[15px] font-bold text-[#1B6970] tabular-nums">
                  {formatINR(surplus.currentMonthSaved, 'whole')}/mo
                </dd>
              </div>
            </dl>

            <p className="mt-3 text-[12px] text-[#566162] tabular-nums">
              <strong className="font-semibold text-[#2A3435]">{copy.caModal.activeGoal}:</strong>{' '}
              {goalPlan.goalName} — {formatINR(goalPlan.goalAmount, 'whole')} in {goalPlan.months}{' '}
              mo ({formatINR(goalPlan.monthlyNeeded, 'whole')}/mo)
            </p>
          </section>

          {/* Consultation request form */}
          <section className="rounded-[16px] border border-[#E1EAEB] bg-white p-4">
            <h3 className="text-[15px] font-bold text-[#2A3435]">{copy.caModal.consultTitle}</h3>
            <p className="mt-0.5 text-[12px] leading-relaxed text-[#566162]">
              {copy.caModal.consultSubtitle}
            </p>

            {submitted ? (
              <div className="mt-4 flex items-start gap-3 rounded-xl bg-[#EEF5F5] p-4 text-[#005B62]">
                <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-[#1B6970]" aria-hidden="true" />
                <div>
                  <p className="text-[14px] font-bold">{copy.caModal.requestConfirmedTitle}</p>
                  <p className="mt-1 text-[13px] leading-relaxed text-[#2A3435]">
                    {copy.caModal.requestConfirmedBody(name.trim(), slot)}
                  </p>
                </div>
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="ca-req-name"
                    className="block text-[12px] font-semibold text-[#2A3435]"
                  >
                    {copy.caModal.nameLabel}
                  </label>
                  <input
                    id="ca-req-name"
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder={copy.caModal.namePlaceholder}
                    className="mt-1 min-h-[44px] w-full rounded-lg border border-[#A9B4B5] bg-[#F8FAFC] px-3 text-base text-[#2A3435] focus:border-[#1B6970] focus:bg-white focus:outline-none sm:text-[13px] md:min-h-[40px]"
                  />
                </div>
                <div>
                  <label
                    htmlFor="ca-req-contact"
                    className="block text-[12px] font-semibold text-[#2A3435]"
                  >
                    {copy.caModal.emailLabel}
                  </label>
                  <input
                    id="ca-req-contact"
                    type="text"
                    required
                    value={contact}
                    onChange={(e) => setContact(e.target.value)}
                    placeholder={copy.caModal.emailPlaceholder}
                    className="mt-1 min-h-[44px] w-full rounded-lg border border-[#A9B4B5] bg-[#F8FAFC] px-3 text-base text-[#2A3435] focus:border-[#1B6970] focus:bg-white focus:outline-none sm:text-[13px] md:min-h-[40px]"
                  />
                </div>
                <div>
                  <label
                    htmlFor="ca-req-slot"
                    className="block text-[12px] font-semibold text-[#2A3435]"
                  >
                    {copy.caModal.slotLabel}
                  </label>
                  <select
                    id="ca-req-slot"
                    value={slot}
                    onChange={(e) => setSlot(e.target.value)}
                    className="mt-1 min-h-[44px] w-full rounded-lg border border-[#A9B4B5] bg-[#F8FAFC] px-3 text-base text-[#2A3435] focus:border-[#1B6970] focus:bg-white focus:outline-none sm:text-[13px] md:min-h-[40px]"
                  >
                    {copy.caModal.slots.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label
                    htmlFor="ca-req-topic"
                    className="block text-[12px] font-semibold text-[#2A3435]"
                  >
                    {copy.caModal.topicLabel}
                  </label>
                  <select
                    id="ca-req-topic"
                    value={topic}
                    onChange={(e) => setTopic(e.target.value)}
                    className="mt-1 min-h-[44px] w-full rounded-lg border border-[#A9B4B5] bg-[#F8FAFC] px-3 text-base text-[#2A3435] focus:border-[#1B6970] focus:bg-white focus:outline-none sm:text-[13px] md:min-h-[40px]"
                  >
                    {copy.caModal.topics.map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="sm:col-span-2 pt-1">
                  <button
                    type="submit"
                    className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-full bg-[#1B6970] px-5 text-[14px] font-semibold text-white hover:bg-[#155359]"
                  >
                    <Briefcase className="h-4 w-4" aria-hidden="true" />
                    <span>{copy.caModal.submitRequest}</span>
                  </button>
                </div>
              </form>
            )}
          </section>

          <p className="flex items-start gap-2 text-[11px] leading-relaxed text-[#566162]">
            <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#1B6970]" aria-hidden="true" />
            <span>{copy.caModal.disclaimer}</span>
          </p>
        </div>
      </div>
    </div>
  );
}
