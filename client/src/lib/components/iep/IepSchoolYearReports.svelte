<script lang="ts">
  import { Badge, Table } from "#lib/components/ui/index.ts";
  import { IepRunningText } from "#lib/constants/copy.ts";
  import { iepReportRoute } from "#lib/constants/routes.ts";
  import { BadgeTone, type TableColumn } from "#lib/constants/ui.ts";
  import { REPORT_STATUS_LABEL, REPORT_STATUS_TONE } from "#lib/utils/iep-report.ts";
  import type { MonthRow } from "#lib/utils/iep-running.ts";

  let { studentId, rows }: { studentId: string; rows: MonthRow[] } = $props();

  const columns: readonly TableColumn[] = [
    { key: "month", label: IepRunningText.COLUMN_MONTH },
    { key: "status", label: IepRunningText.COLUMN_STATUS },
    { key: "report", label: IepRunningText.COLUMN_REPORT },
  ];
</script>

<Table {columns} {rows} rowKey={(row) => row.month} caption={IepRunningText.SCHOOL_YEAR_CAPTION}>
  {#snippet cell(row, column)}
    {#if column.key === "month"}
      {row.label}
    {:else if column.key === "status"}
      {#if !row.item}
        <Badge label={IepRunningText.NO_REPORT} tone={BadgeTone.NEUTRAL} />
      {:else if row.item.in_progress}
        <Badge label={IepRunningText.IN_PROGRESS} tone={BadgeTone.INFO} />
      {:else}
        <Badge label={REPORT_STATUS_LABEL[row.item.status]} tone={REPORT_STATUS_TONE[row.item.status]} />
      {/if}
    {:else if row.item}
      <a class="link" href={iepReportRoute(studentId, row.item.id)}>{IepRunningText.OPEN}</a>
    {/if}
  {/snippet}
</Table>

<style lang="scss">
  .link {
    color: var(--color-primary);
    font-weight: 600;
    text-decoration: none;

    &:hover,
    &:focus-visible {
      text-decoration: underline;
      text-underline-offset: 2px;
    }
  }
</style>
