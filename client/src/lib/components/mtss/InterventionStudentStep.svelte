<script lang="ts">
  import { Button, InlineLoader, SearchInput, Table } from "#lib/components/ui/index.ts";
  import { GENDER_LABEL, LoadStatus } from "#lib/constants/academic.ts";
  import { ClassText, InterventionStepText } from "#lib/constants/copy.ts";
  import { LIMITS } from "#lib/constants/limits.ts";
  import { InterventionPickColumn } from "#lib/constants/mtss.ts";
  import { ButtonVariant, type TableColumn } from "#lib/constants/ui.ts";
  import type { MtssInterventionFormState } from "#lib/stores/mtss-intervention-form.svelte.ts";

  let { intake, error }: { intake: MtssInterventionFormState; error?: string } = $props();

  const columns: readonly TableColumn[] = [
    { key: InterventionPickColumn.NAME, label: InterventionStepText.COLUMN_NAME },
    { key: InterventionPickColumn.NIS, label: InterventionStepText.COLUMN_NIS },
    { key: InterventionPickColumn.GRADE, label: InterventionStepText.COLUMN_GRADE },
    { key: InterventionPickColumn.GENDER, label: InterventionStepText.COLUMN_GENDER },
    { key: InterventionPickColumn.ACTION, label: InterventionStepText.PICK_STUDENT, accessibleLabel: InterventionStepText.PICK_STUDENT },
  ];
</script>

{#if intake.chosen}
  <div class="chosen" role="group" aria-label={InterventionStepText.CHOSEN}>
    <div>
      <p class="name">{intake.chosen.full_name}</p>
      <p class="muted">{intake.chosen.grade?.name ?? ClassText.EMPTY_VALUE}</p>
      <p class="muted">{GENDER_LABEL[intake.chosen.gender]}</p>
    </div>
    <Button label={InterventionStepText.CHANGE_STUDENT} variant={ButtonVariant.OUTLINE} onclick={() => intake.changeStudent()} />
  </div>
{:else}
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
    {:else if intake.students.length === 0}
      <p class="muted">{InterventionStepText.NO_STUDENT}</p>
    {:else}
      <Table {columns} rows={intake.students} rowKey={(student) => student.id} caption={InterventionStepText.CHOOSE_CAPTION}>
        {#snippet cell(student, column)}
          {#if column.key === InterventionPickColumn.NAME}
            <span class="name">{student.full_name}</span>
          {:else if column.key === InterventionPickColumn.NIS}
            {student.nis ?? ClassText.EMPTY_VALUE}
          {:else if column.key === InterventionPickColumn.GRADE}
            {student.grade?.name ?? ClassText.EMPTY_VALUE}
          {:else if column.key === InterventionPickColumn.GENDER}
            {GENDER_LABEL[student.gender]}
          {:else}
            <Button label="{InterventionStepText.PICK_STUDENT} {student.full_name}" variant={ButtonVariant.OUTLINE} onclick={() => intake.chooseStudent(student)} />
          {/if}
        {/snippet}
      </Table>
    {/if}
    {#if error}
      <p class="error" role="alert">{error}</p>
    {/if}
  </div>
{/if}

<style lang="scss">
  .picker {
    display: flex;
    flex-direction: column;
    gap: var(--space-3);
  }

  .chosen {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-3);
    padding: var(--space-3) var(--space-4);
    border: 1px solid var(--color-border);
    border-radius: var(--radius-md);
    background: var(--color-surface-sunken);
  }

  .name {
    margin: 0;
    font-weight: 500;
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
