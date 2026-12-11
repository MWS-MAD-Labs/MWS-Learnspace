<script lang="ts">
  import { InlineLoader, Pagination, SearchInput, Table } from "#lib/components/ui/index.ts";
  import { GENDER_LABEL, LoadStatus } from "#lib/constants/academic.ts";
  import { ClassText, InterventionStepText } from "#lib/constants/copy.ts";
  import { LIMITS } from "#lib/constants/limits.ts";
  import { InterventionPickColumn } from "#lib/constants/mtss.ts";
  import type { TableColumn } from "#lib/constants/ui.ts";
  import type { MtssInterventionFormState } from "#lib/stores/mtss-intervention-form.svelte.ts";

  let { intake, error }: { intake: MtssInterventionFormState; error?: string } = $props();

  const columns: readonly TableColumn[] = [
    { key: InterventionPickColumn.ACTION, label: "", accessibleLabel: InterventionStepText.COLUMN_PICK, width: "3rem" },
    { key: InterventionPickColumn.NAME, label: InterventionStepText.COLUMN_NAME },
    { key: InterventionPickColumn.NIS, label: InterventionStepText.COLUMN_NIS },
    { key: InterventionPickColumn.GRADE, label: InterventionStepText.COLUMN_GRADE },
    { key: InterventionPickColumn.GENDER, label: InterventionStepText.COLUMN_GENDER },
  ];
  // The student chosen stays in the table, also when a search no longer finds them.
  const rows = $derived(intake.chosen && !intake.students.some((student) => student.id === intake.chosen!.id) ? [intake.chosen, ...intake.students] : intake.students);
</script>

{#snippet pages()}
  <Pagination id="intervention-students-pages" slice={intake.studentSlice} pageSize={intake.studentPageSize} onpage={(page) => intake.goToStudentPage(page)} onpagesize={(size) => intake.setStudentPageSize(size)} />
{/snippet}

<div class="picker">
  <SearchInput
    id="intervention-student-search"
    label={InterventionStepText.SEARCH_STUDENT}
    placeholder={InterventionStepText.SEARCH_PLACEHOLDER}
    value={intake.query}
    maxlength={LIMITS.ROSTER_SEARCH_MAX}
    clearLabel={InterventionStepText.SEARCH_CLEAR}
    hideLabel={false}
    oninput={(value) => (intake.query = value)}
    onsubmit={() => intake.searchStudents()}
    onclear={() => intake.clearSearch()}
  />
  {#if intake.studentStatus === LoadStatus.LOADING}
    <InlineLoader label={InterventionStepText.SEARCH_STUDENT} />
  {:else if rows.length === 0}
    <p class="muted">{InterventionStepText.NO_STUDENT}</p>
  {:else}
    <Table footer={intake.studentSlice ? pages : undefined} {columns} rows={rows} rowKey={(student) => student.id} caption={InterventionStepText.CHOOSE_CAPTION} stackOnMobile={false}>
      {#snippet cell(student, column)}
        {#if column.key === InterventionPickColumn.ACTION}
          <input type="radio" name="intervention-student" aria-label={student.full_name} checked={intake.form.student_id === student.id} onchange={() => intake.chooseStudent(student)} />
        {:else if column.key === InterventionPickColumn.NAME}
          {student.full_name}
        {:else if column.key === InterventionPickColumn.NIS}
          {student.nis ?? ClassText.EMPTY_VALUE}
        {:else if column.key === InterventionPickColumn.GRADE}
          {student.grade?.name ?? ClassText.EMPTY_VALUE}
        {:else}
          {GENDER_LABEL[student.gender]}
        {/if}
      {/snippet}
    </Table>
  {/if}
  {#if error}
    <p class="error" role="alert">{error}</p>
  {/if}
</div>

<style lang="scss">
  .picker {
    display: flex;
    flex-direction: column;
    gap: var(--space-3);
  }

  input[type="radio"] {
    accent-color: var(--color-primary);
  }

  .muted {
    margin: 0;
    color: var(--color-text-muted);
    font-size: var(--text-sm);
  }

  .error {
    margin: 0;
    color: var(--color-danger);
    font-size: var(--text-sm);
  }
</style>
