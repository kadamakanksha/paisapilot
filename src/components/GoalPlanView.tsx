import { useMemo, useState, type ComponentType, type FormEvent } from 'react';
import {
  Compass,
  MessageSquare,
  PiggyBank,
  Repeat,
  UtensilsCrossed,
} from 'lucide-react';
import { formatINR } from '@shared/format';
import type { GoalInput, GoalPlanResult, StatementAnalysis } from '@shared/types';
import {
  buildGoalActionCards,
  buildGoalChartSeries,
  computeGoalComfort,
  type GoalActionCard,
} from '@src/lib/goal-plan-helpers';
import type { CopyDictionary } from '@src/lib/i18n';
import { Card, StatNumber, VerdictStepper, type VerdictStepStatus } from './ui';

interface GoalPlanViewProps {
  analysis: StatementAnalysis;
  copy: CopyDictionary;
  goalInput: GoalInput;
  goalPlan: GoalPlanResult;
  onChangeGoal: (next: GoalInput) => void;
  onAskCoach: (question: string) => void;
}

type IconComponent = ComponentType<{ className?: string; 'aria-hidden'?: boolean }>;

const RING_RADIUS = 34;
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS;
const MAX_GOAL_AMOUNT = 100_000_000;
const MIN_MONTHS = 1;
const MAX_MONTHS = 120;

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

  const amountValue =
    draft.key === syncedKey
      ? draft.amount
      : goalInput.goalAmount > 0
        ? String(goalInput.goalAmount)
        : '';
  const monthsValue = draft.key === syncedKey ? draft.months : String(goalInput.months);

  const needsIncome = analysis.totals.monthlyIncome <= 0;
  const [showIncomeOverride, setShowIncomeOverride] = useState(
    needsIncome || goalInput.monthlyIncomeOverride !== null
  );
  const [inputHint, setInputHint] = useState<string | null>(null);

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
    const rawAmountNum = Number(amountValue.replace(/,/g, '').trim());
    const rawMonthsNum = Number(monthsValue.trim());

    let hint: string | null = null;
    let nextAmount = 0;

    if (!amountValue.trim() || !Number.isFinite(rawAmountNum) || rawAmountNum <= 0) {
      nextAmount = 0;
      hint = copy.plan.enterValues;
    } else if (rawAmountNum > MAX_GOAL_AMOUNT) {
      nextAmount = MAX_GOAL_AMOUNT;
      hint = `Adjusted to maximum supported goal (${formatINR(MAX_GOAL_AMOUNT, 'whole')}).`;
    } else {
      nextAmount = Math.round(rawAmountNum);
    }

    let nextMonths = MIN_MONTHS;
    if (!monthsValue.trim() || !Number.isFinite(rawMonthsNum) || rawMonthsNum < MIN_MONTHS) {
      nextMonths = MIN_MONTHS;
      hint = hint ?? `Timeline adjusted to minimum ${MIN_MONTHS} month.`;
    } else if (rawMonthsNum > MAX_MONTHS) {
      nextMonths = MAX_MONTHS;
      hint = hint ?? `Timeline adjusted to maximum ${MAX_MONTHS} months.`;
    } else {
      nextMonths = Math.round(rawMonthsNum);
    }

    setInputHint(hint);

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

  const stepperStatus: VerdictStepStatus =
    comfort.verdict === 'too_tight'
      ? 'tight'
      : comfort.verdict === 'stretch'
        ? 'stretch'
        : 'comfortable';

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
    {
      value: goalPlan.goalAmount / 2,
      label: formatINR(Math.round(goalPlan.goalAmount / 2), 'whole'),
    },
    { value: goalPlan.goalAmount, label: formatINR(goalPlan.goalAmount, 'whole') },
  ];
  const maxYLabelLen = Math.max(...yTicks.map((t) => t.label.length));

  function renderChartSvg(compact: boolean) {
    const width = compact ? 326 : 560;
    const height = compact ? 186 : 216;
    const padLeft = compact
      ? Math.max(46, Math.min(92, Math.round(maxYLabelLen * 7.2 + 14)))
      : Math.max(52, Math.min(98, Math.round(maxYLabelLen * 7.6 + 16)));
    const padRight = compact ? 18 : 22;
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

    const lineCoords = chartSeries.points.map((pt) => ({
      x: toX(pt.month),
      y: toY(pt.amount),
      pt,
    }));
    const polylinePoints = lineCoords
      .map((c) => `${c.x.toFixed(1)},${c.y.toFixed(1)}`)
      .join(' ');
    const areaPoints = `${padLeft},${padTop + plotH} ${polylinePoints} ${toX(lastPoint.month).toFixed(1)},${padTop + plotH}`;

    return (
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className={`h-auto w-full ${compact ? 'block sm:hidden' : 'hidden sm:block'}`}
        aria-hidden="true"
      >
        <defs>
          <linearGradient id={compact ? 'goalAreaM' : 'goalAreaD'} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#1B6970" stopOpacity="0.16" />
            <stop offset="100%" stopColor="#1B6970" stopOpacity="0.01" />
          </linearGradient>
        </defs>

        {yTicks.map((tick, idx) => {
          const y = toY(tick.value);
          return (
            <g key={idx}>
              <line
                x1={padLeft}
                y1={y}
                x2={width - padRight}
                y2={y}
                stroke="#DCE7E7"
                strokeWidth="1"
              />
              <text
                x={padLeft - 8}
                y={y + 4}
                textAnchor="end"
                className="fill-[#526061] text-[12px] tabular-nums"
              >
                {tick.label}
              </text>
            </g>
          );
        })}

        <polygon
          points={areaPoints}
          fill={`url(#${compact ? 'goalAreaM' : 'goalAreaD'})`}
        />

        <polyline
          points={polylinePoints}
          fill="none"
          stroke="#1B6970"
          strokeWidth="2.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />

        {lineCoords.map(({ x, y, pt }) => {
          if (pt.month === lastPoint.month) return null;
          if (!showDots && !tickSet.has(pt.month)) return null;
          return (
            <circle
              key={pt.month}
              cx={x}
              cy={y}
              r={dotR}
              fill="#FFFFFF"
              stroke="#1B6970"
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
            fill="#A8EEF6"
          />
          <circle
            cx={toX(lastPoint.month)}
            cy={toY(lastPoint.amount)}
            r={compact ? 4 : 4.5}
            fill="#1B6970"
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
                isLast ? 'fill-[#1B6970] font-bold' : 'fill-[#526061]'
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
    <div className="overview-screen grid grid-cols-1 gap-6 text-[15px] leading-6 text-[#1E2A2B] lg:grid-cols-12 lg:items-start lg:gap-7">
      {/* Left column */}
      <div className="flex flex-col gap-5 lg:col-span-7">
        {/* Hero Save ₹X per month */}
        <section aria-labelledby="goal-hero-title">
          <article className="flex items-center justify-between gap-4 rounded-[24px] bg-[#1B6970] p-6 text-[#E9FDFF] shadow-[var(--shadow-hero)] sm:p-7">
            <div className="min-w-0">
              <div className="flex items-center gap-2 text-[#A8EEF6]">
                <Compass className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span className="text-xs font-semibold uppercase tracking-wide">
                  Flight plan
                </span>
              </div>
              <h1
                id="goal-hero-title"
                className="mt-2 text-sm font-medium text-[#E9FDFF]/90"
              >
                {copy.goalPlan.monthlySavingLabel}
              </h1>
              <p className="mt-1 text-[40px] leading-[1.08] font-bold tracking-tight text-white sm:text-[46px]">
                {hasValidGoal ? (
                  <StatNumber value={goalPlan.monthlyNeeded} animate />
                ) : (
                  '—'
                )}
              </p>
              <p className="mt-1.5 text-sm leading-snug text-[#E9FDFF]/95">
                {hasValidGoal
                  ? copy.goalPlan.toReachInMonths(goalPlan.months)
                  : copy.plan.enterValues}
              </p>
            </div>

            <div
              className="relative h-[88px] w-[88px] shrink-0"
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
                  stroke="rgba(255,255,255,0.2)"
                  strokeWidth="7"
                />
                {comfort.comfortPct !== null && ringPct > 0 ? (
                  <circle
                    cx="44"
                    cy="44"
                    r={RING_RADIUS}
                    fill="none"
                    stroke="#A8EEF6"
                    strokeWidth="7"
                    strokeLinecap="round"
                    strokeDasharray={RING_CIRCUMFERENCE}
                    strokeDashoffset={ringOffset}
                    transform="rotate(-90 44 44)"
                    style={{ transition: 'stroke-dashoffset 700ms cubic-bezier(0.22, 1, 0.36, 1)' }}
                  />
                ) : null}
              </svg>
              <span className="absolute inset-0 flex items-center justify-center text-base font-bold text-white tabular-nums">
                {comfort.comfortPct !== null ? `${comfort.comfortPct}%` : '—'}
              </span>
            </div>
          </article>
        </section>

        {/* VerdictStepper */}
        <VerdictStepper
          status={stepperStatus}
          labels={{
            comfortable: copy.goalPlan.steps.comfortable,
            stretch: copy.goalPlan.steps.stretch,
            tight: copy.goalPlan.steps.too_tight,
          }}
          explanation={renderExplanation()}
        />

        {/* Goal inputs */}
        <Card padding="md">
          <form onSubmit={handleSubmit} className="flex flex-col gap-4">
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,0.75fr)_auto] sm:items-end">
              <div className="min-w-0">
                <label
                  htmlFor="goal-amount"
                  className="block text-xs font-semibold uppercase tracking-wide text-[#526061]"
                >
                  {copy.goalPlan.goalAmountShort}
                </label>
                <div className="relative mt-1.5">
                  <span
                    className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-sm font-semibold text-[#526061]"
                    aria-hidden="true"
                  >
                    ₹
                  </span>
                  <input
                    id="goal-amount"
                    type="number"
                    min={0}
                    max={MAX_GOAL_AMOUNT}
                    step={1}
                    inputMode="numeric"
                    value={amountValue}
                    onChange={(e) => {
                      if (inputHint) setInputHint(null);
                      setDraft({
                        key: syncedKey,
                        amount: e.target.value,
                        months: monthsValue,
                      });
                    }}
                    className="min-h-[46px] w-full rounded-2xl border border-[#DCE7E7] bg-[#F6FAFA] pr-3 pl-8 text-base font-semibold text-[#1E2A2B] tabular-nums transition-colors focus:border-[#1B6970] focus:bg-[#FFFFFF] focus:outline-none focus:ring-2 focus:ring-[#A8EEF6]"
                  />
                </div>
              </div>

              <div className="min-w-0">
                <label
                  htmlFor="goal-months"
                  className="block text-xs font-semibold uppercase tracking-wide text-[#526061]"
                >
                  {copy.goalPlan.monthsShort}
                </label>
                <input
                  id="goal-months"
                  type="number"
                  min={MIN_MONTHS}
                  max={MAX_MONTHS}
                  step={1}
                  inputMode="numeric"
                  value={monthsValue}
                  onChange={(e) => {
                    if (inputHint) setInputHint(null);
                    setDraft({
                      key: syncedKey,
                      amount: amountValue,
                      months: e.target.value,
                    });
                  }}
                  className="mt-1.5 min-h-[46px] w-full rounded-2xl border border-[#DCE7E7] bg-[#F6FAFA] px-3.5 text-base font-semibold text-[#1E2A2B] tabular-nums transition-colors focus:border-[#1B6970] focus:bg-[#FFFFFF] focus:outline-none focus:ring-2 focus:ring-[#A8EEF6]"
                />
              </div>

              <button
                type="submit"
                className={`col-span-2 inline-flex min-h-[46px] items-center justify-center rounded-full px-6 text-sm font-semibold whitespace-nowrap transition-colors sm:col-span-1 ${
                  isDirty
                    ? 'bg-[#1B6970] text-white hover:bg-[#15555B]'
                    : 'border border-[#B8CECF] bg-[#EEF6F6] text-[#1B6970] hover:bg-[#E8F3F4]'
                }`}
              >
                {copy.goalPlan.planMyGoal}
              </button>
            </div>

            {inputHint ? (
              <p
                role="status"
                aria-live="polite"
                className="rounded-xl border border-[#F2C7B3] bg-[#FFF6F2] px-3.5 py-2 text-xs font-medium text-[#9B4500]"
              >
                {inputHint}
              </p>
            ) : null}

            {needsIncome || showIncomeOverride ? (
              <div className="border-t border-[#DCE7E7] pt-3.5">
                <label
                  htmlFor="income-override"
                  className="block text-xs font-semibold text-[#526061]"
                >
                  {copy.plan.incomeOverrideLabel}
                </label>
                <div className="mt-1.5 flex flex-wrap items-center gap-3">
                  <input
                    id="income-override"
                    type="number"
                    min={0}
                    max={MAX_GOAL_AMOUNT}
                    step={1000}
                    inputMode="numeric"
                    value={goalInput.monthlyIncomeOverride ?? ''}
                    onChange={(e) => {
                      const raw = e.target.value.trim();
                      if (!raw) {
                        onChangeGoal({ ...goalInput, monthlyIncomeOverride: null });
                        return;
                      }
                      const num = Math.max(0, Math.min(MAX_GOAL_AMOUNT, Number(raw)));
                      onChangeGoal({
                        ...goalInput,
                        monthlyIncomeOverride: Number.isFinite(num) ? Math.round(num) : null,
                      });
                    }}
                    placeholder={copy.plan.incomeOverridePlaceholder}
                    className="min-h-[44px] w-full max-w-[220px] rounded-2xl border border-[#DCE7E7] bg-[#F6FAFA] px-3.5 text-base font-semibold text-[#1E2A2B] tabular-nums focus:border-[#1B6970] focus:bg-[#FFFFFF] focus:outline-none focus:ring-2 focus:ring-[#A8EEF6] sm:text-sm"
                  />
                  {!needsIncome ? (
                    <button
                      type="button"
                      onClick={() => {
                        setShowIncomeOverride(false);
                        onChangeGoal({ ...goalInput, monthlyIncomeOverride: null });
                      }}
                      className="text-xs font-semibold text-[#526061] underline underline-offset-4 hover:text-[#1E2A2B]"
                    >
                      {copy.errors.dismiss}
                    </button>
                  ) : null}
                </div>
              </div>
            ) : null}
          </form>
        </Card>

        {/* Smooth SVG progress area chart */}
        <Card padding="lg">
          <div className="flex items-start justify-between gap-2.5 sm:items-center">
            <h2 className="min-w-0 text-base font-bold text-[#1E2A2B] sm:text-lg">
              {copy.goalPlan.chartTitle}
            </h2>
            {hasValidGoal ? (
              <span className="inline-flex shrink-0 items-center rounded-full bg-[#A8EEF6] px-3 py-1 text-xs font-semibold text-[#002022] tabular-nums whitespace-nowrap">
                {copy.goalPlan.goalPill(formatINR(goalPlan.goalAmount, 'whole'))}
              </span>
            ) : null}
          </div>

          {!hasValidGoal ? (
            <p className="mt-4 text-sm text-[#526061]">{copy.plan.enterValues}</p>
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
        </Card>
      </div>

      {/* Right column: action cards + Ask Coach */}
      <div className="flex flex-col gap-5 lg:col-span-5">
        {actionCards.length > 0 ? (
          <section aria-labelledby="goal-actions-heading" className="flex flex-col gap-3">
            <h2
              id="goal-actions-heading"
              className="text-lg font-bold text-[#1E2A2B]"
            >
              {copy.goalPlan.howToGetThere}
            </h2>

            <ul className="flex flex-col gap-3">
              {actionCards.map((card) => {
                const { icon: Icon, description } = getActionCardView(card, copy);
                return (
                  <li key={card.id}>
                    <Card variant="muted" padding="md">
                      <div className="flex items-center gap-4">
                        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#FFFFFF] text-[#1B6970] shadow-xs">
                          <Icon className="h-5 w-5" aria-hidden={true} />
                        </div>
                        <div className="min-w-0">
                          <p className="text-sm font-bold text-[#1B6970] tabular-nums">
                            {copy.goalPlan.perMonthBadge(formatINR(card.monthlyAmount, 'whole'))}
                          </p>
                          <p className="mt-0.5 text-sm leading-snug text-[#1E2A2B]">
                            {description}
                          </p>
                        </div>
                      </div>
                    </Card>
                  </li>
                );
              })}
            </ul>
          </section>
        ) : null}

        <button
          type="button"
          onClick={() => onAskCoach(copy.coach.starters[2] ?? copy.plan.askCoachAboutGoal)}
          className="inline-flex min-h-[54px] w-full items-center justify-center gap-2.5 rounded-full bg-[#1B6970] px-6 py-3.5 text-[15px] font-semibold text-white shadow-[var(--shadow-card)] transition-all duration-200 hover:bg-[#15555B] active:bg-[#0F4045]"
        >
          <MessageSquare className="h-5 w-5 shrink-0" aria-hidden="true" />
          <span>{copy.goalPlan.askCoach}</span>
        </button>
      </div>
    </div>
  );
}
