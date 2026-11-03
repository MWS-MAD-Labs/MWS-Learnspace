<script lang="ts">
  import { ATTENDANCE_STATUS_LABEL, AttendanceStatus } from "#lib/constants/attendance.ts";
  import { AttendanceText } from "#lib/constants/copy.ts";
  import type { AttendanceTotals } from "#lib/utils/attendance.ts";

  let { summary }: { summary: AttendanceTotals } = $props();
</script>

<ul class="summary" aria-live="polite">
  {#each Object.values(AttendanceStatus) as status (status)}
    <li><span class="count">{summary.counts[status]}</span> {ATTENDANCE_STATUS_LABEL[status]}</li>
  {/each}
  <li class="muted"><span class="count">{summary.notRecorded}</span> {AttendanceText.NOT_RECORDED}</li>
</ul>

<style lang="scss">
  .summary {
    display: flex;
    flex-wrap: wrap;
    gap: var(--space-2);
    margin: 0;
    padding: 0;
    list-style: none;
  }

  li {
    padding: var(--space-1) var(--space-3);
    border: 1px solid var(--color-border-subtle);
    border-radius: var(--radius-md);
    background: var(--color-surface-card);
    font-size: var(--text-xs);
  }

  .count {
    font-weight: 600;
  }

  .muted {
    color: var(--color-text-muted);
  }
</style>
