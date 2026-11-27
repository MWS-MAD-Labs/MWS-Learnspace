<script lang="ts">
  import { ReportProgressText } from "#lib/constants/class-report.ts";
  import { SUBJECT_COLORS, monthsOfSeries, type TrendSeries } from "#lib/utils/class-report-progress.ts";
  import { shortMonthLabel } from "#lib/utils/school-date.ts";

  // The mean level of each subject over the months as lines, as the scores of the goals are drawn in the IEP: a month is a place on the way
  // across and a level from 1 to 3 is a height. A subject keeps the colour it was given, whatever else is shown with it.
  let { series, colorOf }: { series: readonly TrendSeries[]; colorOf: (subjectId: string) => number } = $props();

  const HEIGHT = 250;
  const RIGHT = 20;
  const TOP = 14;
  const BOTTOM = 34;
  const LEFT = 40;
  let measured = $state(720);
  const WIDTH = $derived(Math.max(measured, 320));
  const months = $derived(monthsOfSeries(series));
  const levels = [1, 2, 3];
  const x = (month: string) => (months.length <= 1 ? (LEFT + WIDTH - RIGHT) / 2 : LEFT + (months.indexOf(month) * (WIDTH - RIGHT - LEFT)) / (months.length - 1));
  const y = (level: number) => TOP + ((3 - level) * (HEIGHT - TOP - BOTTOM)) / 2;
  const color = (subjectId: string) => SUBJECT_COLORS[colorOf(subjectId) % SUBJECT_COLORS.length]!;
</script>

<figure class="chart" bind:clientWidth={measured}>
  <svg viewBox="0 0 {WIDTH} {HEIGHT}" height={HEIGHT} role="img" aria-label={ReportProgressText.TREND_LABEL} preserveAspectRatio="xMidYMid meet">
    {#each levels as level (level)}
      <line class="grid" x1={LEFT} x2={WIDTH - RIGHT} y1={y(level)} y2={y(level)} />
      <text class="axis" x={LEFT - 8} y={y(level) + 4} text-anchor="end">{level}</text>
    {/each}
    {#each months as month (month)}
      <text class="axis" x={x(month)} y={HEIGHT - 12} text-anchor="middle">{shortMonthLabel(`${month}-01`)}</text>
    {/each}
    {#each series as row, rank (row.subjectId)}
      {@const lift = (rank - (series.length - 1) / 2) * 1.5}
      <polyline class="line" fill="none" stroke={color(row.subjectId)} points={row.points.map((point) => `${x(point.month)},${y(point.average) + lift}`).join(" ")} />
      {#each row.points as point (point.month)}
        <circle class="dot" cx={x(point.month)} cy={y(point.average) + lift} r="4" fill={color(row.subjectId)} role="img" aria-label="{row.name}: {point.average}">
          <title>{row.name}</title>
        </circle>
      {/each}
    {/each}
  </svg>
</figure>

<style lang="scss">
  .chart {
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
  }
</style>
