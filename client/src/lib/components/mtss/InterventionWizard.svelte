<script lang="ts">
  import InterventionAreaStep from "./InterventionAreaStep.svelte";
  import InterventionGoalStep from "./InterventionGoalStep.svelte";
  import InterventionReview from "./InterventionReview.svelte";
  import InterventionSafetyStep from "./InterventionSafetyStep.svelte";
  import InterventionScheduleStep from "./InterventionScheduleStep.svelte";
  import InterventionStrategyStep from "./InterventionStrategyStep.svelte";
  import InterventionStudentStep from "./InterventionStudentStep.svelte";
  import InterventionSummary from "./InterventionSummary.svelte";
  import InterventionTierStep from "./InterventionTierStep.svelte";
  import { Button, Card, Stepper } from "#lib/components/ui/index.ts";
  import { ButtonLabel, InterventionStepText, InterventionText } from "#lib/constants/copy.ts";
  import { MtssInterventionStep } from "#lib/constants/mtss.ts";
  import { ButtonType, ButtonVariant } from "#lib/constants/ui.ts";
  import type { MtssInterventionFormState } from "#lib/stores/mtss-intervention-form.svelte.ts";
  import { STEP_HINT, canGoToStep } from "#lib/utils/mtss-intervention.ts";

  let { intake, today, oncancel, onsubmit }: { intake: MtssInterventionFormState; today: string; oncancel: () => void; onsubmit: () => void } = $props();

  const errors = $derived(intake.visibleErrors);
  const title = $derived(intake.steps.find((entry) => entry.value === intake.step)?.label ?? "");
</script>

<form
  id="intervention-form"
  class="wizard"
  class:wide={intake.isLast}
  onsubmit={(event) => {
    event.preventDefault();
    if (intake.isLast) onsubmit();
  }}
>
  <aside class="rail">
    <Card>
      <Stepper label={InterventionStepText.STEPS_LABEL} steps={intake.steps} current={intake.step} reachable={(step) => canGoToStep(intake.form, intake.goal, intake.step, step)} ongo={(step) => intake.goTo(step)} />
    </Card>
  </aside>

  <div class="main">
    <Card>
      <div class="body">
        <h2>{InterventionStepText.STEP} {intake.stepNumber} {InterventionStepText.OF} {intake.steps.length}: {title}</h2>
        {#if STEP_HINT[intake.step]}
          <p class="hint">{STEP_HINT[intake.step]}</p>
        {/if}
        {#if intake.notice}
          <p class="notice" role="status">{intake.notice}</p>
        {/if}

        {#if intake.step === MtssInterventionStep.STUDENT}
          <InterventionStudentStep {intake} error={errors.student} />
        {:else if intake.step === MtssInterventionStep.FOCUS_AREA}
          <InterventionAreaStep {intake} error={errors.focus_area} />
        {:else if intake.step === MtssInterventionStep.TIER}
          <InterventionTierStep {intake} error={errors.tier} />
        {:else if intake.step === MtssInterventionStep.GOAL}
          <InterventionGoalStep {intake} {errors} />
        {:else if intake.step === MtssInterventionStep.STRATEGY}
          <InterventionStrategyStep {intake} error={errors.strategies} />
        {:else if intake.step === MtssInterventionStep.SCHEDULE}
          <InterventionScheduleStep {intake} {errors} {today} />
        {:else if intake.step === MtssInterventionStep.SAFETY}
          <InterventionSafetyStep {intake} {errors} />
        {:else}
          <InterventionReview {intake} {today} />
        {/if}

        {#if intake.refusal}
          <p class="refusal" role="alert">{intake.refusal}</p>
        {/if}
        <div class="buttons">
          <Button label={ButtonLabel.CANCEL} variant={ButtonVariant.GHOST} onclick={oncancel} />
          <span class="spacer"></span>
          {#if !intake.isFirst}
            <Button label={InterventionStepText.BACK} variant={ButtonVariant.OUTLINE} onclick={() => intake.back()} />
          {/if}
          {#if intake.isLast}
            <Button label={InterventionText.START} type={ButtonType.SUBMIT} loading={intake.saving} disabled={!intake.canSubmit} />
          {:else}
            <Button label={InterventionStepText.NEXT} disabled={!intake.canNext} onclick={() => intake.next()} />
          {/if}
        </div>
      </div>
    </Card>
  </div>

  {#if !intake.isLast}
    <aside class="side">
      <Card>
        <div class="body">
          <h3>{InterventionStepText.SUMMARY}</h3>
          <InterventionSummary {intake} {today} />
        </div>
      </Card>
    </aside>
  {/if}
</form>

<style lang="scss">
  // The steps down the side, the step in the middle, and what was chosen so far on the right. The review step has its own
  // summary, so it gives that column to the step.
  .wizard {
    display: grid;
    grid-template-columns: 14rem minmax(0, 1fr) 20rem;
    gap: var(--space-4);
    align-items: start;

    &.wide {
      grid-template-columns: 14rem minmax(0, 1fr);
    }

    @media (max-width: 70rem) {
      grid-template-columns: minmax(0, 1fr);

      &.wide {
        grid-template-columns: minmax(0, 1fr);
      }
    }
  }

  .rail,
  .side {
    position: sticky;
    top: var(--space-4);

    @media (max-width: 70rem) {
      position: static;
    }
  }

  .rail :global(.body),
  .rail :global(.card) {
    padding: var(--space-3);
  }

  .body {
    display: flex;
    flex-direction: column;
    gap: var(--space-4);
  }

  h2,
  h3 {
    margin: 0;
    font-size: var(--text-md);
  }

  .hint {
    margin: calc(-1 * var(--space-2)) 0 0;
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
    gap: var(--space-2);
  }

  .spacer {
    flex: 1;
  }
</style>
