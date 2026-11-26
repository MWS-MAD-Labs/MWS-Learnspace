<script lang="ts">
  import { IepMonthSectionText } from "#lib/constants/copy.ts";
  import { IepReportText } from "#lib/constants/copy.ts";
  import { scoreName, weekOfMonth, weekShortLabel } from "#lib/utils/iep-evidence.ts";
  import type { MonthGoalRow } from "#lib/utils/iep-month.ts";
  import { firstPoint, restPoints } from "#lib/utils/points.ts";
  import { PointList } from "#lib/components/ui/index.ts";
  import ClampedText from "./ClampedText.svelte";
  import GoalScore from "./GoalScore.svelte";
  import GoalStatus from "./GoalStatus.svelte";
  import GoalTag from "./GoalTag.svelte";
  import ScoreStrip from "./ScoreStrip.svelte";

  // One goal of the month in one card: what it is and where it stands at the end of the month, how it went week by week, what was done for it, and
  // how it was in the first week and in the last.
  // `by` and `columnOf` are given by a period of months (the mid semester): its score in each month, and the short and long name of a month.
  type Column = { short: string; title: string };
  let { goal, weeks, by, columnOf }: { goal: MonthGoalRow; weeks: readonly string[]; by?: Record<string, number>; columnOf?: (key: string) => Column } = $props();
  const scoreBy = $derived(by ?? goal.byWeek);
  const columnFor = (key: string): Column => columnOf?.(key) ?? { short: `${IepMonthSectionText.WEEK_PREFIX}${weekOfMonth(key)}`, title: weekShortLabel(key) };
</script>

<article class="goal" aria-labelledby="month-goal-{goal.id}">
  <header class="head">
    <div class="who">
      <GoalTag number={goal.number} />
      <GoalStatus label={goal.achieved ? IepReportText.ACHIEVED : IepReportText.ACTIVE} achieved={goal.achieved} />
    </div>
    <div class="month" aria-label={IepMonthSectionText.MONTH_SCORE}>
      <span class="label">{IepMonthSectionText.MONTH_SCORE}</span>
      <GoalScore value={goal.latest.score} />
    </div>
  </header>

  <div class="words">
    <h3 id="month-goal-{goal.id}">{firstPoint(goal.text)}</h3>
    <PointList points={restPoints(goal.text)} />
  </div>

  <div class="trend">
    <ul class="weeks" aria-label={IepReportText.SCORES_BY_WEEK}>
      {#each weeks as week (week)}
        {@const score = scoreBy[week]}
        {@const column = columnFor(week)}
        <li title={score === undefined ? column.title : `${column.title}: ${score} ${scoreName(score)}`}>
          <span class="week">{column.short}</span>
          <span class="score" class:none={score === undefined}>{score ?? IepMonthSectionText.NO_SCORE}</span>
        </li>
      {/each}
    </ul>
    <ScoreStrip scores={goal.scores} />
  </div>

  <dl class="read">
    <div class="wide"><dt>{IepMonthSectionText.STRATEGY}</dt><dd><ClampedText text={goal.latest.strategy_support} /></dd></div>
    <div><dt>{IepMonthSectionText.FIRST_WEEK}</dt><dd><ClampedText text={goal.first.response_outcome} /></dd></div>
    <div><dt>{IepMonthSectionText.LATEST_WEEK}</dt><dd><ClampedText text={goal.latest.response_outcome} /></dd></div>
  </dl>
</article>

<style lang="scss">
  .goal {
    display: flex;
    flex-direction: column;
    gap: var(--space-3);
    padding: var(--space-4);
    border: 1px solid var(--color-border-subtle);
    border-radius: var(--radius-md);
    background: var(--color-surface-card);
    font-size: var(--text-sm);
  }

  .head {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-3);
  }

  .who,
  .month {
    display: flex;
    align-items: center;
    gap: var(--space-3);
  }

  .label {
    color: var(--color-text-muted);
  }

  .words {
    display: flex;
    flex-direction: column;
    gap: var(--space-2);
    padding: var(--space-3) var(--space-4);
    border-inline-start: 4px solid var(--color-primary);
    border-radius: var(--radius-md);
    background: var(--color-primary-soft);
  }

  h3 {
    margin: 0;
    color: var(--color-primary);
    font-size: var(--text-sm);
    font-weight: 600;
  }

  .trend {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-3);
  }

  .weeks {
    display: flex;
    flex-wrap: wrap;
    gap: var(--space-2);
    margin: 0;
    padding: 0;
    list-style: none;

    li {
      display: flex;
      align-items: baseline;
      gap: var(--space-2);
      padding: var(--space-1) var(--space-3);
      border: 1px solid var(--color-border-subtle);
      border-radius: var(--radius-lg);
    }
  }

  .week {
    color: var(--color-text-muted);
    font-size: var(--text-xs);
  }

  .score {
    color: var(--color-primary);
    font-weight: 600;

    &.none {
      color: var(--color-text-muted);
      font-weight: 400;
    }
  }

  .read {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: var(--space-3) var(--space-4);
    margin: 0;

    @include mobile {
      grid-template-columns: minmax(0, 1fr);
    }

    .wide {
      grid-column: 1 / -1;
    }

    dt {
      color: var(--color-text-muted);
      font-weight: 600;
    }

    dd {
      margin: var(--space-1) 0 0;
      color: var(--color-primary);
    }
  }
</style>
