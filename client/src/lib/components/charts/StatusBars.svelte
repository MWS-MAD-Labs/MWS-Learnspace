<script lang="ts">
  import { ATTENDANCE_STATUS_LABEL, ATTENDANCE_STATUS_TONE } from "#lib/constants/attendance.ts";
  import { ChartText } from "#lib/constants/copy.ts";
  import { STACK_ORDER, compositionSummary, labelledIndexes, niceTicks, type DailyComposition } from "#lib/utils/recap-chart.ts";
  import { shortDayLabel } from "#lib/utils/school-date.ts";
  import ChartTooltip from "./ChartTooltip.svelte";

  // One column per school day, split by status. The 2px gaps between segments are the surface showing through.
  let { days }: { days: readonly DailyComposition[] } = $props();

  const HEIGHT = 200;
  const LEFT = 36;
  const RIGHT = 12;
  const TOP = 12;
  const BOTTOM = 28;
  const GAP = 2;
  const MAX_BAR = 24;
  const RADIUS = 4;

  let width = $state(0);
  let hovered = $state<{ index: number; x: number; y: number } | null>(null);
  let box = $state<HTMLDivElement>();

  const plotWidth = $derived(Math.max(width - LEFT - RIGHT, 0));
  const plotHeight = HEIGHT - TOP - BOTTOM;
  const total = (day: DailyComposition) => STACK_ORDER.reduce((sum, status) => sum + day.counts[status], 0);
  const ticks = $derived(niceTicks(Math.max(0, ...days.map(total))));
  const top = $derived(ticks.at(-1) ?? 1);
  const slot = $derived(days.length === 0 ? 0 : plotWidth / days.length);
  const barWidth = $derived(Math.max(2, Math.min(MAX_BAR, slot - 4)));
  const labelled = $derived(labelledIndexes(days.length));
  const scale = (count: number) => (count / top) * plotHeight;
  const base = TOP + plotHeight;

  // The top segment of a column has a rounded end; the others stay square, and the first sits on the baseline.
  function topRounded(x: number, y: number, w: number, h: number) {
    const r = Math.min(RADIUS, h, w / 2);
    return `M${x},${y + h} V${y + r} Q${x},${y} ${x + r},${y} H${x + w - r} Q${x + w},${y} ${x + w},${y + r} V${y + h} Z`;
  }

  // Bottom to top, each segment but the last shortened at its top by the gap, so a sliver of surface shows between them.
  function segments(day: DailyComposition, index: number) {
    const x = LEFT + slot * index + (slot - barWidth) / 2;
    let used = 0;
    const present = STACK_ORDER.filter((status) => day.counts[status] > 0);
    return present.map((status, position) => {
      const full = scale(day.counts[status]);
      const last = position === present.length - 1;
      // The top edge gives way, so the first segment still sits on the baseline.
      const trim = last ? 0 : GAP;
      const height = Math.max(full - trim, 1);
      const y = base - used - full + trim;
      used += full;
      return { status, x, y, height, last };
    });
  }

  const hover = (index: number, event: PointerEvent) => {
    const rect = box?.getBoundingClientRect();
    if (rect) hovered = { index, x: event.clientX - rect.left, y: event.clientY - rect.top };
  };
  const active = $derived(hovered ? days[hovered.index] : null);
</script>

<div class="wrap">
  <div class="chart" bind:this={box} bind:clientWidth={width}>
    <svg {width} height={HEIGHT} role="img" aria-label={compositionSummary(days)}>
      {#each ticks as tick (tick)}
        <line class="grid" x1={LEFT} x2={LEFT + plotWidth} y1={base - scale(tick)} y2={base - scale(tick)} />
        <text class="axis" x={LEFT - 6} y={base - scale(tick)} text-anchor="end" dominant-baseline="middle">{tick}</text>
      {/each}
      {#each days as day, index (day.date)}
        {#if labelled.has(index)}
          <text class="axis" x={LEFT + slot * index + slot / 2} y={HEIGHT - 8} text-anchor="middle">{shortDayLabel(day.date)}</text>
        {/if}
        {#each segments(day, index) as segment (segment.status)}
          {#if segment.last}
            <path class="segment {ATTENDANCE_STATUS_TONE[segment.status]}" d={topRounded(segment.x, segment.y, barWidth, segment.height)} />
          {:else}
            <rect class="segment {ATTENDANCE_STATUS_TONE[segment.status]}" x={segment.x} y={segment.y} width={barWidth} height={segment.height} />
          {/if}
        {/each}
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
      <ChartTooltip
        x={hovered.x}
        y={hovered.y}
        {width}
        title={active.date}
        lines={STACK_ORDER.map((status) => ({ label: ATTENDANCE_STATUS_LABEL[status], value: String(active.counts[status]), tone: ATTENDANCE_STATUS_TONE[status] }))}
      />
    {/if}
  </div>
  <ul class="legend" aria-label={ChartText.LEGEND}>
    {#each STACK_ORDER as status (status)}
      <li><span class="swatch {ATTENDANCE_STATUS_TONE[status]}"></span>{ATTENDANCE_STATUS_LABEL[status]}</li>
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
