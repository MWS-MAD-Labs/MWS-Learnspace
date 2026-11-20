<script lang="ts">
  import { InlineLoader, RadioGroup, TextInput } from "#lib/components/ui/index.ts";
  import { LoadStatus } from "#lib/constants/academic.ts";
  import { InterventionStepText } from "#lib/constants/copy.ts";
  import { LIMITS } from "#lib/constants/limits.ts";
  import { MtssDirection, MtssProgressMode, MtssSignal } from "#lib/constants/mtss.ts";
  import { InputType } from "#lib/constants/ui.ts";
  import type { MtssInterventionFormState } from "#lib/stores/mtss-intervention-form.svelte.ts";
  import { CRITERION_LABEL, SIGNAL_LABEL } from "#lib/utils/mtss-intervention.ts";
  import type { InterventionFormErrors } from "#lib/utils/mtss-intervention.ts";

  let { intake, errors }: { intake: MtssInterventionFormState; errors: InterventionFormErrors } = $props();

  const measure = (goal: { mode: MtssProgressMode; unit: string | null; direction: MtssDirection | null }) =>
    goal.mode === MtssProgressMode.QUANTITATIVE
      ? `${InterventionStepText.GOAL_NUMBER}: ${goal.unit}, ${goal.direction === MtssDirection.LOWER_IS_BETTER ? InterventionStepText.GOAL_LOWER : InterventionStepText.GOAL_HIGHER}`
      : InterventionStepText.GOAL_LEVEL;
  const goalOptions = $derived(intake.goals.map((goal) => ({ value: goal.id, label: goal.title, detail: measure(goal) })));
  const signals = Object.values(MtssSignal).map((signal) => ({ value: signal, label: SIGNAL_LABEL[signal] }));
  const criteria = $derived((intake.goal?.criteria ?? []).map((criterion) => ({ value: criterion, label: CRITERION_LABEL[criterion] })));
</script>

{#if intake.goalStatus === LoadStatus.LOADING}
  <InlineLoader label={InterventionStepText.GOAL_LOADING} />
{:else if goalOptions.length === 0}
  <p class="muted">{InterventionStepText.GOAL_NONE}</p>
{:else}
  <RadioGroup id="intervention-goal" legend={InterventionStepText.GOAL_LEGEND} stacked showLegend={false} options={goalOptions} value={intake.form.goal_template_id === "" ? undefined : intake.form.goal_template_id} onchange={(id) => intake.chooseGoal(intake.goals.find((goal) => goal.id === id)!)} />
  {#if errors.goal}
    <p class="error" role="alert">{errors.goal}</p>
  {/if}

  {#if intake.goal}
    <div class="measure">
      {#if intake.goal.mode === MtssProgressMode.QUANTITATIVE}
        <div class="pair">
          <TextInput
            id="intervention-baseline"
            label="{InterventionStepText.BASELINE} ({intake.goal.unit})"
          required={intake.measureRequired}
            type={InputType.NUMBER}
            min={0}
            max={LIMITS.MTSS_VALUE_MAX}
            value={intake.form.baseline_value}
            error={errors.baseline}
            oninput={(value) => intake.set("baseline_value", value)}
          />
          <TextInput
            id="intervention-target"
            label="{InterventionStepText.TARGET} ({intake.goal.unit})"
          required={intake.measureRequired}
            type={InputType.NUMBER}
            min={0}
            max={LIMITS.MTSS_VALUE_MAX}
            value={intake.form.target_value}
            error={errors.target}
            oninput={(value) => intake.set("target_value", value)}
          />
        </div>
      {:else}
        <RadioGroup id="intervention-level" legend={InterventionStepText.BASELINE_LEVEL} stacked required={intake.measureRequired} options={signals} value={intake.form.baseline_signal ?? undefined} onchange={(signal) => intake.setBaselineSignal(signal)} />
        {#if errors.level}
          <p class="error" role="alert">{errors.level}</p>
        {/if}
      {/if}
      <RadioGroup id="intervention-criterion" legend={InterventionStepText.CRITERION} stacked required options={criteria} value={intake.form.criterion ?? undefined} onchange={(criterion) => intake.setCriterion(criterion)} />
      {#if errors.criterion}
        <p class="error" role="alert">{errors.criterion}</p>
      {/if}
    </div>
  {/if}
{/if}

<style lang="scss">
  .measure {
    display: flex;
    flex-direction: column;
    gap: var(--space-4);
    margin-top: var(--space-4);
  }

  .pair {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: var(--space-3);
  }

  .muted {
    margin: 0;
    color: var(--color-text-muted);
    font-size: var(--text-sm);
  }

  .error {
    margin: var(--space-2) 0 0;
    color: var(--color-danger);
    font-size: var(--text-sm);
  }
</style>
