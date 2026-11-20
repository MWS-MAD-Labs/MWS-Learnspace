<script lang="ts">
  import { Table } from "#lib/components/ui/index.ts";
  import { SCHOOL_TIME_ZONE } from "#lib/constants/attendance.ts";
  import { InterventionHistoryText } from "#lib/constants/copy.ts";
  import { HistoryColumn } from "#lib/constants/mtss.ts";
  import type { TableColumn } from "#lib/constants/ui.ts";
  import { historyLine } from "#lib/utils/mtss-plan.ts";
  import { formatSchoolDateTime } from "#lib/utils/school-date.ts";
  import type { MtssIntervention } from "#lib/validation/mtss.ts";

  let { history }: { history: NonNullable<MtssIntervention["history"]> } = $props();

  const columns: readonly TableColumn[] = [
    { key: HistoryColumn.WHEN, label: InterventionHistoryText.COLUMN_WHEN },
    { key: HistoryColumn.WHAT, label: InterventionHistoryText.COLUMN_WHAT },
    { key: HistoryColumn.BY, label: InterventionHistoryText.COLUMN_BY },
  ];
  // The check-ins have their own table, so only what was done to the plan is told here.
  const lines = $derived(history.flatMap((change) => {
    const what = historyLine(change.action, change.reason);
    return what === null ? [] : [{ key: `${change.at}-${change.action}`, when: change.at, what, by: change.by.name }];
  }));
</script>

{#if lines.length === 0}
  <p class="muted">{InterventionHistoryText.NONE}</p>
{:else}
  <Table {columns} rows={lines} rowKey={(line) => line.key} caption={InterventionHistoryText.CAPTION}>
    {#snippet cell(line, column)}
      {#if column.key === HistoryColumn.WHEN}
        {formatSchoolDateTime(line.when, SCHOOL_TIME_ZONE)}
      {:else if column.key === HistoryColumn.WHAT}
        {line.what}
      {:else}
        {line.by}
      {/if}
    {/snippet}
  </Table>
{/if}

<style lang="scss">
  .muted {
    margin: 0;
    color: var(--color-text-muted);
    font-size: var(--text-sm);
  }
</style>
