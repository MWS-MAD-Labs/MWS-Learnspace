<script lang="ts">
  import { EmptyState, Table } from "#lib/components/ui/index.ts";
  import { RecapText } from "#lib/constants/copy.ts";
  import type { AttendanceRecapState } from "#lib/stores/attendance-recap.svelte.ts";
  import { recapCell } from "#lib/utils/recap.ts";

  let { recap }: { recap: AttendanceRecapState } = $props();

  const data = $derived(recap.recap);
</script>

{#if data}
  {#if data.students.length === 0}
    <EmptyState title={RecapText.NO_STUDENTS} />
  {:else}
    {#if recap.matrix}
      <p class="legend">{RecapText.LEGEND}</p>
    {/if}
    <Table
      columns={recap.columns}
      rows={data.students}
      rowKey={(row) => row.student.id}
      caption={RecapText.PERIOD_LABEL}
      stackOnMobile={!recap.matrix}
    >
      {#snippet cell(row, column, index)}
        {recapCell(row, column, data.school_days, index)}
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
