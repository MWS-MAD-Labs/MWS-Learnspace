<script lang="ts">
  import { Badge, EmptyState, Table } from "#lib/components/ui/index.ts";
  import { ClassReportText, NO_PILLAR_LABEL, PILLAR_LABEL, PROGRESS_LABEL, ReportProgress } from "#lib/constants/class-report.ts";
  import { classMonthlyReportStudentRoute } from "#lib/constants/routes.ts";
  import { TableAlignment, type TableColumn } from "#lib/constants/ui.ts";
  import { progressTone } from "#lib/utils/class-report.ts";
  import type { ReportOverview } from "#lib/validation/class-report.ts";

  // Every student against every subject and the homeroom part, with how far each is. A student opens the document of the month.
  let { classId, overview }: { classId: string; overview: ReportOverview } = $props();

  type Row = ReportOverview["students"][number];
  const HOMEROOM = "homeroom";
  const columns = $derived<TableColumn[]>([
    { key: "student", label: ClassReportText.STUDENT },
    ...overview.subjects.map((subject) => ({ key: subject.id, label: subject.name, sublabel: subject.pillar ? PILLAR_LABEL[subject.pillar] : NO_PILLAR_LABEL, align: TableAlignment.CENTER })),
    { key: HOMEROOM, label: ClassReportText.HOMEROOM, align: TableAlignment.CENTER },
  ]);
  const progressOf = (row: Row, key: string): ReportProgress => (key === HOMEROOM ? row.homeroom : (row.subjects[key] ?? ReportProgress.EMPTY));
</script>

{#if overview.students.length === 0}
  <EmptyState title={ClassReportText.NO_STUDENTS} />
{:else if overview.subjects.length === 0}
  <EmptyState title={ClassReportText.NO_SUBJECTS} />
{:else}
  <Table {columns} rows={overview.students} rowKey={(row: Row) => row.id} caption={ClassReportText.OVERVIEW_TITLE} stackOnMobile={false} stickyFirst>
    {#snippet cell(row: Row, column: TableColumn)}
      {#if column.key === "student"}
        <a href={classMonthlyReportStudentRoute(classId, row.id, overview.month)}>{row.full_name}</a>
      {:else}
        <Badge label={PROGRESS_LABEL[progressOf(row, column.key)]} tone={progressTone(progressOf(row, column.key))} />
      {/if}
    {/snippet}
  </Table>
{/if}

<style lang="scss">
  a {
    color: var(--color-primary);
    font-weight: 500;
    text-decoration: none;

    &:hover {
      text-decoration: underline;
    }
  }
</style>
