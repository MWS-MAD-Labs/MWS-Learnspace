<script lang="ts">
  import { RadioGroup } from "#lib/components/ui/index.ts";
  import { InterventionStepText } from "#lib/constants/copy.ts";
  import type { MtssInterventionFormState } from "#lib/stores/mtss-intervention-form.svelte.ts";
  import { FREQUENCY_LABEL, TIERS, TIER_ABOUT, TIER_LABEL, TIER_RULES } from "#lib/utils/mtss-intervention.ts";

  let { intake, error }: { intake: MtssInterventionFormState; error?: string } = $props();

  const options = TIERS.map((tier) => ({ value: tier, label: TIER_LABEL[tier], detail: TIER_ABOUT[tier] }));
  const rule = $derived(intake.form.tier === null ? null : TIER_RULES[intake.form.tier]);
</script>

<RadioGroup id="intervention-tier" legend={InterventionStepText.TIER_LEGEND} stacked showLegend={false} {options} disabled={!intake.canChooseTier} value={intake.form.tier ?? undefined} onchange={(value) => intake.setTier(value)} />
{#if !intake.canChooseTier}
  <p class="muted">{InterventionStepText.NEED_AREA}</p>
{/if}
{#if error}
  <p class="error" role="alert">{error}</p>
{/if}

{#if rule}
  <dl class="rules" aria-label={InterventionStepText.COMPARE_LABEL}>
    <dt>{InterventionStepText.ROW_DURATION}</dt>
    <dd>{rule.durations.join(" / ")} {InterventionStepText.WEEKS}</dd>
    <dt>{InterventionStepText.ROW_CHECK_IN}</dt>
    <dd>{rule.frequencies.map((frequency) => FREQUENCY_LABEL[frequency]).join(" / ")}</dd>
    <dt>{InterventionStepText.ROW_DATA}</dt>
    <dd>{rule.needsMeasure ? InterventionStepText.RULE_DATA_REQUIRED : InterventionStepText.RULE_DATA_OPTIONAL}</dd>
    <dt>{InterventionStepText.ROW_STRATEGIES}</dt>
    <dd>{rule.minStrategies > 0 ? InterventionStepText.RULE_STRATEGIES_MIN : InterventionStepText.RULE_STRATEGIES_ANY}</dd>
    <dt>{InterventionStepText.ROW_SAFETY}</dt>
    <dd>{rule.needsSafetyScreen ? InterventionStepText.RULE_SAFETY_YES : InterventionStepText.RULE_SAFETY_NO}</dd>
  </dl>
{/if}

<style lang="scss">
  .muted {
    margin: var(--space-2) 0 0;
    color: var(--color-text-muted);
    font-size: var(--text-sm);
  }

  .error {
    margin: var(--space-2) 0 0;
    color: var(--color-danger);
    font-size: var(--text-sm);
  }

  .rules {
    display: grid;
    grid-template-columns: max-content minmax(0, 1fr);
    gap: var(--space-1) var(--space-6);
    margin: var(--space-4) 0 0;
    font-size: var(--text-sm);
  }

  dt {
    color: var(--color-text-muted);
  }

  dd {
    margin: 0;
  }
</style>
