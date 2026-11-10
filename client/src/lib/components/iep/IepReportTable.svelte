<script lang="ts">
  import { Badge, EmptyState, Pagination, Table } from "#lib/components/ui/index.ts";
  import { SCHOOL_TIME_ZONE } from "#lib/constants/attendance.ts";
  import { iepReportRoute } from "#lib/constants/routes.ts";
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
  };

  let { id, items, columns, caption, empty, slice, pageSize, onpage, onpagesize }: Props = $props();
</script>

{#if slice.total === 0}
  <EmptyState title={empty} />
{:else}
  <Table {columns} rows={items} rowKey={(item) => item.id} {caption}>
    {#snippet cell(item, column)}
      {#if column.key === ReportColumn.STUDENT}
        {item.student.full_name}
      {:else if column.key === ReportColumn.PERIOD}
        <a class="link" href={iepReportRoute(item.student.id, item.id)}><span title={reportPeriodLabel(item.report_type, item.period_start, item.period_end)}>{reportPeriodShort(item.report_type, item.period_start, item.period_end)}</span></a>
      {:else if column.key === ReportColumn.STATUS}
        <Badge label={REPORT_STATUS_LABEL[item.status]} tone={REPORT_STATUS_TONE[item.status]} />
      {:else if column.key === ReportColumn.UPDATED}
        <span title={formatSchoolDateTime(item.updated_at, SCHOOL_TIME_ZONE)}>{reportCell(item, column.key)}</span>
      {:else}
        {reportCell(item, column.key)}
      {/if}
    {/snippet}
  </Table>
  <Pagination {id} {slice} {pageSize} {onpage} {onpagesize} />
{/if}

<style lang="scss">
  .link {
    color: var(--color-text);
    font-weight: 500;
    text-decoration: underline;
    text-underline-offset: 2px;
  }
</style>
