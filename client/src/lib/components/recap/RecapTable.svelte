<script lang="ts">
  import { EmptyState, Table } from "#lib/components/ui/index.ts";
  import { RecapText } from "#lib/constants/copy.ts";
  import type { AttendanceRecapState } from "#lib/stores/attendance-recap.svelte.ts";
  import { RecapColumnPrefix, RecapDisplay, columnPart, recapCell } from "#lib/utils/recap.ts";

  let { recap }: { recap: AttendanceRecapState } = $props();

  const data = $derived(recap.recap);
</script>

{#if data}
  {#if data.students.length === 0}
    <EmptyState title={RecapText.NO_STUDENTS} />
  {:else}
    {#if recap.display === RecapDisplay.WEEK}
      <p class="legend">{RecapText.LEGEND}</p>
    {/if}
    <Table
      columns={recap.columns}
      rows={data.students}
      rowKey={(row) => row.student.id}
      caption={RecapText.PERIOD_LABEL}
      stackOnMobile={recap.display !== RecapDisplay.WEEK}
    >
      {#snippet cell(row, column, index)}
        {@const day = columnPart(column.key, RecapColumnPrefix.DAY)}
        {@const reason = day ? recap.unavailableReason(day) : null}
        {#if reason}
          <span title={reason} aria-label={reason}>{recapCell(row, column, data.school_days, index)}</span>
        {:else}
          {recapCell(row, column, data.school_days, index)}
        {/if}
      {/snippet}
    </Table>
  {/if}
{/if}

<style lang="scss">
  .legend {
    color: var(--color-text-muted);
    font-size: var(--text-xs);
  }
</style>
