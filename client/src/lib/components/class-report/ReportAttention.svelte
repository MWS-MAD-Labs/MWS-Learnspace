<script lang="ts">
  import ListPopover from "#lib/components/ui/ListPopover.svelte";
  import { Table } from "#lib/components/ui/index.ts";
  import { ReportProgressText } from "#lib/constants/class-report.ts";
  import { classMonthlyReportStudentRoute } from "#lib/constants/routes.ts";
  import { TableAlignment, type TableColumn } from "#lib/constants/ui.ts";
  import type { ClassProgress } from "#lib/validation/class-report.ts";

  // The students at the first level in several subjects of the month; each opens the document of the student, and the number of subjects opens their names.
  let { classId, month, attention }: { classId: string; month: string; attention: ClassProgress["attention"] } = $props();

  type Row = ClassProgress["attention"][number];
  const columns: TableColumn[] = [
    { key: "student", label: "Student" },
    { key: "subjects", label: ReportProgressText.SUBJECTS_AT_FIRST, align: TableAlignment.CENTER },
  ];
</script>

<Table {columns} rows={attention} rowKey={(row: Row) => row.student.id} caption={ReportProgressText.ATTENTION} stackOnMobile={false}>
  {#snippet cell(row: Row, column: TableColumn)}
    {#if column.key === "student"}
      <a href={classMonthlyReportStudentRoute(classId, row.student.id, month)}>{row.student.full_name}</a>
    {:else}
      <ListPopover id="attention-{row.student.id}" label={String(row.subjects.length)} dialogLabel="{ReportProgressText.SUBJECTS_LIST_LABEL} {row.student.full_name}" groups={[{ title: ReportProgressText.SUBJECTS_LIST_TITLE, items: row.subjects.map((name) => ({ label: name })) }]} />
    {/if}
  {/snippet}
</Table>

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
