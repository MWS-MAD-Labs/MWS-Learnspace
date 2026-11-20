<script lang="ts">
  import { InterventionStepText } from "#lib/constants/copy.ts";
  import { MtssProgressMode } from "#lib/constants/mtss.ts";
  import type { MtssInterventionFormState } from "#lib/stores/mtss-intervention-form.svelte.ts";
  import { FREQUENCY_LABEL, TIER_LABEL } from "#lib/utils/mtss-intervention.ts";

  let { intake }: { intake: MtssInterventionFormState } = $props();

  const form = $derived(intake.form);
  const area = $derived(intake.options?.areas.find((item) => item.id === form.focus_area_id)?.name ?? "");
  const goal = $derived(intake.goal);
  const strategies = $derived(intake.strategies.filter((item) => form.strategy_ids.includes(item.id)));
  const measure = $derived(goal && goal.mode === MtssProgressMode.QUANTITATIVE && form.baseline_value !== "" ? `${form.baseline_value} to ${form.target_value} ${goal.unit}` : "");
  // What was chosen so far, one chip for each value. What is still to come shows as the name of its step.
  const chips = $derived([
    { key: "student", text: intake.chosen?.full_name ?? InterventionStepText.STUDENT, done: intake.chosen !== null },
    { key: "area", text: area || InterventionStepText.FOCUS_AREA, done: area !== "" },
    { key: "tier", text: form.tier ? TIER_LABEL[form.tier] : InterventionStepText.TIER, done: form.tier !== null },
    { key: "goal", text: goal?.title ?? InterventionStepText.GOAL, done: goal !== null },
    ...(measure ? [{ key: "measure", text: measure, done: true }] : []),
    ...(strategies.length > 0 ? strategies.map((item) => ({ key: `strategy-${item.id}`, text: item.name, done: true })) : [{ key: "strategy", text: InterventionStepText.STRATEGY, done: false }]),
    ...(form.duration_weeks !== null && form.frequency !== null
      ? [
          { key: "weeks", text: `${form.duration_weeks} ${InterventionStepText.WEEKS}`, done: true },
          { key: "frequency", text: FREQUENCY_LABEL[form.frequency], done: true },
        ]
      : [{ key: "schedule", text: InterventionStepText.SCHEDULE, done: false }]),
  ]);
</script>

<ul class="chips" aria-label={InterventionStepText.SUMMARY}>
  {#each chips as chip (chip.key)}
    <li class="chip" class:todo={!chip.done}>{chip.text}</li>
  {/each}
</ul>

<style lang="scss">
  .chips {
    display: flex;
    flex-wrap: wrap;
    gap: var(--space-2);
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .chip {
    padding: var(--space-1) var(--space-3);
    border-radius: var(--radius-md);
    background: var(--color-surface-sunken);
    font-size: var(--text-sm);

    &.todo {
      color: var(--color-text-muted);
      font-style: italic;
    }
  }
</style>
