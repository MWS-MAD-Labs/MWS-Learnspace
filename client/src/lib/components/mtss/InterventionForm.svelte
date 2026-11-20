<script lang="ts">
  import InterventionAreaStep from "./InterventionAreaStep.svelte";
  import InterventionGoalStep from "./InterventionGoalStep.svelte";
  import InterventionSafetyStep from "./InterventionSafetyStep.svelte";
  import InterventionScheduleStep from "./InterventionScheduleStep.svelte";
  import InterventionStrategyStep from "./InterventionStrategyStep.svelte";
  import InterventionStudentStep from "./InterventionStudentStep.svelte";
  import InterventionTierStep from "./InterventionTierStep.svelte";
  import { Button, Card } from "#lib/components/ui/index.ts";
  import { ButtonLabel, InterventionStepText, InterventionText } from "#lib/constants/copy.ts";
  import { InterventionSection } from "#lib/constants/mtss.ts";
  import { ButtonType, ButtonVariant } from "#lib/constants/ui.ts";
  import type { MtssInterventionFormState } from "#lib/stores/mtss-intervention-form.svelte.ts";

  let { intake, today, oncancel, onsubmit }: { intake: MtssInterventionFormState; today: string; oncancel: () => void; onsubmit: () => void } = $props();

  const errors = $derived(intake.visibleErrors);
  // The parts that must be filled in: a strategy only when the tier asks for one, and the safety screen comes with its answers.
  const isRequired = (section: InterventionSection) =>
    section === InterventionSection.STUDENT || section === InterventionSection.FOCUS_AREA || section === InterventionSection.TIER || section === InterventionSection.GOAL || (section === InterventionSection.STRATEGY && intake.strategyRequired);
</script>

<form
  id="intervention-form"
  aria-label={InterventionStepText.FORM_LABEL}
  onsubmit={(event) => {
    event.preventDefault();
    onsubmit();
  }}
>
  <Card>
    <div class="sections">
      {#each intake.sections as section (section.value)}
        <section class="section" aria-labelledby="intervention-section-{section.value}">
          <h2 id="intervention-section-{section.value}" class:required={isRequired(section.value)}>{section.label}</h2>
          {#if section.value === InterventionSection.STUDENT}
            <InterventionStudentStep {intake} />
          {:else if section.value === InterventionSection.FOCUS_AREA}
            <InterventionAreaStep {intake} />
          {:else if section.value === InterventionSection.TIER}
            <InterventionTierStep {intake} />
          {:else if section.value === InterventionSection.GOAL}
            {#if intake.notice}
              <p class="notice" role="status">{intake.notice}</p>
            {/if}
            {#if intake.ready}
              <InterventionGoalStep {intake} {errors} />
            {:else}
              <p class="muted">{InterventionStepText.NEED_AREA_TIER}</p>
            {/if}
          {:else if section.value === InterventionSection.STRATEGY}
            {#if intake.ready}
              <InterventionStrategyStep {intake} />
            {:else}
              <p class="muted">{InterventionStepText.NEED_AREA_TIER}</p>
            {/if}
          {:else if section.value === InterventionSection.SCHEDULE}
            {#if intake.rule}
              <InterventionScheduleStep {intake} {errors} {today} />
            {:else}
              <p class="muted">{InterventionStepText.NEED_TIER}</p>
            {/if}
          {:else}
            <InterventionSafetyStep {intake} {errors} />
          {/if}
        </section>
      {/each}

      <p class="muted">{InterventionStepText.REQUIRED_NOTE}</p>

      {#if intake.refusal}
        <p class="refusal" role="alert">{intake.refusal}</p>
      {/if}
      <div class="buttons">
        <Button label={ButtonLabel.CANCEL} variant={ButtonVariant.OUTLINE} onclick={oncancel} />
        <Button label={InterventionText.START} type={ButtonType.SUBMIT} loading={intake.saving} disabled={!intake.canSubmit} />
      </div>
    </div>
  </Card>
</form>

<style lang="scss">
  .sections {
    display: flex;
    flex-direction: column;
    font-size: var(--text-sm);
  }

  .section {
    display: flex;
    flex-direction: column;
    gap: var(--space-4);
    padding: var(--space-5) 0;
    border-top: 1px solid var(--color-border-subtle);

    &:first-child {
      padding-top: 0;
      border-top: 0;
    }
  }

  h2 {
    margin: 0;
    font-size: var(--text-md);

    &.required::after {
      color: var(--color-danger);
      content: " *";
    }
  }

  .muted {
    margin: 0;
    color: var(--color-text-muted);
    font-size: var(--text-sm);
  }

  .notice {
    margin: 0;
    padding: var(--space-2) var(--space-3);
    border-radius: var(--radius-md);
    background: var(--color-surface-sunken);
    font-size: var(--text-sm);
  }

  .refusal {
    margin: 0;
    color: var(--color-danger);
    font-size: var(--text-sm);
  }

  .buttons {
    display: flex;
    justify-content: flex-end;
    gap: var(--space-2);
    padding-top: var(--space-5);
    border-top: 1px solid var(--color-border-subtle);
  }
</style>
