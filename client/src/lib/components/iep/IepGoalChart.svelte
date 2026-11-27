<script lang="ts">
  import { SCORES, scoreName, weekOfMonth } from "#lib/utils/iep-evidence.ts";
  import { weeksOfGoals } from "#lib/utils/iep-progress.ts";
  import { goalTagLabel } from "#lib/utils/iep.ts";
  import { shortMonthLabel } from "#lib/utils/school-date.ts";
  import type { IepStudentProgress } from "#lib/validation/iep.ts";

  // The scores of the goals over the weeks as lines: a week is a place on the way across, a score from 1 to 5 is a height with its name at the
  // side, and each goal has its own colour. A goal carried from month to month is one line. Without a score in a week the line goes on to the next.
  // `colorOf` gives a goal the same colour whatever else is shown with it.
  let { goals, label, colorOf = (_chain: string) => 0 }: { goals: IepStudentProgress["goals"]; label: string; colorOf?: (chain: string) => number } = $props();

  // The chart is as wide as the card and always as high as this, so many goals or weeks do not make it grow.
  const HEIGHT = 250;
  const RIGHT = 20;
  const TOP = 14;
  const BOTTOM = 34;
  let measured = $state(720);
  const WIDTH = $derived(Math.max(measured, 320));
  // A narrow card gives the names of the scores less room, and shows only their numbers.
  const narrow = $derived(WIDTH < 480);
  const LEFT = $derived(narrow ? 28 : 128);
  // The colours the goals take in turn, from the tokens of the brand; past the last they start again with a dash.
  const COLORS = ["var(--color-primary)", "var(--color-info)", "var(--color-success)", "var(--color-warning)", "var(--color-danger)", "var(--color-text)", "var(--color-text-muted)"];

  const weeks = $derived(weeksOfGoals(goals));
  const levels = SCORES.map((_, index) => index + 1);
  const x = (week: string): number => {
    const at = weeks.indexOf(week);
    return weeks.length <= 1 ? (LEFT + WIDTH - RIGHT) / 2 : LEFT + (at * (WIDTH - RIGHT - LEFT)) / (weeks.length - 1);
  };
  const y = (score: number): number => TOP + ((5 - score) * (HEIGHT - TOP - BOTTOM)) / 4;
  const sameMonth = $derived(new Set(weeks.map((week) => week.slice(0, 7))).size <= 1);
  // A mark under the first week of each month, or under every week when the chart is of one month.
  const ticks = $derived(weeks.filter((week, index) => sameMonth || index === 0 || week.slice(0, 7) !== weeks[index - 1]!.slice(0, 7)));
  const tickLabel = (week: string): string => (sameMonth ? `W${weekOfMonth(week)}` : shortMonthLabel(`${week.slice(0, 7)}-01`));
  const style = (chain: string) => {
    const index = colorOf(chain);
    return { color: COLORS[index % COLORS.length]!, dash: index >= COLORS.length ? "5 3" : undefined };
  };
</script>

<figure class="chart" bind:clientWidth={measured}>
  <svg viewBox="0 0 {WIDTH} {HEIGHT}" height={HEIGHT} role="img" aria-label={label} preserveAspectRatio="xMidYMid meet">
    {#each levels as level (level)}
      <line class="grid" x1={LEFT} x2={WIDTH - RIGHT} y1={y(level)} y2={y(level)} />
      <text class="axis" x={LEFT - 8} y={y(level) + 4} text-anchor="end">{narrow ? level : `${level} ${scoreName(level)}`}</text>
    {/each}
    {#each ticks as week (week)}
      <text class="axis" x={x(week)} y={HEIGHT - 12} text-anchor="middle">{tickLabel(week)}</text>
    {/each}
    {#each goals as goal, rank (goal.chain_id)}
      {@const line = style(goal.chain_id)}
      {@const lift = (rank - (goals.length - 1) / 2) * 1.5}
      <polyline class="line" fill="none" stroke={line.color} stroke-dasharray={line.dash} points={goal.points.map((point) => `${x(point.week_starting)},${y(point.score) + lift}`).join(" ")} />
      {#each goal.points as point (point.week_starting)}
        <circle class="dot" cx={x(point.week_starting)} cy={y(point.score) + lift} r="4" fill={line.color} role="img" aria-label={goalTagLabel(goal.number)}>
          <title>{goalTagLabel(goal.number)}</title>
        </circle>
      {/each}
    {/each}
  </svg>
</figure>

<style lang="scss">
  .chart {
    display: flex;
    flex-direction: column;
    gap: var(--space-3);
    margin: 0;
  }

  svg {
    display: block;
    width: 100%;
  }

  .grid {
    stroke: var(--color-border-subtle);
    stroke-width: 1;
  }

  .axis {
    fill: var(--color-text-muted);
    font-size: 12px;
  }

  .line {
    stroke-width: 2;
    stroke-linejoin: round;
  }

  .dot {
    stroke: var(--color-surface-card);
    stroke-width: 1.5;

    &:focus-visible {
      outline: 2px solid var(--color-text);
      outline-offset: 2px;
    }
  }
</style>
