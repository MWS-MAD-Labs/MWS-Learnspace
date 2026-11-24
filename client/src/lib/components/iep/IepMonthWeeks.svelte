<script lang="ts">
  import { Badge, Table } from "#lib/components/ui/index.ts";
  import { IepMonthlyText, IepRunningText } from "#lib/constants/copy.ts";
  import { iepReportRoute, iepWeeklyRoute } from "#lib/constants/routes.ts";
  import { BadgeTone, type TableColumn } from "#lib/constants/ui.ts";
  import { REPORT_STATUS_LABEL, REPORT_STATUS_TONE, periodLabel } from "#lib/utils/iep-report.ts";
  import { WEEK_GAP_TEXT, type MonthWeekRow } from "#lib/utils/iep-running.ts";
  import { withWeek } from "#lib/utils/iep.ts";

  // The weeks of a month: each has its place whether or not it has a report, and a week with none says why.
  let { studentId, rows }: { studentId: string; rows: MonthWeekRow[] } = $props();

  const columns: readonly TableColumn[] = [
    { key: "week", label: IepMonthlyText.WEEK },
    { key: "dates", label: IepMonthlyText.DATES },
    { key: "report", label: IepMonthlyText.WEEKLY_REPORT },
    { key: "open", label: "" },
  ];
</script>

<Table {columns} {rows} rowKey={(row) => row.start} caption={IepMonthlyText.WEEKS_CAPTION}>
  {#snippet cell(row, column)}
    {#if column.key === "week"}
      {IepMonthlyText.WEEK} {row.number}
    {:else if column.key === "dates"}
      {periodLabel(row.start, row.end)}
    {:else if column.key === "report"}
      {#if row.report}
        <Badge label={REPORT_STATUS_LABEL[row.report.status as keyof typeof REPORT_STATUS_LABEL] ?? row.report.status} tone={REPORT_STATUS_TONE[row.report.status as keyof typeof REPORT_STATUS_TONE] ?? BadgeTone.NEUTRAL} />
      {:else}
        <span class="gap"><Badge label={IepRunningText.NO_REPORT} tone={BadgeTone.NEUTRAL} /> <span class="why">{row.gap ? WEEK_GAP_TEXT[row.gap] : ""}</span></span>
      {/if}
    {:else if row.report}
      <a class="link" href={iepReportRoute(studentId, row.report.id)}>{IepMonthlyText.OPEN_REPORT}</a>
    {:else if row.plan}
      <a class="link" href={withWeek(iepWeeklyRoute(studentId), row.start)}>{IepMonthlyText.WRITE_WEEK}</a>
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

  .gap {
    display: inline-flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--space-2);
  }

  .why {
    color: var(--color-text-muted);
    font-size: var(--text-sm);
  }
</style>
