<script lang="ts">
  import { Badge, Table } from "#lib/components/ui/index.ts";
  import { IepMidText } from "#lib/constants/copy.ts";
  import { iepMonthlyRoute } from "#lib/constants/routes.ts";
  import { BadgeTone, type TableColumn } from "#lib/constants/ui.ts";
  import { REPORT_STATUS_LABEL, REPORT_STATUS_TONE } from "#lib/utils/iep-report.ts";
  import type { MonthRow } from "#lib/utils/iep-running.ts";
  import { withWeek } from "#lib/utils/iep.ts";

  // The months of the mid semester in a table whose columns line up: each says where its monthly report stands, since the report of the middle of
  // the semester waits for all of them.
  let { studentId, rows }: { studentId: string; rows: MonthRow[] } = $props();

  const columns: readonly TableColumn[] = [
    { key: "month", label: IepMidText.MONTH },
    { key: "report", label: IepMidText.MONTHLY_REPORT },
    { key: "open", label: "" },
  ];
</script>

<Table {columns} {rows} rowKey={(row) => row.month} caption={IepMidText.MONTHS_CAPTION}>
  {#snippet cell(row, column)}
    {#if column.key === "month"}
      {row.label}
    {:else if column.key === "report"}
      {#if row.item}
        <Badge label={REPORT_STATUS_LABEL[row.item.status]} tone={REPORT_STATUS_TONE[row.item.status]} />
      {:else}
        <Badge label={IepMidText.NO_MONTHLY} tone={BadgeTone.NEUTRAL} />
      {/if}
    {:else if row.item}
      <a class="link" href={withWeek(iepMonthlyRoute(studentId), row.item.period_start)}>{IepMidText.OPEN_MONTH}</a>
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
