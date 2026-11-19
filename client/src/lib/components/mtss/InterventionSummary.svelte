<script lang="ts">
  import { Badge } from "#lib/components/ui/index.ts";
  import { InterventionStepText } from "#lib/constants/copy.ts";
  import { MtssProgressMode } from "#lib/constants/mtss.ts";
  import type { MtssInterventionFormState } from "#lib/stores/mtss-intervention-form.svelte.ts";
  import { CRITERION_LABEL, FREQUENCY_LABEL, TIER_LABEL, TIER_TONE, reviewOn } from "#lib/utils/mtss-intervention.ts";
  import { shortDateLabel } from "#lib/utils/school-date.ts";

  let { intake, today }: { intake: MtssInterventionFormState; today: string } = $props();

  const form = $derived(intake.form);
  const area = $derived(intake.options?.areas.find((item) => item.id === form.focus_area_id)?.name ?? "");
  const goal = $derived(intake.goal);
  const strategies = $derived(intake.strategies.filter((item) => form.strategy_ids.includes(item.id)));
  const measure = $derived(goal && goal.mode === MtssProgressMode.QUANTITATIVE && form.baseline_value !== "" ? `${form.baseline_value} to ${form.target_value} ${goal.unit}` : "");
</script>

<dl class="summary" aria-label={InterventionStepText.SUMMARY}>
  <div>
    <dt>{InterventionStepText.STUDENT}</dt>
    <dd class:empty={!intake.chosen}>{intake.chosen ? intake.chosen.full_name : InterventionStepText.SUMMARY_EMPTY}</dd>
  </div>
  <div>
    <dt>{InterventionStepText.FOCUS_AREA}</dt>
    <dd class:empty={!area}>{area || InterventionStepText.SUMMARY_EMPTY}</dd>
  </div>
  <div>
    <dt>{InterventionStepText.TIER}</dt>
    <dd class:empty={!form.tier}>
      {#if form.tier}<Badge label={TIER_LABEL[form.tier]} tone={TIER_TONE[form.tier]} />{:else}{InterventionStepText.SUMMARY_EMPTY}{/if}
    </dd>
  </div>
  <div>
    <dt>{InterventionStepText.GOAL}</dt>
    <dd class:empty={!goal}>
      {#if goal}{goal.title}{#if measure}<span class="sub">{measure}</span>{/if}{#if form.criterion}<span class="sub">{CRITERION_LABEL[form.criterion]}</span>{/if}{:else}{InterventionStepText.SUMMARY_EMPTY}{/if}
    </dd>
  </div>
  <div>
    <dt>{InterventionStepText.STRATEGY}</dt>
    <dd class:empty={strategies.length === 0}>
      {#if strategies.length > 0}{strategies.map((item) => item.name).join(", ")}{:else}{InterventionStepText.SUMMARY_EMPTY}{/if}
    </dd>
  </div>
  <div>
    <dt>{InterventionStepText.SCHEDULE}</dt>
    <dd class:empty={form.duration_weeks === null || form.frequency === null}>
      {#if form.duration_weeks !== null && form.frequency !== null}
        {form.duration_weeks} {InterventionStepText.WEEKS}, {FREQUENCY_LABEL[form.frequency]}
        <span class="sub">{InterventionStepText.SUMMARY_REVIEW}: {shortDateLabel(reviewOn(today, form.duration_weeks))}</span>
      {:else}{InterventionStepText.SUMMARY_EMPTY}{/if}
    </dd>
  </div>
</dl>

<style lang="scss">
  .summary {
    display: flex;
    flex-direction: column;
    gap: var(--space-4);
    margin: 0;
  }

  dt {
    color: var(--color-text-muted);
    font-size: var(--text-xs);
  }

  dd {
    display: flex;
    flex-direction: column;
    gap: var(--space-1);
    align-items: flex-start;
    margin: var(--space-1) 0 0;
  }

  .empty {
    color: var(--color-text-muted);
    font-style: italic;
  }

  .sub {
    color: var(--color-text-muted);
    font-size: var(--text-sm);
  }
</style>
