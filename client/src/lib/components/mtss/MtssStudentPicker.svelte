<script lang="ts">
  import { Button, InlineLoader, SearchInput } from "#lib/components/ui/index.ts";
  import { LoadStatus } from "#lib/constants/academic.ts";
  import { MtssWizardText } from "#lib/constants/copy.ts";
  import { LIMITS } from "#lib/constants/limits.ts";
  import { ButtonVariant } from "#lib/constants/ui.ts";
  import type { MtssCaseFormState } from "#lib/stores/mtss-case-form.svelte.ts";

  let { intake, error }: { intake: MtssCaseFormState; error?: string } = $props();
</script>

{#if intake.chosen}
  <div class="chosen" role="group" aria-label={MtssWizardText.CHOSEN}>
    <div>
      <p class="name">{intake.chosen.full_name}</p>
      <p class="muted">{intake.chosen.class?.name ?? ""}{intake.chosen.nis ? ` (${intake.chosen.nis})` : ""}</p>
      {#if intake.chosen.open_cases.length > 0}
        <p class="muted">{MtssWizardText.OPEN_CASES}: {intake.chosen.open_cases.map((item) => item.case_number).join(" ")}</p>
      {/if}
    </div>
    <Button label={MtssWizardText.CHANGE_STUDENT} variant={ButtonVariant.OUTLINE} onclick={() => intake.changeStudent()} />
  </div>
{:else}
  <div class="picker">
    <SearchInput
      id="mtss-student-search"
      label={MtssWizardText.SEARCH_LABEL}
      placeholder={MtssWizardText.SEARCH_PLACEHOLDER}
      value={intake.query}
      maxlength={LIMITS.MTSS_SEARCH_MAX}
      clearLabel={MtssWizardText.SEARCH_CLEAR}
      hideLabel={false}
      oninput={(value) => intake.typeQuery(value)}
      onsubmit={() => intake.searchStudents()}
      onclear={() => intake.clearSearch()}
    />
    {#if intake.studentStatus === LoadStatus.LOADING}
      <InlineLoader label={MtssWizardText.SEARCH_LABEL} />
    {:else if intake.students.length === 0}
      <p class="muted">{MtssWizardText.NO_RESULT}</p>
    {:else}
      <ul class="results" aria-label={MtssWizardText.RESULTS_LABEL}>
        {#each intake.students as student (student.id)}
          <li>
            <button type="button" class="row" onclick={() => intake.chooseStudent(student)}>
              <span class="name">{student.full_name}</span>
              <span class="muted">{student.class?.name ?? ""}</span>
              {#if student.open_cases.length > 0}
                <span class="note">{MtssWizardText.OPEN_CASES}: {student.open_cases.map((item) => item.case_number).join(" ")}</span>
              {/if}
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
    display: flex;
    flex-direction: column;
    gap: var(--space-1);
    max-height: 18rem;
    margin: 0;
    padding: 0;
    overflow-y: auto;
    list-style: none;
  }

  .row {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    gap: var(--space-1) var(--space-3);
    width: 100%;
    padding: var(--space-2) var(--space-3);
    border: 1px solid var(--color-border);
    border-radius: var(--radius-md);
    background: var(--color-surface);
    color: var(--color-text);
    font: inherit;
    text-align: left;
    cursor: pointer;

    &:hover,
    &:focus-visible {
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

  .muted,
  .note {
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
