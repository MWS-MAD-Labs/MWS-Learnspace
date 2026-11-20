<script lang="ts">
  import { ChoiceCards } from "#lib/components/ui/index.ts";
  import { InterventionStepText } from "#lib/constants/copy.ts";
  import type { MtssInterventionFormState } from "#lib/stores/mtss-intervention-form.svelte.ts";
  import { FREQUENCY_LABEL, TIERS, TIER_ABOUT, TIER_LABEL, TIER_RULES } from "#lib/utils/mtss-intervention.ts";

  let { intake, error }: { intake: MtssInterventionFormState; error?: string } = $props();

  const options = TIERS.map((tier) => ({ value: tier, label: TIER_LABEL[tier], detail: TIER_ABOUT[tier] }));
  const rows = [
    { label: InterventionStepText.ROW_DURATION, of: (tier: (typeof TIERS)[number]) => `${TIER_RULES[tier].durations.join(" / ")} ${InterventionStepText.WEEKS}` },
    { label: InterventionStepText.ROW_CHECK_IN, of: (tier: (typeof TIERS)[number]) => TIER_RULES[tier].frequencies.map((frequency) => FREQUENCY_LABEL[frequency]).join(" / ") },
    { label: InterventionStepText.ROW_DATA, of: (tier: (typeof TIERS)[number]) => (TIER_RULES[tier].needsMeasure ? InterventionStepText.RULE_DATA_REQUIRED : InterventionStepText.RULE_DATA_OPTIONAL) },
    { label: InterventionStepText.ROW_STRATEGIES, of: (tier: (typeof TIERS)[number]) => (TIER_RULES[tier].minStrategies > 0 ? InterventionStepText.RULE_STRATEGIES_MIN : InterventionStepText.RULE_STRATEGIES_ANY) },
    { label: InterventionStepText.ROW_SAFETY, of: (tier: (typeof TIERS)[number]) => (TIER_RULES[tier].needsSafetyScreen ? InterventionStepText.RULE_SAFETY_YES : InterventionStepText.RULE_SAFETY_NO) },
  ];
</script>

<ChoiceCards id="intervention-tier" legend={InterventionStepText.TIER_LEGEND} {options} value={intake.form.tier ?? undefined} onchange={(value) => intake.setTier(value)} minWidth="12rem" />
{#if error}
  <p class="error" role="alert">{error}</p>
{/if}

<div class="wrap">
  <table>
    <caption>{InterventionStepText.COMPARE_LABEL}</caption>
    <thead>
      <tr>
        <th scope="col"><span class="visually-hidden">{InterventionStepText.COMPARE_LABEL}</span></th>
        {#each TIERS as tier (tier)}
          <th scope="col" class:chosen={intake.form.tier === tier}>{TIER_LABEL[tier]}</th>
        {/each}
      </tr>
    </thead>
    <tbody>
      {#each rows as row (row.label)}
        <tr>
          <th scope="row">{row.label}</th>
          {#each TIERS as tier (tier)}
            <td class:chosen={intake.form.tier === tier}>{row.of(tier)}</td>
          {/each}
        </tr>
      {/each}
    </tbody>
  </table>
</div>

<style lang="scss">
  .error {
    margin: var(--space-2) 0 0;
    color: var(--color-danger);
    font-size: var(--text-sm);
  }

  .wrap {
    overflow-x: auto;
    border: 1px solid var(--color-border-subtle);
    border-radius: var(--radius-lg);
  }

  table {
    width: 100%;
    border-collapse: collapse;
  }

  caption,
  .visually-hidden {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip-path: inset(50%);
  }

  th,
  td {
    padding: var(--space-3) var(--space-4);
    border-top: 1px solid var(--color-border-subtle);
    text-align: left;
  }

  thead th {
    border-top: 0;
    background: var(--color-surface-sunken);
    font-weight: 600;
  }

  tbody th {
    color: var(--color-text-muted);
    font-weight: 500;
  }

  .chosen {
    background: var(--color-surface-sunken);
    color: var(--color-primary);
  }

  td.chosen {
    color: var(--color-text);
    background: var(--color-surface-sunken);
  }
</style>
