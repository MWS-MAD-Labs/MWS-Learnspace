<script lang="ts">
  import { ChartText } from "#lib/constants/copy.ts";
  import { labelledIndexes, trendSummary, type DailyRate } from "#lib/utils/recap-chart.ts";
  import { shortDayLabel } from "#lib/utils/school-date.ts";
  import ChartTooltip from "./ChartTooltip.svelte";

  // One line: the share of recorded students who came, per school day.
  let {
    points,
    title = ChartText.TREND_TITLE,
    rateLabel = ChartText.RATE,
    recordedLabel = ChartText.RECORDED,
  }: { points: readonly DailyRate[]; title?: string; rateLabel?: string; recordedLabel?: string } = $props();

  const HEIGHT = 200;
  const LEFT = 36;
  const RIGHT = 12;
  const TOP = 12;
  const BOTTOM = 28;
  const TICKS = [0, 50, 100];
  const DOT = 4;

  let width = $state(0);
  let hovered = $state<{ index: number; x: number; y: number } | null>(null);
  let box = $state<HTMLDivElement>();

  const plotWidth = $derived(Math.max(width - LEFT - RIGHT, 0));
  const plotHeight = HEIGHT - TOP - BOTTOM;
  const x = (index: number) => LEFT + (points.length <= 1 ? plotWidth / 2 : (index * plotWidth) / (points.length - 1));
  const y = (rate: number) => TOP + plotHeight * (1 - rate / 100);
  const step = $derived(points.length <= 1 ? plotWidth : plotWidth / (points.length - 1));
  const labelled = $derived(labelledIndexes(points.length));

  // Runs of days with a rate. A day without one breaks the line instead of dropping it to zero.
  const runs = $derived.by(() => {
    const found: { index: number; rate: number }[][] = [];
    let current: { index: number; rate: number }[] = [];
    points.forEach((point, index) => {
      if (point.rate === null) {
        if (current.length > 0) found.push(current);
        current = [];
      } else {
        current.push({ index, rate: point.rate });
      }
    });
    if (current.length > 0) found.push(current);
    return found;
  });
  const lonely = $derived(runs.filter((run) => run.length === 1).map((run) => run[0]!));
  const hover = (index: number, event: PointerEvent) => {
    const rect = box?.getBoundingClientRect();
    if (rect) hovered = { index, x: event.clientX - rect.left, y: event.clientY - rect.top };
  };
  const active = $derived(hovered ? points[hovered.index] : null);
</script>

<div class="chart" bind:this={box} bind:clientWidth={width}>
  <svg {width} height={HEIGHT} role="img" aria-label={trendSummary(points, title)}>
    {#each TICKS as tick (tick)}
      <line class="grid" x1={LEFT} x2={LEFT + plotWidth} y1={y(tick)} y2={y(tick)} />
      <text class="axis" x={LEFT - 6} y={y(tick)} text-anchor="end" dominant-baseline="middle">{tick}%</text>
    {/each}
    {#each points as point, index (point.date)}
      {#if labelled.has(index)}
        <text class="axis" x={x(index)} y={HEIGHT - 8} text-anchor="middle">{shortDayLabel(point.date)}</text>
      {/if}
    {/each}
    {#if hovered}
      <line class="cross" x1={x(hovered.index)} x2={x(hovered.index)} y1={TOP} y2={TOP + plotHeight} />
    {/if}
    {#each runs as run (run[0]!.index)}
      {#if run.length > 1}
        <polyline class="line" points={run.map((item) => `${x(item.index)},${y(item.rate)}`).join(" ")} />
      {/if}
    {/each}
    {#each lonely as item (item.index)}
      <circle class="dot" cx={x(item.index)} cy={y(item.rate)} r={DOT} />
    {/each}
    {#if active && active.rate !== null && hovered}
      <circle class="dot" cx={x(hovered.index)} cy={y(active.rate)} r={DOT} />
    {/if}
    {#each points as point, index (point.date)}
      <rect
        class="hit"
        role="presentation"
        x={x(index) - step / 2}
        y={TOP}
        width={Math.max(step, 1)}
        height={plotHeight}
        onpointermove={(event) => hover(index, event)}
        onpointerleave={() => (hovered = null)}
      />
    {/each}
  </svg>
  {#if hovered && active}
    <ChartTooltip
      x={hovered.x}
      y={hovered.y}
      {width}
      title={active.date}
      lines={[
        { label: rateLabel, value: active.rate === null ? "-" : `${active.rate}%` },
        { label: recordedLabel, value: String(active.recorded) },
      ]}
    />
  {/if}
</div>

<style lang="scss">
  .chart {
    position: relative;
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

  .cross {
    stroke: var(--color-border-strong);
    stroke-width: 1;
  }

  .line {
    fill: none;
    stroke: var(--color-primary);
    stroke-width: 2;
    stroke-linejoin: round;
    stroke-linecap: round;
  }

  .dot {
    fill: var(--color-primary);
    stroke: var(--color-surface-card);
    stroke-width: 2;
  }

  .hit {
    fill: transparent;
  }
</style>
