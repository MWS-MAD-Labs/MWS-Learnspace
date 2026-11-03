<script lang="ts">
  import type { AttendanceStatusTone } from "#lib/constants/attendance.ts";

  export type TooltipLine = { label: string; value: string; tone?: AttendanceStatusTone };

  // x and y are in pixels from the chart's top left; width keeps the box inside the chart.
  let { x, y, width, title, lines }: { x: number; y: number; width: number; title: string; lines: readonly TooltipLine[] } = $props();

  const HALF_BOX = 80;
  const left = $derived(Math.min(Math.max(x, HALF_BOX), Math.max(width - HALF_BOX, HALF_BOX)));
</script>

<div class="tooltip" role="tooltip" style="left: {left}px; top: {y}px">
  <strong>{title}</strong>
  {#each lines as line (line.label)}
    <div class="line">
      {#if line.tone}<span class="swatch {line.tone}"></span>{/if}
      <span class="label">{line.label}</span>
      <span class="value">{line.value}</span>
    </div>
  {/each}
</div>

<style lang="scss">
  .tooltip {
    position: absolute;
    z-index: 10;
    display: flex;
    flex-direction: column;
    gap: var(--space-1);
    min-width: 9rem;
    padding: var(--space-2) var(--space-3);
    border: 1px solid var(--color-border-subtle);
    border-radius: var(--radius-md);
    background: var(--color-surface-card);
    box-shadow: var(--shadow-md);
    font-size: var(--text-xs);
    pointer-events: none;
    transform: translate(-50%, calc(-100% - var(--space-2)));
  }

  .line {
    display: flex;
    align-items: center;
    gap: var(--space-2);
  }

  .label {
    flex: 1;
    color: var(--color-text-muted);
  }

  .value {
    font-weight: 600;
    font-variant-numeric: tabular-nums;
  }

  .swatch {
    width: 0.5rem;
    height: 0.5rem;
    border-radius: 2px;

    &.success {
      background: var(--color-success);
    }

    &.warning {
      background: var(--color-warning);
    }

    &.danger {
      background: var(--color-danger);
    }

    &.info {
      background: var(--color-info);
    }

    &.primary {
      background: var(--color-primary);
    }
  }
</style>
