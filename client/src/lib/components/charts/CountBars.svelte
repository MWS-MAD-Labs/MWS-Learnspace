<script lang="ts">
  import { ChartText } from "#lib/constants/copy.ts";
  import { countSummary, type CountPoint } from "#lib/utils/observation-chart.ts";
  import { labelledIndexes, niceTicks } from "#lib/utils/recap-chart.ts";
  import ChartTooltip from "./ChartTooltip.svelte";

  // One column per period, its height the count. For how many were done in each week.
  let { title, valueLabel, points }: { title: string; valueLabel: string; points: readonly CountPoint[] } = $props();

  const HEIGHT = 180;
  const LEFT = 36;
  const RIGHT = 12;
  const TOP = 12;
  const BOTTOM = 28;
  const MAX_BAR = 28;
  const RADIUS = 4;

  let width = $state(0);
  let hovered = $state<{ index: number; x: number; y: number } | null>(null);
  let box = $state<HTMLDivElement>();

  const plotWidth = $derived(Math.max(width - LEFT - RIGHT, 0));
  const plotHeight = HEIGHT - TOP - BOTTOM;
  const ticks = $derived(niceTicks(Math.max(0, ...points.map((point) => point.value))));
  const top = $derived(ticks.at(-1) ?? 1);
  const slot = $derived(points.length === 0 ? 0 : plotWidth / points.length);
  const barWidth = $derived(Math.max(2, Math.min(MAX_BAR, slot - 6)));
  const labelled = $derived(labelledIndexes(points.length));
  const base = TOP + plotHeight;
  const scale = (value: number) => (value / top) * plotHeight;

  function column(index: number, value: number) {
    const x = LEFT + slot * index + (slot - barWidth) / 2;
    const h = value === 0 ? 0 : Math.max(scale(value), 2);
    const r = Math.min(RADIUS, h, barWidth / 2);
    return { x, y: base - h, h, path: `M${x},${base} V${base - h + r} Q${x},${base - h} ${x + r},${base - h} H${x + barWidth - r} Q${x + barWidth},${base - h} ${x + barWidth},${base - h + r} V${base} Z` };
  }

  const hover = (index: number, event: PointerEvent) => {
    const rect = box?.getBoundingClientRect();
    if (rect) hovered = { index, x: event.clientX - rect.left, y: event.clientY - rect.top };
  };
  const active = $derived(hovered ? points[hovered.index] : null);
</script>

<div class="chart" bind:this={box} bind:clientWidth={width}>
  <svg {width} height={HEIGHT} role="img" aria-label={countSummary(title, points)}>
    {#each ticks as tick (tick)}
      <line class="grid" x1={LEFT} x2={LEFT + plotWidth} y1={base - scale(tick)} y2={base - scale(tick)} />
      <text class="axis" x={LEFT - 6} y={base - scale(tick)} text-anchor="end" dominant-baseline="middle">{tick}</text>
    {/each}
    {#each points as point, index (point.key)}
      {#if labelled.has(index)}
        <text class="axis" x={LEFT + slot * index + slot / 2} y={HEIGHT - 8} text-anchor="middle">{point.label}</text>
      {/if}
      {#if point.value > 0}
        <path class="bar" d={column(index, point.value).path} />
      {/if}
      <rect
        class="hit"
        role="presentation"
        x={LEFT + slot * index}
        y={TOP}
        width={Math.max(slot, 1)}
        height={plotHeight}
        onpointermove={(event) => hover(index, event)}
        onpointerleave={() => (hovered = null)}
      />
    {/each}
  </svg>
  {#if hovered && active}
    <ChartTooltip x={hovered.x} y={hovered.y} {width} title={active.label} lines={[{ label: valueLabel, value: String(active.value) }]} />
  {/if}
  <span class="sr-only">{ChartText.LEGEND}: {valueLabel}</span>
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

  .bar {
    fill: var(--color-success);
  }

  .hit {
    fill: transparent;
  }

  .sr-only {
    @include visually-hidden;
  }
</style>
