<script lang="ts">
  import { IepProgressText } from "#lib/constants/copy.ts";
  import { LIMITS } from "#lib/constants/limits.ts";
  import { GOAL_COLORS, goalColor, hasScores, progressSummary, progressWeeks } from "#lib/utils/iep-progress.ts";
  import { labelledIndexes } from "#lib/utils/recap-chart.ts";
  import { shortDateLabel } from "#lib/utils/school-date.ts";
  import type { IepProgress } from "#lib/validation/iep.ts";

  let { goals }: { goals: IepProgress["goals"] } = $props();

  const HEIGHT = 220;
  const LEFT = 28;
  const RIGHT = 12;
  const TOP = 12;
  const BOTTOM = 28;
  const DOT = 4;
  const SCORES = Array.from({ length: LIMITS.IEP_SCORE_MAX - LIMITS.IEP_SCORE_MIN + 1 }, (_, index) => LIMITS.IEP_SCORE_MIN + index);

  let width = $state(0);
  const weeks = $derived(progressWeeks(goals));
  const plotWidth = $derived(Math.max(width - LEFT - RIGHT, 0));
  const plotHeight = HEIGHT - TOP - BOTTOM;
  const x = (week: string) => {
    const index = weeks.indexOf(week);
    return LEFT + (weeks.length <= 1 ? plotWidth / 2 : (index * plotWidth) / (weeks.length - 1));
  };
  const y = (score: number) => TOP + plotHeight * (1 - (score - LIMITS.IEP_SCORE_MIN) / (LIMITS.IEP_SCORE_MAX - LIMITS.IEP_SCORE_MIN));
  const labelled = $derived(labelledIndexes(weeks.length));
</script>

<figure class="chart">
  <figcaption>{IepProgressText.CHART_TITLE}</figcaption>
  {#if hasScores(goals)}
    <div class="box" bind:clientWidth={width}>
      <svg {width} height={HEIGHT} role="img" aria-label={progressSummary(goals)}>
        {#each SCORES as score (score)}
          <line class="grid" x1={LEFT} x2={LEFT + plotWidth} y1={y(score)} y2={y(score)} />
          <text class="axis" x={LEFT - 6} y={y(score)} text-anchor="end" dominant-baseline="middle">{score}</text>
        {/each}
        {#each weeks as week, index (week)}
          {#if labelled.has(index)}
            <text class="axis" x={x(week)} y={HEIGHT - 8} text-anchor="middle">{shortDateLabel(week)}</text>
          {/if}
        {/each}
        {#each goals as goal, index (goal.goal_id)}
          {#if goal.points.length > 1}
            <polyline class="line" style:stroke={goalColor(index)} points={goal.points.map((point) => `${x(point.week_starting)},${y(point.score)}`).join(" ")} />
          {/if}
          {#each goal.points as point (point.week_starting)}
            <circle class="dot" style:fill={goalColor(index)} cx={x(point.week_starting)} cy={y(point.score)} r={DOT}>
              <title>{goal.goal_text}, {shortDateLabel(point.week_starting)}: {IepProgressText.SCORE} {point.score}</title>
            </circle>
          {/each}
        {/each}
      </svg>
    </div>
    <ul class="legend">
      {#each goals as goal, index (goal.goal_id)}
        <li>
          <span class="swatch" style:background={goalColor(index % GOAL_COLORS.length)}></span>
          <span class="name">{goal.goal_text}</span>
          {#if goal.status === "ACHIEVED"}<span class="muted">{IepProgressText.ACHIEVED}</span>{/if}
        </li>
      {/each}
    </ul>
  {:else}
    <p class="muted">{IepProgressText.NO_POINTS}</p>
  {/if}
</figure>

<style lang="scss">
  .chart {
    display: flex;
    flex-direction: column;
    gap: var(--space-3);
    margin: 0;
    padding: var(--space-4);
    border: 1px solid var(--color-border-subtle);
    border-radius: var(--radius-md);
    background: var(--color-surface-card);
  }

  figcaption {
    font-size: var(--text-md);
    font-weight: 600;
  }

  .box {
    width: 100%;
  }

  svg {
    display: block;
  }

  .grid {
    stroke: var(--color-border-subtle);
    stroke-width: 1;
  }

  .axis {
    fill: var(--color-text-muted);
    font-size: var(--text-xs);
  }

  .line {
    fill: none;
    stroke-width: 2;
    stroke-linejoin: round;
    stroke-linecap: round;
  }

  .legend {
    display: flex;
    flex-wrap: wrap;
    gap: var(--space-2) var(--space-4);
    margin: 0;
    padding: 0;
    list-style: none;
    font-size: var(--text-sm);
  }

  .legend li {
    display: inline-flex;
    align-items: center;
    gap: var(--space-2);
    min-width: 0;
  }

  .swatch {
    flex: none;
    width: 0.75rem;
    height: 0.75rem;
    border-radius: 50%;
  }

  .name {
    overflow-wrap: anywhere;
  }

  .muted {
    margin: 0;
    color: var(--color-text-muted);
    font-size: var(--text-sm);
  }
</style>
