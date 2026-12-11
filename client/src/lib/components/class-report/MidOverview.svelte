<script lang="ts">
  import { Badge, EmptyState, Table } from "#lib/components/ui/index.ts";
  import { MidProgress, MidReportText, PeriodKind, PILLAR_LABEL } from "#lib/constants/class-report.ts";
  import { classMidReportStudentRoute } from "#lib/constants/routes.ts";
  import { BadgeTone, TableAlignment, type TableColumn } from "#lib/constants/ui.ts";
  import type { MidOverview } from "#lib/validation/mid-report.ts";

  // Every student against every activity, with how far each is. A student opens the document of the semester.
  let { classId, semesterId, overview, kind = PeriodKind.MID_SEMESTER }: { classId: string; semesterId: string; overview: MidOverview; kind?: PeriodKind } = $props();

  type Row = MidOverview["students"][number];
  const columns = $derived<TableColumn[]>([{ key: "student", label: MidReportText.STUDENT }, ...overview.activities.map((activity) => ({ key: activity.id, label: activity.name, sublabel: activity.pillar === null ? undefined : PILLAR_LABEL[activity.pillar], align: TableAlignment.CENTER }))]);
  const LABEL: Record<MidProgress, string> = { [MidProgress.EMPTY]: "Not Started", [MidProgress.PARTIAL]: "In Progress", [MidProgress.DONE]: "Done" };
  const TONE: Record<MidProgress, BadgeTone> = { [MidProgress.EMPTY]: BadgeTone.NEUTRAL, [MidProgress.PARTIAL]: BadgeTone.WARNING, [MidProgress.DONE]: BadgeTone.SUCCESS };
  const progressOf = (row: Row, key: string): MidProgress => row.activities[key] ?? MidProgress.EMPTY;
</script>

{#if overview.activities.length === 0}
  <EmptyState title={MidReportText.NO_ACTIVITIES} />
{:else}
  <Table {columns} rows={overview.students} rowKey={(row: Row) => row.id} caption={MidReportText.STUDENTS} stackOnMobile={false} stickyFirst>
    {#snippet cell(row: Row, column: TableColumn)}
      {#if column.key === "student"}
        <a href={classMidReportStudentRoute(classId, row.id, semesterId, kind)}>{row.full_name}</a>
      {:else}
        <Badge label={LABEL[progressOf(row, column.key)]} tone={TONE[progressOf(row, column.key)]} />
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
