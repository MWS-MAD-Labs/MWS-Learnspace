<script lang="ts">
  import { InterventionDetailText } from "#lib/constants/copy.ts";
  import type { ChartData } from "#lib/utils/mtss-chart.ts";
  import { shortDateLabel } from "#lib/utils/school-date.ts";

  let { data, summary, start, review }: { data: ChartData; summary: string; start: string; review: string } = $props();

  const HEIGHT = 220;
  const LEFT = 64;
  const RIGHT = 16;
  const TOP = 12;
  const BOTTOM = 28;

  let width = $state(0);
  const plotWidth = $derived(Math.max(width - LEFT - RIGHT, 0));
  const plotHeight = HEIGHT - TOP - BOTTOM;
  const px = (x: number) => LEFT + x * plotWidth;
  const py = (y: number) => TOP + plotHeight * (1 - y);
  const line = $derived(data.points.map((point) => `${px(point.x)},${py(point.y)}`).join(" "));
</script>

<figure class="chart">
  <div class="box" bind:clientWidth={width}>
    <svg {width} height={HEIGHT} role="img" aria-label={summary}>
      {#each data.ticks as tick (tick.y)}
        <line class="grid" x1={LEFT} x2={LEFT + plotWidth} y1={py(tick.y)} y2={py(tick.y)} />
        <text class="axis" x={LEFT - 8} y={py(tick.y)} text-anchor="end" dominant-baseline="middle">{tick.label}</text>
      {/each}
      {#if data.target !== null}
        <line class="target" x1={LEFT} x2={LEFT + plotWidth} y1={py(data.target)} y2={py(data.target)} />
        <text class="label" x={LEFT + plotWidth} y={py(data.target) - 6} text-anchor="end">{InterventionDetailText.CHART_TARGET}</text>
      {/if}
      {#if data.baseline}
        <circle class="baseline" cx={px(data.baseline.x)} cy={py(data.baseline.y)} r="5" />
        <text class="label" x={px(data.baseline.x) + 10} y={py(data.baseline.y) - 8}>{InterventionDetailText.CHART_BASELINE}</text>
      {/if}
      {#if data.points.length > 1}
        <polyline class="path" points={line} />
      {/if}
      {#each data.points as point (point.date)}
        <circle class="point" cx={px(point.x)} cy={py(point.y)} r="4"><title>{shortDateLabel(point.date)}</title></circle>
      {/each}
      <text class="axis" x={LEFT} y={HEIGHT - 8}>{shortDateLabel(start)}</text>
      <text class="axis" x={LEFT + plotWidth} y={HEIGHT - 8} text-anchor="end">{shortDateLabel(review)}</text>
    </svg>
  </div>
</figure>

<style lang="scss">
  .chart {
    margin: 0;
  }

  .box {
    width: 100%;
  }

  svg {
    display: block;
    max-width: 100%;
  }

  .grid {
    stroke: var(--color-border-subtle);
  }

  .axis,
  .label {
    fill: var(--color-text-muted);
    font-size: var(--text-xs);
  }

  .target {
    stroke: var(--color-success);
    stroke-dasharray: 6 4;
  }

  .path {
    fill: none;
    stroke: var(--color-primary);
    stroke-width: 2;
  }

  .point {
    fill: var(--color-primary);
  }

  .baseline {
    fill: var(--color-surface-card);
    stroke: var(--color-text-muted);
    stroke-width: 2;
  }
</style>
