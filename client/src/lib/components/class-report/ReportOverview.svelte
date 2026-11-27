<script lang="ts">
  import { Badge, EmptyState, Table } from "#lib/components/ui/index.ts";
  import { ClassReportText, PROGRESS_LABEL } from "#lib/constants/class-report.ts";
  import { TableAlignment, type TableColumn } from "#lib/constants/ui.ts";
  import { HOMEROOM_PART, type ClassReportState } from "#lib/stores/class-report.svelte.ts";
  import { progressTone } from "#lib/utils/class-report.ts";
  import type { ReportOverview } from "#lib/validation/class-report.ts";

  let { state, overview }: { state: ClassReportState; overview: ReportOverview } = $props();

  type Row = ReportOverview["students"][number];
  const columns = $derived<TableColumn[]>([
    { key: "student", label: ClassReportText.STUDENT },
    ...overview.subjects.map((subject) => ({ key: subject.id, label: subject.name, align: TableAlignment.CENTER })),
    { key: HOMEROOM_PART, label: ClassReportText.HOMEROOM, align: TableAlignment.CENTER },
  ]);
</script>

<section aria-labelledby="report-overview-title">
  <h2 id="report-overview-title">{ClassReportText.OVERVIEW_TITLE}</h2>
  {#if overview.students.length === 0}
    <EmptyState title={ClassReportText.NO_STUDENTS} />
  {:else if overview.subjects.length === 0}
    <EmptyState title={ClassReportText.NO_SUBJECTS} />
  {:else}
    <Table {columns} rows={overview.students} rowKey={(row: Row) => row.id} caption={ClassReportText.OVERVIEW_TITLE} stackOnMobile={false}>
      {#snippet header(column)}
        {#if column.key === "student" || column.key === HOMEROOM_PART}
          {column.label}
        {:else}
          <button type="button" class="link" onclick={() => state.editSubject(column.key)}>{column.label}</button>
        {/if}
      {/snippet}
      {#snippet cell(row: Row, column: TableColumn)}
        {#if column.key === "student"}
          {row.full_name}
        {:else}
          {@const progress = column.key === HOMEROOM_PART ? row.homeroom : (row.subjects[column.key] ?? "EMPTY")}
          <button type="button" class="link" onclick={() => state.editStudent(row.id, column.key)}>
            <Badge label={PROGRESS_LABEL[progress as keyof typeof PROGRESS_LABEL]} tone={progressTone(progress as keyof typeof PROGRESS_LABEL)} />
          </button>
        {/if}
      {/snippet}
    </Table>
  {/if}
</section>

<style lang="scss">
  h2 {
    margin-block-end: var(--space-3);
    font-size: var(--text-lg);
  }

  .link {
    padding: 0;
    border: 0;
    background: none;
    color: inherit;
    font: inherit;
    font-weight: 500;
    cursor: pointer;

    &:hover {
      text-decoration: underline;
    }
  }
</style>
