<script lang="ts">
  import { ATTENDANCE_STATUS_LABEL, ATTENDANCE_STATUS_TONE } from "#lib/constants/attendance.ts";
  import { ChartText } from "#lib/constants/copy.ts";
  import { STACK_ORDER, type BreakdownRow } from "#lib/utils/recap-chart.ts";

  // One bar per day or week: the share of every status, and the attendance rate at the end of the row.
  let { rows }: { rows: readonly BreakdownRow[] } = $props();

  const rowLabel = (row: BreakdownRow) =>
    `${row.label}: ${STACK_ORDER.map((status) => `${Math.round(row.shares[status] * 10) / 10}% ${ATTENDANCE_STATUS_LABEL[status].toLowerCase()}`).join(", ")}`;
</script>

<div class="status-rows">
  <ul class="legend" aria-label={ChartText.LEGEND}>
    {#each STACK_ORDER as status (status)}
      <li><span class="swatch {ATTENDANCE_STATUS_TONE[status]}"></span>{ATTENDANCE_STATUS_LABEL[status]}</li>
    {/each}
  </ul>
  <ul class="rows">
    {#each rows as row (row.key)}
      <li class="row">
        <span class="label">{row.label}</span>
        <span class="bar" role="img" aria-label={rowLabel(row)}>
          {#each STACK_ORDER.filter((status) => row.shares[status] > 0) as status (status)}
            <span class="segment {ATTENDANCE_STATUS_TONE[status]}" style:width="{row.shares[status]}%"></span>
          {/each}
        </span>
        <span class="rate">{row.rate === null ? "-" : `${row.rate}%`}</span>
      </li>
    {/each}
  </ul>
</div>

<style lang="scss">
  .status-rows {
    display: flex;
    flex-direction: column;
    gap: var(--space-4);
  }

  .legend,
  .rows {
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .legend {
    display: flex;
    flex-wrap: wrap;
    gap: var(--space-2) var(--space-4);
    color: var(--color-text-muted);
    font-size: var(--text-xs);

    li {
      display: inline-flex;
      align-items: center;
      gap: 6px;
    }
  }

  .swatch {
    width: 0.5rem;
    height: 0.5rem;
    border-radius: 2px;
  }

  .rows {
    display: flex;
    flex-direction: column;
    gap: var(--space-2);
  }

  .row {
    display: grid;
    grid-template-columns: 6rem minmax(0, 1fr) 5.5rem;
    align-items: center;
    gap: var(--space-3);
  }

  .label {
    color: var(--color-text-muted);
  }

  .bar {
    display: flex;
    gap: 2px;
    height: 0.75rem;
  }

  .segment:first-child {
    border-radius: var(--radius-sm) 0 0 var(--radius-sm);
  }

  .segment:last-child {
    border-radius: 0 var(--radius-sm) var(--radius-sm) 0;
  }

  .rate {
    font-variant-numeric: tabular-nums;
    text-align: right;
  }

  .segment,
  .swatch {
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
