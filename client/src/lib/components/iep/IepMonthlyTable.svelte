<script lang="ts">
  import { Badge, Table } from "#lib/components/ui/index.ts";
  import { IepMonthlyText, IepRunningText } from "#lib/constants/copy.ts";
  import { iepMonthRoute } from "#lib/constants/routes.ts";
  import { BadgeTone, type TableColumn } from "#lib/constants/ui.ts";
  import { REPORT_STATUS_LABEL, REPORT_STATUS_TONE } from "#lib/utils/iep-report.ts";
  import type { MonthTableRow } from "#lib/utils/iep-running.ts";

  // The months of the school year, one row each: how many weeks have a report, the report of the month, and the way into the month.
  let { studentId, rows }: { studentId: string; rows: MonthTableRow[] } = $props();

  const columns: readonly TableColumn[] = [
    { key: "month", label: IepMonthlyText.MONTH },
    { key: "weeks", label: IepMonthlyText.WEEKS_REPORTED },
    { key: "report", label: IepMonthlyText.MONTHLY_REPORT },
    { key: "open", label: "" },
  ];
</script>

<Table {columns} {rows} rowKey={(row) => row.month} caption={IepMonthlyText.MONTHS_CAPTION}>
  {#snippet cell(row, column)}
    {#if column.key === "month"}
      <a class="link" href={iepMonthRoute(studentId, row.month)}>{row.label}</a>
    {:else if column.key === "weeks"}
      {row.reported} {IepMonthlyText.OF} {row.started}
    {:else if column.key === "report"}
      {#if !row.item}
        <Badge label={IepRunningText.NO_REPORT} tone={BadgeTone.NEUTRAL} />
      {:else if row.item.in_progress}
        <Badge label={IepRunningText.IN_PROGRESS} tone={BadgeTone.INFO} />
      {:else}
        <Badge label={REPORT_STATUS_LABEL[row.item.status]} tone={REPORT_STATUS_TONE[row.item.status]} />
      {/if}
    {:else}
      <a class="link" href={iepMonthRoute(studentId, row.month)}>{IepMonthlyText.OPEN_MONTH}</a>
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
