import { useState } from 'react';
import { AlertTriangle, ArrowRight, CheckCircle2, Info } from 'lucide-react';
import { formatINR, formatPercent } from '@shared/format';
import type { GoalInput, GoalPlanResult, GoalVerdict, StatementAnalysis } from '@shared/types';
import type { CopyDictionary } from '@src/lib/i18n';

interface GoalPlanViewProps {
  analysis: StatementAnalysis;
  copy: CopyDictionary;
  goalInput: GoalInput;
  goalPlan: GoalPlanResult;
  onChangeGoal: (next: GoalInput) => void;
  onAskCoach: (question: string) => void;
}

const PRESET_AMOUNTS = [50000, 65000, 20000, 35000];
const PRESET_MONTHS = [10, 12, 5, 8];

function VerdictHeader({ verdict, copy }: { verdict: GoalVerdict; copy: CopyDictionary }) {
  if (verdict === 'realistic') {
    return (
      <div className="inline-flex items-center gap-2 text-base font-semibold text-emerald-700">
        <CheckCircle2 className="h-5 w-5 shrink-0" aria-hidden="true" />
        <span>{copy.plan.verdicts.realistic}</span>
      </div>
    );
  }
  if (verdict === 'tight') {
    return (
      <div className="inline-flex items-center gap-2 text-base font-semibold text-amber-700">
        <Info className="h-5 w-5 shrink-0" aria-hidden="true" />
        <span>{copy.plan.verdicts.tight}</span>
      </div>
    );
  }
  if (verdict === 'stretch') {
    return (
      <div className="inline-flex items-center gap-2 text-base font-semibold text-red-700">
        <AlertTriangle className="h-5 w-5 shrink-0" aria-hidden="true" />
        <span>{copy.plan.verdicts.stretch}</span>
      </div>
    );
  }
  return (
    <div className="inline-flex items-center gap-2 text-base font-semibold text-slate-700">
      <Info className="h-5 w-5 shrink-0" aria-hidden="true" />
      <span>{copy.plan.verdicts.needs_income}</span>
    </div>
  );
}

export function GoalPlanView({
  analysis,
  copy,
  goalInput,
  goalPlan,
  onChangeGoal,
  onAskCoach,
}: GoalPlanViewProps) {
  const needsIncome = analysis.totals.monthlyIncome <= 0;
  const [showIncomeOverride, setShowIncomeOverride] = useState(
    needsIncome || goalInput.monthlyIncomeOverride !== null
  );

  const hasValidGoal = goalInput.goalAmount > 0 && goalInput.months >= 1;
  const maxBar = Math.max(
    1,
    goalPlan.monthlyNeeded,
    Math.max(0, goalPlan.availableMonthlySurplus)
  );
  const neededPct = Math.min(100, Math.round((goalPlan.monthlyNeeded / maxBar) * 100));
  const surplusPct = Math.min(
    100,
    Math.round((Math.max(0, goalPlan.availableMonthlySurplus) / maxBar) * 100)
  );

  const barFill =
    goalPlan.verdict === 'realistic'
      ? 'fill-emerald-600'
      : goalPlan.verdict === 'tight'
        ? 'fill-amber-600'
        : goalPlan.verdict === 'stretch'
          ? 'fill-red-600'
          : 'fill-slate-400';

  function renderVerdictMessage(): string {
    if (goalPlan.verdict === 'realistic') {
      return copy.plan.verdictBody.realistic(
        formatINR(goalPlan.bufferAfterGoal, 'whole'),
        formatINR(analysis.totals.monthlySipSavings, 'whole')
      );
    }
    if (goalPlan.verdict === 'tight') {
      return copy.plan.verdictBody.tight(
        formatINR(goalPlan.shortfall, 'whole'),
        formatINR(goalPlan.potentialMonthlyCut, 'whole'),
        formatINR(goalPlan.foodDeliveryHalfSave, 'whole'),
        formatINR(goalPlan.subscriptionsTrimSave, 'whole')
      );
    }
    if (goalPlan.verdict === 'stretch') {
      return copy.plan.verdictBody.stretch(
        formatINR(goalPlan.shortfall, 'whole'),
        formatINR(goalPlan.potentialMonthlyCut, 'whole'),
        goalPlan.potentialMonthlyCut > 0
      );
    }
    return copy.plan.verdictBody.needs_income;
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">{copy.plan.title}</h1>
        <p className="mt-1 text-sm text-slate-600">{copy.plan.subtitle}</p>
      </div>

      <div className="grid items-start gap-8 lg:grid-cols-12">
        {/* Inputs */}
        <section className="space-y-5 rounded-xl border border-slate-200 bg-white p-6 lg:col-span-6">
          <div>
            <p className="text-xs font-medium text-slate-500">{copy.plan.presetsLabel}</p>
            <div className="mt-2 flex flex-wrap gap-2">
              {copy.plan.presets.map((label, idx) => (
                <button
                  key={label}
                  type="button"
                  onClick={() =>
                    onChangeGoal({
                      ...goalInput,
                      goalName: label,
                      goalAmount: PRESET_AMOUNTS[idx] ?? 50000,
                      months: PRESET_MONTHS[idx] ?? 10,
                    })
                  }
                  className="min-h-[36px] rounded-lg border border-slate-200 bg-slate-50 px-3 text-xs font-medium text-slate-700 whitespace-nowrap transition-colors hover:border-teal-700 hover:text-teal-800"
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label htmlFor="goal-name" className="block text-sm font-medium text-slate-800">
              {copy.plan.goalNameLabel}
            </label>
            <input
              id="goal-name"
              type="text"
              value={goalInput.goalName}
              onChange={(e) => onChangeGoal({ ...goalInput, goalName: e.target.value })}
              placeholder={copy.plan.goalNamePlaceholder}
              className="mt-1.5 min-h-[44px] w-full rounded-lg border border-slate-300 bg-white px-3.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-teal-700 focus:outline-none"
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="goal-amount" className="block text-sm font-medium text-slate-800">
                {copy.plan.goalAmountLabel}
              </label>
              <input
                id="goal-amount"
                type="number"
                min={0}
                step={500}
                inputMode="numeric"
                value={goalInput.goalAmount === 0 ? '' : goalInput.goalAmount}
                onChange={(e) => {
                  const val = e.target.value === '' ? 0 : Math.max(0, Number(e.target.value));
                  onChangeGoal({ ...goalInput, goalAmount: Number.isFinite(val) ? val : 0 });
                }}
                className="mt-1.5 min-h-[44px] w-full rounded-lg border border-slate-300 bg-white px-3.5 font-mono text-sm text-slate-900 tabular-nums focus:border-teal-700 focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="goal-months" className="block text-sm font-medium text-slate-800">
                {copy.plan.monthsLabel}
              </label>
              <input
                id="goal-months"
                type="number"
                min={1}
                max={120}
                step={1}
                inputMode="numeric"
                value={goalInput.months}
                onChange={(e) => {
                  const val = Math.max(1, Math.min(120, Math.round(Number(e.target.value) || 1)));
                  onChangeGoal({ ...goalInput, months: val });
                }}
                className="mt-1.5 min-h-[44px] w-full rounded-lg border border-slate-300 bg-white px-3.5 font-mono text-sm text-slate-900 tabular-nums focus:border-teal-700 focus:outline-none"
              />
            </div>
          </div>

          <div className="border-t border-slate-100 pt-4">
            {needsIncome ? (
              <div className="mb-3">
                <p className="text-sm font-medium text-amber-800">
                  {copy.plan.incomeMissingTitle}
                </p>
                <p className="mt-0.5 text-xs text-slate-600">{copy.plan.incomeMissingHint}</p>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => {
                  const next = !showIncomeOverride;
                  setShowIncomeOverride(next);
                  if (!next) {
                    onChangeGoal({ ...goalInput, monthlyIncomeOverride: null });
                  }
                }}
                className="text-sm font-medium text-teal-800 underline decoration-teal-700/40 underline-offset-4 hover:text-teal-900"
              >
                {copy.plan.incomeOverrideToggle}
              </button>
            )}

            {showIncomeOverride ? (
              <div className="mt-3">
                <label
                  htmlFor="income-override"
                  className="block text-sm font-medium text-slate-800"
                >
                  {copy.plan.incomeOverrideLabel}
                </label>
                <input
                  id="income-override"
                  type="number"
                  min={0}
                  step={1000}
                  inputMode="numeric"
                  value={goalInput.monthlyIncomeOverride ?? ''}
                  onChange={(e) => {
                    const raw = e.target.value.trim();
                    if (!raw) {
                      onChangeGoal({ ...goalInput, monthlyIncomeOverride: null });
                      return;
                    }
                    const num = Math.max(0, Number(raw));
                    onChangeGoal({
                      ...goalInput,
                      monthlyIncomeOverride: Number.isFinite(num) ? num : null,
                    });
                  }}
                  placeholder={copy.plan.incomeOverridePlaceholder}
                  className="mt-1.5 min-h-[44px] w-full rounded-lg border border-slate-300 bg-white px-3.5 font-mono text-sm text-slate-900 tabular-nums focus:border-teal-700 focus:outline-none"
                />
              </div>
            ) : null}
          </div>
        </section>

        {/* Live calculated result */}
        <section className="rounded-xl border border-slate-200 bg-white p-6 lg:col-span-6">
          {!hasValidGoal ? (
            <p className="text-sm text-slate-500">{copy.plan.enterValues}</p>
          ) : (
            <div className="space-y-6">
              <div>
                <p className="text-sm text-slate-500">{copy.plan.monthlyNeeded}</p>
                <p className="mt-1.5 font-mono text-4xl font-semibold tracking-tight text-slate-900 tabular-nums">
                  {formatINR(goalPlan.monthlyNeeded, 'whole')}
                  <span className="text-base font-normal text-slate-500">
                    {copy.workspace.perMonth}
                  </span>
                </p>
                {goalPlan.percentOfIncome !== null ? (
                  <p className="mt-1 text-xs text-slate-500 tabular-nums">
                    {copy.plan.ofIncome(formatPercent(goalPlan.percentOfIncome, 1))}
                  </p>
                ) : null}
              </div>

              <div className="border-t border-slate-200 pt-5">
                <VerdictHeader verdict={goalPlan.verdict} copy={copy} />
                <p className="mt-2 text-sm leading-relaxed text-slate-600">
                  {renderVerdictMessage()}
                </p>
              </div>

              {goalPlan.verdict !== 'needs_income' ? (
                <div className="space-y-3 border-t border-slate-100 pt-5 text-sm">
                  <div>
                    <div className="flex justify-between gap-2 text-xs text-slate-600">
                      <span>{copy.plan.monthlyNeeded}</span>
                      <span className="font-mono font-medium text-slate-900 tabular-nums">
                        {formatINR(goalPlan.monthlyNeeded, 'whole')}
                      </span>
                    </div>
                    <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-slate-100">
                      <svg
                        className="block h-full w-full"
                        viewBox="0 0 100 6"
                        preserveAspectRatio="none"
                        aria-hidden="true"
                      >
                        <rect x="0" y="0" width={neededPct} height="6" className="fill-slate-800" />
                      </svg>
                    </div>
                  </div>

                  <div>
                    <div className="flex justify-between gap-2 text-xs text-slate-600">
                      <span>{copy.plan.leftoverCash}</span>
                      <span className="font-mono font-medium text-slate-900 tabular-nums">
                        {formatINR(goalPlan.availableMonthlySurplus, 'whole')}
                      </span>
                    </div>
                    <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-slate-100">
                      <svg
                        className="block h-full w-full"
                        viewBox="0 0 100 6"
                        preserveAspectRatio="none"
                        aria-hidden="true"
                      >
                        <rect x="0" y="0" width={surplusPct} height="6" className={barFill} />
                      </svg>
                    </div>
                  </div>

                  <div className="flex items-center justify-between pt-2 text-sm">
                    <span className="text-slate-600">
                      {goalPlan.verdict === 'realistic'
                        ? copy.plan.afterGoalBuffer
                        : copy.plan.shortfallLabel}
                    </span>
                    <span
                      className={`font-mono font-semibold tabular-nums ${
                        goalPlan.verdict === 'realistic' ? 'text-emerald-700' : 'text-red-700'
                      }`}
                    >
                      {formatINR(
                        goalPlan.verdict === 'realistic'
                          ? goalPlan.bufferAfterGoal
                          : goalPlan.shortfall,
                        'whole'
                      )}
                    </span>
                  </div>
                </div>
              ) : null}

              {(goalPlan.verdict === 'tight' || goalPlan.verdict === 'stretch') &&
              (goalPlan.suggestedMonths !== null || goalPlan.suggestedMonthsWithCuts !== null) ? (
                <div className="space-y-2 border-t border-slate-100 pt-5">
                  {goalPlan.suggestedMonthsWithCuts !== null &&
                  goalPlan.suggestedMonthsWithCuts !== goalPlan.months ? (
                    <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
                      <span className="text-slate-700">
                        {copy.plan.suggestedWithCuts(goalPlan.suggestedMonthsWithCuts)}
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          onChangeGoal({
                            ...goalInput,
                            months: Math.min(120, goalPlan.suggestedMonthsWithCuts!),
                          })
                        }
                        className="min-h-[36px] rounded-lg border border-slate-300 px-3 text-xs font-medium text-slate-800 whitespace-nowrap hover:bg-slate-50"
                      >
                        {copy.plan.useMonths(goalPlan.suggestedMonthsWithCuts)}
                      </button>
                    </div>
                  ) : null}
                  {goalPlan.suggestedMonths !== null &&
                  goalPlan.suggestedMonths !== goalPlan.months &&
                  goalPlan.suggestedMonths !== goalPlan.suggestedMonthsWithCuts ? (
                    <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
                      <span className="text-slate-700">
                        {copy.plan.suggestedTimeline(goalPlan.suggestedMonths)}
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          onChangeGoal({
                            ...goalInput,
                            months: Math.min(120, goalPlan.suggestedMonths!),
                          })
                        }
                        className="min-h-[36px] rounded-lg border border-slate-300 px-3 text-xs font-medium text-slate-800 whitespace-nowrap hover:bg-slate-50"
                      >
                        {copy.plan.useMonths(goalPlan.suggestedMonths)}
                      </button>
                    </div>
                  ) : null}
                </div>
              ) : null}

              <div className="border-t border-slate-100 pt-4">
                <button
                  type="button"
                  onClick={() => onAskCoach(copy.coach.starters[2] ?? copy.plan.askCoachAboutGoal)}
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-teal-700 px-4 text-sm font-medium text-white whitespace-nowrap transition-colors hover:bg-teal-800"
                >
                  {copy.plan.askCoachAboutGoal}
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
