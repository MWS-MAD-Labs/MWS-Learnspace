<script lang="ts">
  import type { AttendanceStatusTone } from "#lib/constants/attendance.ts";
  import { ChartText } from "#lib/constants/copy.ts";
  import { niceTicks } from "#lib/utils/recap-chart.ts";
  import { rowTotal, stackedSummary, type BarRow, type LegendItem } from "#lib/utils/observation-chart.ts";
  import ChartTooltip from "./ChartTooltip.svelte";

  // One horizontal bar per row, split into segments. The 2px gaps between segments are the surface showing through.
  let { title, rows, legend }: { title: string; rows: readonly BarRow[]; legend: readonly LegendItem[] } = $props();

  const ROW = 28;
  const BAR = 16;
  const TOP = 8;
  const BOTTOM = 24;
  const RIGHT = 16;
  const GAP = 2;

  let width = $state(0);
  let hovered = $state<{ index: number; x: number; y: number } | null>(null);
  let box = $state<HTMLDivElement>();

  // The labels take a share of the width, up to the longest name but never more than a third.
  const left = $derived(Math.min(Math.max(...rows.map((row) => row.label.length), 0) * 7 + 12, Math.max(width / 3, 0)));
  const plotWidth = $derived(Math.max(width - left - RIGHT, 0));
  const height = $derived(TOP + rows.length * ROW + BOTTOM);
  const ticks = $derived(niceTicks(Math.max(0, ...rows.map(rowTotal))));
  const top = $derived(ticks.at(-1) ?? 1);
  const scale = (value: number) => (value / top) * plotWidth;
  const clip = (label: string) => (label.length * 7 > left - 12 ? `${label.slice(0, Math.max(Math.floor((left - 12) / 7) - 1, 1))}…` : label);

  function segments(row: BarRow, index: number) {
    const y = TOP + index * ROW + (ROW - BAR) / 2;
    let used = 0;
    const present = row.segments.filter((segment) => segment.value > 0);
    return present.map((segment, position) => {
      const full = scale(segment.value);
      const last = position === present.length - 1;
      const w = Math.max(full - (last ? 0 : GAP), 1);
      const x = left + used;
      used += full;
      return { ...segment, x, y, w };
    });
  }

  const hover = (index: number, event: PointerEvent) => {
    const rect = box?.getBoundingClientRect();
    if (rect) hovered = { index, x: event.clientX - rect.left, y: event.clientY - rect.top };
  };
  const active = $derived(hovered ? rows[hovered.index] : null);
</script>

<div class="wrap">
  <div class="chart" bind:this={box} bind:clientWidth={width}>
    <svg {width} {height} role="img" aria-label={stackedSummary(title, rows)}>
      {#each ticks as tick (tick)}
        <line class="grid" x1={left + scale(tick)} x2={left + scale(tick)} y1={TOP} y2={TOP + rows.length * ROW} />
        <text class="axis" x={left + scale(tick)} y={height - 8} text-anchor="middle">{tick}</text>
      {/each}
      {#each rows as row, index (row.key)}
        {#if row.label}
          <text class="axis name" x={left - 8} y={TOP + index * ROW + ROW / 2} text-anchor="end" dominant-baseline="middle">{clip(row.label)}</text>
        {/if}
        {#each segments(row, index) as segment (segment.key)}
          <rect class="segment {segment.tone}" x={segment.x} y={segment.y} width={segment.w} height={BAR} rx="3" />
        {/each}
        <rect
          class="hit"
          role="presentation"
          x="0"
          y={TOP + index * ROW}
          width={Math.max(width, 1)}
          height={ROW}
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
        title={active.label || title}
        lines={active.segments.map((segment) => ({ label: segment.label, value: String(segment.value), tone: segment.tone as AttendanceStatusTone }))}
      />
    {/if}
  </div>
  <ul class="legend" aria-label={ChartText.LEGEND}>
    {#each legend as item (item.key)}
      <li><span class="swatch {item.tone}"></span>{item.label}</li>
    {/each}
  </ul>
</div>

<style lang="scss">
  .wrap {
    display: flex;
    flex-direction: column;
    gap: var(--space-2);
  }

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

  .hit {
    fill: transparent;
  }

  .legend {
    display: flex;
    flex-wrap: wrap;
    gap: var(--space-2) var(--space-4);
    margin: 0;
    padding: 0;
    list-style: none;
    color: var(--color-text-muted);
    font-size: var(--text-xs);
  }

  .legend li {
    display: flex;
    align-items: center;
    gap: var(--space-2);
  }

  .swatch {
    width: 0.625rem;
    height: 0.625rem;
    border-radius: 2px;
  }

  .segment,
  .swatch {
    &.success {
      fill: var(--color-success);
      background: var(--color-success);
    }

    &.warning {
      fill: var(--color-warning);
      background: var(--color-warning);
    }

    &.danger {
      fill: var(--color-danger);
      background: var(--color-danger);
    }

    &.info {
      fill: var(--color-info);
      background: var(--color-info);
    }

    &.primary {
      fill: var(--color-primary);
      background: var(--color-primary);
    }
  }
</style>
