<script lang="ts">
  import { RadioGroup } from "#lib/components/ui/index.ts";
  import { InterventionStepText } from "#lib/constants/copy.ts";
  import type { MtssInterventionFormState } from "#lib/stores/mtss-intervention-form.svelte.ts";
  import { FREQUENCY_LABEL, TIERS, TIER_ABOUT, TIER_LABEL, TIER_RULES } from "#lib/utils/mtss-intervention.ts";

  let { intake, error }: { intake: MtssInterventionFormState; error?: string } = $props();

  const options = TIERS.map((tier) => ({ value: tier, label: `${TIER_LABEL[tier]}: ${TIER_ABOUT[tier]}` }));
</script>

<RadioGroup id="intervention-tier" legend={InterventionStepText.TIER_LEGEND} {options} value={intake.form.tier ?? undefined} onchange={(value) => intake.setTier(value)} />
{#if error}
  <p class="error" role="alert">{error}</p>
{/if}

<dl class="rules" aria-label={InterventionStepText.TIER_LEGEND}>
  {#each TIERS as tier (tier)}
    {@const rule = TIER_RULES[tier]}
    <div class="tier" class:chosen={intake.form.tier === tier}>
      <dt>{TIER_LABEL[tier]}</dt>
      <dd>
        <span>{InterventionStepText.RULE_DURATION}: {rule.durations.join(", ")} {InterventionStepText.WEEKS}</span>
        <span>{InterventionStepText.RULE_FREQUENCY}: {rule.frequencies.map((frequency) => FREQUENCY_LABEL[frequency]).join(", ")}</span>
        <span>{InterventionStepText.RULE_DATA}: {rule.needsMeasure ? InterventionStepText.RULE_DATA_REQUIRED : InterventionStepText.RULE_DATA_OPTIONAL}</span>
        <span>{InterventionStepText.RULE_STRATEGIES}: {rule.minStrategies > 0 ? InterventionStepText.RULE_STRATEGIES_MIN : InterventionStepText.RULE_STRATEGIES_ANY}</span>
        <span>{InterventionStepText.RULE_SAFETY}: {rule.needsSafetyScreen ? InterventionStepText.RULE_SAFETY_YES : InterventionStepText.RULE_SAFETY_NO}</span>
      </dd>
    </div>
  {/each}
</dl>

<style lang="scss">
  .error {
    margin: var(--space-2) 0 0;
    color: var(--color-danger);
    font-size: var(--text-sm);
  }

  .rules {
    display: grid;
    gap: var(--space-3);
    margin: var(--space-4) 0 0;
  }

  .tier {
    padding: var(--space-3) var(--space-4);
    border: 1px solid var(--color-border);
    border-radius: var(--radius-md);
    background: var(--color-surface);

    &.chosen {
      border-color: var(--color-primary);
      background: var(--color-surface-sunken);
    }
  }

  dt {
    font-weight: 600;
  }

  dd {
    display: flex;
    flex-direction: column;
    gap: var(--space-1);
    margin: var(--space-1) 0 0;
    color: var(--color-text-muted);
    font-size: var(--text-sm);
  }
</style>
