<script lang="ts">
  import { Button, InlineLoader, SearchInput } from "#lib/components/ui/index.ts";
  import { GENDER_LABEL, LoadStatus } from "#lib/constants/academic.ts";
  import { ClassText, InterventionStepText } from "#lib/constants/copy.ts";
  import { LIMITS } from "#lib/constants/limits.ts";
  import { ButtonVariant } from "#lib/constants/ui.ts";
  import type { MtssInterventionFormState } from "#lib/stores/mtss-intervention-form.svelte.ts";

  let { intake, error }: { intake: MtssInterventionFormState; error?: string } = $props();
</script>

{#if intake.chosen}
  <div class="chosen" role="group" aria-label={InterventionStepText.CHOSEN}>
    <div>
      <p class="name">{intake.chosen.full_name}</p>
      <p class="muted">{intake.chosen.grade?.name ?? ClassText.EMPTY_VALUE}, {GENDER_LABEL[intake.chosen.gender]}{intake.chosen.nis ? ` (${intake.chosen.nis})` : ""}</p>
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
      <ul class="results">
        {#each intake.students as student (student.id)}
          <li>
            <button type="button" class="row" onclick={() => intake.chooseStudent(student)}>
              <span class="name">{student.full_name}</span>
              <span class="muted">{student.grade?.name ?? ""}{student.nis ? ` (${student.nis})` : ""}</span>
              <span class="muted">{GENDER_LABEL[student.gender]}</span>
            </button>
          </li>
        {/each}
      </ul>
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

  .results {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(14rem, 1fr));
    gap: var(--space-3);
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .row {
    display: flex;
    flex-direction: column;
    gap: var(--space-1);
    width: 100%;
    height: 100%;
    padding: var(--space-3) var(--space-4);
    border: 1px solid var(--color-border);
    border-radius: var(--radius-md);
    background: var(--color-surface);
    color: var(--color-text);
    font: inherit;
    text-align: left;
    cursor: pointer;

    &:hover,
    &:focus-visible {
      border-color: var(--color-primary);
      background: var(--color-surface-sunken);
    }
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
