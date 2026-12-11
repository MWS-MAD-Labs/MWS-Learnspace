<script lang="ts">
  import { Badge, EmptyState, Pagination, Table } from "#lib/components/ui/index.ts";
  import { SCHOOL_TIME_ZONE } from "#lib/constants/attendance.ts";
  import { iepNarrativeRoute } from "#lib/constants/routes.ts";
  import { reportHomeRoute } from "#lib/utils/iep.ts";
  import type { PageSize, TableColumn } from "#lib/constants/ui.ts";
  import { REPORT_STATUS_LABEL, REPORT_STATUS_TONE, ReportColumn, reportPeriodLabel, reportPeriodShort, reportCell } from "#lib/utils/iep-report.ts";
  import { formatSchoolDateTime } from "#lib/utils/school-date.ts";
  import type { PageSlice } from "#lib/utils/table.ts";
  import type { IepReportItem } from "#lib/validation/iep-report.ts";

  type Props = {
    id: string;
    items: IepReportItem[];
    columns: readonly TableColumn[];
    caption: string;
    empty: string;
    slice: Pick<PageSlice<unknown>, "page" | "totalPages" | "total" | "start" | "end">;
    pageSize: PageSize;
    onpage: (page: number) => void;
    onpagesize: (size: PageSize) => void;
    // Rows open the narrative of the report (where it is reviewed) instead of its page.
    toNarrative?: boolean;
  };

  let { id, items, columns, caption, empty, slice, pageSize, onpage, onpagesize, toNarrative = false }: Props = $props();
  // In a list of several students the name opens the report; in the reports of one student the period does.
  const open = (item: IepReportItem) => (toNarrative ? iepNarrativeRoute(item.id) : reportHomeRoute(item.student.id, item));
  const byStudent = $derived(columns.some((column) => column.key === ReportColumn.STUDENT));
</script>

{#if slice.total === 0}
  <EmptyState title={empty} />
{:else}
  <Table {columns} rows={items} rowKey={(item) => item.id} {caption}>
    {#snippet cell(item, column)}
      {#if column.key === ReportColumn.STUDENT}
        <a class="link" href={open(item)}>{item.student.full_name}</a>
      {:else if column.key === ReportColumn.PERIOD}
        {#if byStudent}
          <span title={reportPeriodLabel(item.period_start, item.period_end)}>{reportPeriodShort(item.period_start, item.period_end)}</span>
        {:else}
          <a class="link" href={open(item)}><span title={reportPeriodLabel(item.period_start, item.period_end)}>{reportPeriodShort(item.period_start, item.period_end)}</span></a>
        {/if}
      {:else if column.key === ReportColumn.STATUS}
        <Badge label={REPORT_STATUS_LABEL[item.status]} tone={REPORT_STATUS_TONE[item.status]} />
      {:else if column.key === ReportColumn.UPDATED}
        <span title={formatSchoolDateTime(item.updated_at, SCHOOL_TIME_ZONE)}>{reportCell(item, column.key)}</span>
      {:else}
        {reportCell(item, column.key)}
      {/if}
    {/snippet}
    {#snippet footer()}
      <Pagination {id} {slice} {pageSize} {onpage} {onpagesize} />
    {/snippet}
  </Table>
{/if}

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
