<script lang="ts">
  import StackedBars from "#lib/components/charts/StackedBars.svelte";
  import { ErrorState, InlineLoader } from "#lib/components/ui/index.ts";
  import { LoadStatus } from "#lib/constants/academic.ts";
  import { AuditSummaryText } from "#lib/constants/copy.ts";
  import type { AuditSummaryState } from "#lib/stores/audit-summary.svelte.ts";
  import { ATTENDANCE_AUDIT_LEGEND, OBSERVATION_AUDIT_LEGEND, attendanceAuditRows, observationAuditRows } from "#lib/utils/audit-summary.ts";

  let { summary }: { summary: AuditSummaryState } = $props();
</script>

<section class="summary" aria-labelledby="audit-summary-title">
  <h2 id="audit-summary-title">{AuditSummaryText.TITLE}</h2>
  {#if summary.data}
    <div class="charts">
      <section class="card" aria-labelledby="attendance-audit-chart">
        <h3 id="attendance-audit-chart">{AuditSummaryText.ATTENDANCE_CHART}</h3>
        <StackedBars title={AuditSummaryText.ATTENDANCE_CHART} rows={attendanceAuditRows(summary.data)} legend={ATTENDANCE_AUDIT_LEGEND} />
      </section>
      <section class="card" aria-labelledby="observation-audit-chart">
        <h3 id="observation-audit-chart">{AuditSummaryText.OBSERVATION_CHART}</h3>
        <StackedBars title={AuditSummaryText.OBSERVATION_CHART} rows={observationAuditRows(summary.data)} legend={OBSERVATION_AUDIT_LEGEND} />
      </section>
    </div>
  {:else if summary.status === LoadStatus.LOADING}
    <InlineLoader label={AuditSummaryText.LOADING} />
  {:else}
    <ErrorState title={AuditSummaryText.FAILED_TITLE} onretry={() => summary.reload()} />
  {/if}
</section>

<style lang="scss">
  .summary { display: flex; flex-direction: column; gap: var(--space-4); }
  h2, h3 { margin: 0; } h2 { font-size: var(--text-lg); } h3 { font-size: var(--text-md); }
  .charts { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: var(--space-4); }
  .card { display: flex; flex-direction: column; gap: var(--space-3); padding: var(--space-4); border: 1px solid var(--color-border-subtle); border-radius: var(--radius-md); background: var(--color-surface-card); }
  @include mobile { .charts { grid-template-columns: minmax(0, 1fr); } }
</style>
