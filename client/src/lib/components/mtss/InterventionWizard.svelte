<script lang="ts">
  import InterventionChips from "./InterventionChips.svelte";
  import InterventionAreaStep from "./InterventionAreaStep.svelte";
  import InterventionGoalStep from "./InterventionGoalStep.svelte";
  import InterventionReview from "./InterventionReview.svelte";
  import InterventionSafetyStep from "./InterventionSafetyStep.svelte";
  import InterventionScheduleStep from "./InterventionScheduleStep.svelte";
  import InterventionStrategyStep from "./InterventionStrategyStep.svelte";
  import InterventionStudentStep from "./InterventionStudentStep.svelte";
  import InterventionTierStep from "./InterventionTierStep.svelte";
  import { Button, Card, Stepper } from "#lib/components/ui/index.ts";
  import { ButtonLabel, InterventionStepText, InterventionText } from "#lib/constants/copy.ts";
  import { MtssInterventionStep } from "#lib/constants/mtss.ts";
  import { ButtonType, ButtonVariant } from "#lib/constants/ui.ts";
  import type { MtssInterventionFormState } from "#lib/stores/mtss-intervention-form.svelte.ts";
  import { canGoToStep } from "#lib/utils/mtss-intervention.ts";

  let { intake, today, oncancel, onsubmit }: { intake: MtssInterventionFormState; today: string; oncancel: () => void; onsubmit: () => void } = $props();

  const errors = $derived(intake.visibleErrors);
  const title = $derived(intake.steps.find((entry) => entry.value === intake.step)?.label ?? "");
</script>

<form
  id="intervention-form"
  class="wizard"
  onsubmit={(event) => {
    event.preventDefault();
    if (intake.isLast) onsubmit();
  }}
>
  <Card>
    <Stepper label={InterventionStepText.STEPS_LABEL} steps={intake.steps} current={intake.step} reachable={(step) => canGoToStep(intake.form, intake.goal, intake.step, step)} ongo={(step) => intake.goTo(step)} />
  </Card>
  {#if !intake.isLast}
    <InterventionChips {intake} />
  {/if}

  <Card>
    <div class="body">
      <h2>{InterventionStepText.STEP} {intake.stepNumber} {InterventionStepText.OF} {intake.steps.length}: {title}</h2>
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
        {#if intake.isFirst}
          <Button label={ButtonLabel.CANCEL} variant={ButtonVariant.OUTLINE} onclick={oncancel} />
        {:else}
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
</form>

<style lang="scss">
  // The steps across the top, what was chosen so far under them, and the step across the full width.
  .wizard {
    display: flex;
    flex-direction: column;
    gap: var(--space-4);
  }

  .body {
    display: flex;
    flex-direction: column;
    gap: var(--space-4);
  }

  h2 {
    margin: 0;
    font-size: var(--text-md);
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
    justify-content: space-between;
    gap: var(--space-2);
  }
</style>
