import { useMemo, useState, type ComponentType, type FormEvent } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  MessageSquare,
  PiggyBank,
  Repeat,
  UtensilsCrossed,
  Zap,
} from 'lucide-react';
import { formatINR } from '@shared/format';
import type { GoalInput, GoalPlanResult, StatementAnalysis } from '@shared/types';
import {
  buildGoalActionCards,
  buildGoalChartSeries,
  computeGoalComfort,
  type GoalActionCard,
  type GoalComfortVerdict,
} from '@src/lib/goal-plan-helpers';
import type { CopyDictionary } from '@src/lib/i18n';

interface GoalPlanViewProps {
  analysis: StatementAnalysis;
  copy: CopyDictionary;
  goalInput: GoalInput;
  goalPlan: GoalPlanResult;
  onChangeGoal: (next: GoalInput) => void;
  onAskCoach: (question: string) => void;
}

type IconComponent = ComponentType<{ className?: string; 'aria-hidden'?: boolean }>;

const VERDICT_STEPS: ReadonlyArray<{ id: GoalComfortVerdict; icon: IconComponent }> = [
  { id: 'comfortable', icon: CheckCircle2 },
  { id: 'stretch', icon: Zap },
  { id: 'too_tight', icon: AlertTriangle },
];

const RING_RADIUS = 34;
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS;

function getActionCardView(
  card: GoalActionCard,
  copy: CopyDictionary
): { icon: IconComponent; description: string } {
  if (card.kind === 'food_delivery') {
    return {
      icon: UtensilsCrossed,
      description: copy.goalPlan.cardFoodDesc(formatINR(card.monthlyTotal, 'whole'), card.count),
    };
  }
  if (card.kind === 'subscriptions') {
    return {
      icon: Repeat,
      description: copy.goalPlan.cardSubDesc(card.serviceCount),
    };
  }
  return {
    icon: PiggyBank,
    description: copy.goalPlan.cardLeftoverDesc(card.hasSips),
  };
}

export function GoalPlanView({
  analysis,
  copy,
  goalInput,
  goalPlan,
  onChangeGoal,
  onAskCoach,
}: GoalPlanViewProps) {
  const syncedKey = `${goalInput.goalAmount}|${goalInput.months}`;
  const [draft, setDraft] = useState<{ key: string; amount: string; months: string }>(() => ({
    key: syncedKey,
    amount: goalInput.goalAmount > 0 ? String(goalInput.goalAmount) : '',
    months: String(goalInput.months),
  }));

  const amountValue = draft.key === syncedKey ? draft.amount : goalInput.goalAmount > 0 ? String(goalInput.goalAmount) : '';
  const monthsValue = draft.key === syncedKey ? draft.months : String(goalInput.months);

  const needsIncome = analysis.totals.monthlyIncome <= 0;
  const [showIncomeOverride, setShowIncomeOverride] = useState(
    needsIncome || goalInput.monthlyIncomeOverride !== null
  );

  const hasValidGoal = goalPlan.goalAmount > 0 && goalPlan.months >= 1;

  const comfort = useMemo(
    () => computeGoalComfort(analysis, goalPlan),
    [analysis, goalPlan]
  );

  const chartSeries = useMemo(
    () => buildGoalChartSeries(goalPlan.goalAmount, goalPlan.months, goalPlan.monthlyNeeded),
    [goalPlan.goalAmount, goalPlan.months, goalPlan.monthlyNeeded]
  );

  const actionCards = useMemo(
    () => buildGoalActionCards(analysis, goalPlan),
    [analysis, goalPlan]
  );

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    const cleanedAmount = amountValue.replace(/[^0-9.]/g, '').trim();
    const parsedAmount = cleanedAmount === '' ? 0 : Math.max(0, Math.round(Number(cleanedAmount)));
    const nextAmount = Number.isFinite(parsedAmount) ? parsedAmount : 0;

    const cleanedMonths = monthsValue.replace(/[^0-9]/g, '').trim();
    const parsedMonths = cleanedMonths === '' ? 1 : Math.round(Number(cleanedMonths));
    const nextMonths = Math.max(1, Math.min(120, Number.isFinite(parsedMonths) ? parsedMonths : 1));

    const nextKey = `${nextAmount}|${nextMonths}`;
    setDraft({
      key: nextKey,
      amount: nextAmount > 0 ? String(nextAmount) : '',
      months: String(nextMonths),
    });

    onChangeGoal({
      ...goalInput,
      goalAmount: nextAmount,
      months: nextMonths,
    });
  }

  function renderExplanation(): string {
    if (!hasValidGoal || comfort.verdict === null) {
      return copy.plan.enterValues;
    }
    const savingsText = formatINR(comfort.avgMonthlySavings, 'whole');
    if (comfort.verdict === 'comfortable') {
      return copy.goalPlan.explanation.comfortable(savingsText, formatINR(comfort.buffer, 'whole'));
    }
    if (comfort.verdict === 'stretch') {
      if (comfort.shortfall === 0 && comfort.ratio !== null) {
        return copy.goalPlan.explanation.stretchTightBuffer(
          savingsText,
          Math.round(comfort.ratio * 100),
          formatINR(comfort.buffer, 'whole')
        );
      }
      return copy.goalPlan.explanation.stretchShortfall(
        formatINR(comfort.shortfall, 'whole'),
        savingsText
      );
    }
    if (goalPlan.effectiveMonthlyIncome <= 0) {
      return copy.goalPlan.explanation.tooTightNeedsIncome;
    }
    if (comfort.avgMonthlySavings <= 0) {
      return copy.goalPlan.explanation.tooTightNoSavings(
        formatINR(Math.abs(comfort.avgMonthlySavings), 'whole')
      );
    }
    return copy.goalPlan.explanation.tooTightShortfall(
      formatINR(comfort.shortfall, 'whole'),
      savingsText
    );
  }

  const ringPct = comfort.comfortPct ?? 0;
  const ringOffset = RING_CIRCUMFERENCE * (1 - ringPct / 100);
  const ringAria =
    comfort.comfortPct !== null
      ? copy.goalPlan.ringAriaLabel(comfort.comfortPct)
      : copy.goalPlan.ringEmptyAriaLabel;

  const isDirty =
    amountValue !== (goalInput.goalAmount > 0 ? String(goalInput.goalAmount) : '') ||
    monthsValue !== String(goalInput.months);

  const safeMonths = Math.max(1, goalPlan.months);
  const safeGoal = Math.max(1, goalPlan.goalAmount);
  const lastPoint = chartSeries.points[chartSeries.points.length - 1]!;

  const yTicks = [
    { value: 0, label: formatINR(0, 'whole') },
    { value: goalPlan.goalAmount / 2, label: formatINR(Math.round(goalPlan.goalAmount / 2), 'whole') },
    { value: goalPlan.goalAmount, label: formatINR(goalPlan.goalAmount, 'whole') },
  ];
  const maxYLabelLen = Math.max(...yTicks.map((t) => t.label.length));

  function renderChartSvg(compact: boolean) {
    const width = compact ? 326 : 560;
    const height = compact ? 186 : 212;
    const padLeft = compact
      ? Math.max(46, Math.min(92, Math.round(maxYLabelLen * 7.2 + 14)))
      : Math.max(52, Math.min(98, Math.round(maxYLabelLen * 7.6 + 16)));
    const padRight = compact ? 18 : 20;
    const padTop = compact ? 16 : 18;
    const padBottom = compact ? 26 : 28;
    const plotW = width - padLeft - padRight;
    const plotH = height - padTop - padBottom;

    const toX = (m: number) => padLeft + (m / safeMonths) * plotW;
    const toY = (val: number) =>
      padTop + plotH - (Math.min(safeGoal, Math.max(0, val)) / safeGoal) * plotH;

    const ticks = compact ? chartSeries.mobileTicks : chartSeries.desktopTicks;
    const tickSet = new Set(ticks);
    const showDots = safeMonths <= (compact ? 14 : 20);
    const dotR = compact ? 3 : 3.5;

    const polylinePoints = chartSeries.points
      .map((pt) => `${toX(pt.month).toFixed(1)},${toY(pt.amount).toFixed(1)}`)
      .join(' ');

    return (
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className={`h-auto w-full ${compact ? 'block sm:hidden' : 'hidden sm:block'}`}
        aria-hidden="true"
      >
        {yTicks.map((tick, idx) => {
          const y = toY(tick.value);
          return (
            <g key={idx}>
              <line
                x1={padLeft}
                y1={y}
                x2={width - padRight}
                y2={y}
                className="stroke-[#E1EAEB]"
                strokeWidth="1"
              />
              <text
                x={padLeft - 8}
                y={y + 4}
                textAnchor="end"
                className="fill-[#566162] text-[12px] tabular-nums"
              >
                {tick.label}
              </text>
            </g>
          );
        })}

        <polyline
          points={polylinePoints}
          fill="none"
          className="stroke-[#1B6970]"
          strokeWidth="2.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />

        {chartSeries.points.map((pt) => {
          if (pt.month === lastPoint.month) return null;
          if (!showDots && !tickSet.has(pt.month)) return null;
          return (
            <circle
              key={pt.month}
              cx={toX(pt.month)}
              cy={toY(pt.amount)}
              r={dotR}
              className="fill-white stroke-[#1B6970]"
              strokeWidth="2"
            >
              <title>{`${copy.goalPlan.monthTick(pt.month)}: ${formatINR(pt.amount, 'whole')}`}</title>
            </circle>
          );
        })}

        <g>
          <circle
            cx={toX(lastPoint.month)}
            cy={toY(lastPoint.amount)}
            r={compact ? 7 : 8}
            className="fill-[#A8EEF6]"
          />
          <circle
            cx={toX(lastPoint.month)}
            cy={toY(lastPoint.amount)}
            r={compact ? 4 : 4.5}
            className="fill-[#1B6970]"
          />
          <title>{`${copy.goalPlan.monthTick(lastPoint.month)}: ${formatINR(lastPoint.amount, 'whole')}`}</title>
        </g>

        {ticks.map((m) => {
          const isLast = m === lastPoint.month;
          return (
            <text
              key={m}
              x={toX(m)}
              y={height - 6}
              textAnchor="middle"
              className={`text-[12px] tabular-nums ${
                isLast ? 'fill-[#005B62] font-semibold' : 'fill-[#566162]'
              }`}
            >
              {copy.goalPlan.monthTick(m)}
            </text>
          );
        })}
      </svg>
    );
  }

  return (
    <div className="overview-screen grid grid-cols-1 gap-6 text-[15px] leading-6 text-[#2A3435] lg:grid-cols-12 lg:items-start lg:gap-8">
      {/* Left column on desktop (first 4 blocks on mobile) */}
      <div className="flex flex-col gap-5 lg:col-span-7">
        {/* 1. Teal hero card */}
        <section aria-labelledby="goal-hero-title">
          <article className="flex items-center justify-between gap-4 rounded-[20px] bg-[#1B6970] p-5 text-[#E9FDFF] sm:p-6 lg:p-7">
            <div className="min-w-0">
              <h1
                id="goal-hero-title"
                className="text-[15px] font-medium text-[#E9FDFF]/90 sm:text-[16px]"
              >
                {copy.goalPlan.monthlySavingLabel}
              </h1>
              <p className="mt-1 text-[34px] leading-tight font-bold tracking-tight text-white tabular-nums sm:text-[42px]">
                {hasValidGoal ? formatINR(goalPlan.monthlyNeeded, 'whole') : '—'}
              </p>
              <p className="mt-1 text-[15px] leading-snug text-[#E9FDFF]">
                {hasValidGoal
                  ? copy.goalPlan.toReachInMonths(goalPlan.months)
                  : copy.plan.enterValues}
              </p>
            </div>

            <div
              className="relative h-[80px] w-[80px] shrink-0 sm:h-[88px] sm:w-[88px]"
              role="img"
              aria-label={ringAria}
              title={ringAria}
            >
              <svg viewBox="0 0 88 88" className="block h-full w-full" aria-hidden="true">
                <circle
                  cx="44"
                  cy="44"
                  r={RING_RADIUS}
                  fill="none"
                  className="stroke-[#E9FDFF]/25"
                  strokeWidth="7"
                />
                {comfort.comfortPct !== null && ringPct > 0 ? (
                  <circle
                    cx="44"
                    cy="44"
                    r={RING_RADIUS}
                    fill="none"
                    className="stroke-[#A8EEF6]"
                    strokeWidth="7"
                    strokeLinecap="round"
                    strokeDasharray={RING_CIRCUMFERENCE}
                    strokeDashoffset={ringOffset}
                    transform="rotate(-90 44 44)"
                  />
                ) : null}
              </svg>
              <span className="absolute inset-0 flex items-center justify-center text-[16px] font-bold text-white tabular-nums sm:text-[18px]">
                {comfort.comfortPct !== null ? `${comfort.comfortPct}%` : '—'}
              </span>
            </div>
          </article>
        </section>

        {/* 2. 3-step verdict */}
        <section
          aria-label={copy.goalPlan.verdictAriaLabel}
          className="rounded-[16px] bg-[#EEF5F5] p-4 sm:p-5"
        >
          <div role="list" className="grid grid-cols-3 gap-2.5 sm:gap-3">
            {VERDICT_STEPS.map((step) => {
              const Icon = step.icon;
              const isActive = comfort.verdict === step.id;
              const activeClass =
                step.id === 'too_tight'
                  ? 'border-[#9B4500] bg-[#FFDBCA] text-[#331200] font-semibold'
                  : 'border-[#1B6970] bg-[#A8EEF6] text-[#005B62] font-semibold';
              const inactiveClass = 'border-[#A9B4B5]/45 bg-white text-[#566162] font-medium';

              return (
                <div
                  key={step.id}
                  role="listitem"
                  aria-current={isActive ? 'step' : undefined}
                  className={`flex min-w-0 flex-col items-center justify-center gap-1 rounded-[12px] border px-2 py-2.5 text-center text-[13px] leading-tight transition-colors sm:flex-row sm:gap-1.5 sm:px-3 sm:py-2.5 sm:text-[15px] ${
                    isActive ? activeClass : inactiveClass
                  }`}
                >
                  <Icon className="h-4 w-4 shrink-0" aria-hidden={true} />
                  <span className="truncate max-w-full">{copy.goalPlan.steps[step.id]}</span>
                </div>
              );
            })}
          </div>
          <p className="mt-3.5 text-[15px] leading-6 text-[#2A3435] tabular-nums">
            {renderExplanation()}
          </p>
        </section>

        {/* 3. Goal amount & months form */}
        <section className="rounded-[16px] border border-[#A9B4B5] bg-white p-4 sm:p-5">
          <form onSubmit={handleSubmit} className="flex flex-col gap-3.5">
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,0.75fr)_auto] sm:items-end sm:gap-3.5">
              <div className="min-w-0">
                <label
                  htmlFor="goal-amount"
                  className="block text-[15px] font-semibold text-[#2A3435]"
                >
                  {copy.goalPlan.goalAmountShort}
                </label>
                <div className="relative mt-1.5">
                  <span
                    className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-[15px] font-medium text-[#566162]"
                    aria-hidden="true"
                  >
                    ₹
                  </span>
                  <input
                    id="goal-amount"
                    type="number"
                    min={0}
                    step={1}
                    inputMode="numeric"
                    value={amountValue}
                    onChange={(e) =>
                      setDraft({
                        key: syncedKey,
                        amount: e.target.value,
                        months: monthsValue,
                      })
                    }
                    className="min-h-[46px] w-full rounded-[12px] border border-[#A9B4B5]/70 bg-[#EEF5F5] pr-3 pl-8 text-[15px] font-medium text-[#2A3435] tabular-nums focus:border-[#1B6970] focus:bg-white focus:outline-none"
                  />
                </div>
              </div>

              <div className="min-w-0">
                <label
                  htmlFor="goal-months"
                  className="block text-[15px] font-semibold text-[#2A3435]"
                >
                  {copy.goalPlan.monthsShort}
                </label>
                <input
                  id="goal-months"
                  type="number"
                  min={1}
                  max={120}
                  step={1}
                  inputMode="numeric"
                  value={monthsValue}
                  onChange={(e) =>
                    setDraft({
                      key: syncedKey,
                      amount: amountValue,
                      months: e.target.value,
                    })
                  }
                  className="mt-1.5 min-h-[46px] w-full rounded-[12px] border border-[#A9B4B5]/70 bg-[#EEF5F5] px-3.5 text-[15px] font-medium text-[#2A3435] tabular-nums focus:border-[#1B6970] focus:bg-white focus:outline-none"
                />
              </div>

              <button
                type="submit"
                className={`col-span-2 inline-flex min-h-[46px] items-center justify-center rounded-full border border-[#1B6970] px-6 text-[15px] font-semibold whitespace-nowrap transition-colors sm:col-span-1 ${
                  isDirty
                    ? 'bg-[#A8EEF6] text-[#005B62] hover:bg-[#94e5ef]'
                    : 'bg-[#EEF5F5] text-[#1B6970] hover:bg-[#E1EAEB]'
                }`}
              >
                {copy.goalPlan.planMyGoal}
              </button>
            </div>

            {needsIncome || showIncomeOverride ? (
              <div className="border-t border-[#E1EAEB] pt-3">
                <label
                  htmlFor="income-override"
                  className="block text-[15px] font-medium text-[#2A3435]"
                >
                  {copy.plan.incomeOverrideLabel}
                </label>
                <div className="mt-1.5 flex flex-wrap items-center gap-3">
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
                    className="min-h-[44px] w-full max-w-[220px] rounded-[12px] border border-[#A9B4B5]/70 bg-[#EEF5F5] px-3.5 text-[15px] font-medium text-[#2A3435] tabular-nums focus:border-[#1B6970] focus:bg-white focus:outline-none"
                  />
                  {!needsIncome ? (
                    <button
                      type="button"
                      onClick={() => {
                        setShowIncomeOverride(false);
                        onChangeGoal({ ...goalInput, monthlyIncomeOverride: null });
                      }}
                      className="text-[15px] font-medium text-[#566162] underline underline-offset-4 hover:text-[#2A3435]"
                    >
                      {copy.errors.dismiss}
                    </button>
                  ) : null}
                </div>
              </div>
            ) : null}
          </form>
        </section>

        {/* 4. Month-by-month cumulative savings chart */}
        <section
          aria-labelledby="goal-chart-heading"
          className="rounded-[16px] border border-[#A9B4B5] bg-white p-4 sm:p-6"
        >
          <div className="flex items-start justify-between gap-2.5 sm:items-center">
            <h2
              id="goal-chart-heading"
              className="min-w-0 text-[16px] leading-snug font-semibold text-[#2A3435] sm:text-[18px]"
            >
              {copy.goalPlan.chartTitle}
            </h2>
            {hasValidGoal ? (
              <span className="inline-flex shrink-0 items-center rounded-full bg-[#A8EEF6] px-3 py-1 text-[13px] font-semibold text-[#005B62] tabular-nums whitespace-nowrap">
                {copy.goalPlan.goalPill(formatINR(goalPlan.goalAmount, 'whole'))}
              </span>
            ) : null}
          </div>

          {!hasValidGoal ? (
            <p className="mt-4 text-[15px] text-[#566162]">{copy.plan.enterValues}</p>
          ) : (
            <div
              className="mt-4"
              role="img"
              aria-label={copy.goalPlan.chartAriaLabel(
                formatINR(goalPlan.goalAmount, 'whole'),
                goalPlan.months
              )}
            >
              {renderChartSvg(false)}
              {renderChartSvg(true)}
            </div>
          )}
        </section>
      </div>

      {/* Right column on desktop (bottom stack on mobile) */}
      <div className="flex flex-col gap-5 lg:col-span-5">
        {actionCards.length > 0 ? (
          <section aria-labelledby="goal-actions-heading" className="flex flex-col gap-3">
            <h2
              id="goal-actions-heading"
              className="text-[18px] font-semibold text-[#2A3435] sm:text-[20px]"
            >
              {copy.goalPlan.howToGetThere}
            </h2>

            <ul className="flex flex-col gap-3">
              {actionCards.map((card) => {
                const { icon: Icon, description } = getActionCardView(card, copy);
                return (
                  <li key={card.id}>
                    <article className="flex items-center gap-4 rounded-[16px] bg-[#EEF5F5] p-4 sm:p-5">
                      <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[12px] border border-[#A9B4B5]/40 bg-white text-[#1B6970]">
                        <Icon className="h-5 w-5" aria-hidden={true} />
                      </div>
                      <div className="min-w-0">
                        <p className="text-[16px] font-bold text-[#1B6970] tabular-nums">
                          {copy.goalPlan.perMonthBadge(formatINR(card.monthlyAmount, 'whole'))}
                        </p>
                        <p className="mt-0.5 text-[15px] leading-snug text-[#2A3435]">
                          {description}
                        </p>
                      </div>
                    </article>
                  </li>
                );
              })}
            </ul>
          </section>
        ) : null}

        <button
          type="button"
          onClick={() => onAskCoach(copy.coach.starters[2] ?? copy.plan.askCoachAboutGoal)}
          className="inline-flex min-h-[56px] w-full items-center justify-center gap-2.5 rounded-full bg-[#1B6970] px-6 py-4 text-[16px] font-semibold text-[#E9FDFF] transition-colors hover:bg-[#155359] active:scale-[0.99]"
        >
          <MessageSquare className="h-5 w-5 shrink-0" aria-hidden="true" />
          <span>{copy.goalPlan.askCoach}</span>
        </button>
      </div>
    </div>
  );
}
