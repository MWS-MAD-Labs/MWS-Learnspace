<script lang="ts">
  import StrategyTable from "./StrategyTable.svelte";
  import { InlineLoader } from "#lib/components/ui/index.ts";
  import { LoadStatus } from "#lib/constants/academic.ts";
  import { InterventionStepText } from "#lib/constants/copy.ts";
  import type { MtssInterventionFormState } from "#lib/stores/mtss-intervention-form.svelte.ts";

  let { intake, error }: { intake: MtssInterventionFormState; error?: string } = $props();

</script>

{#if intake.strategyStatus === LoadStatus.LOADING}
  <InlineLoader label={InterventionStepText.STRATEGY_LOADING} />
{:else if intake.strategies.length === 0}
  <p class="muted">{InterventionStepText.STRATEGY_NONE}</p>
{:else}
  <StrategyTable id="intervention-strategy" strategies={intake.strategies} selected={intake.form.strategy_ids} ontoggle={(id) => intake.toggleStrategy(id)} />
  <p class="muted">{(intake.rule?.minStrategies ?? 0) > 0 ? InterventionStepText.STRATEGY_NOTE_MIN : InterventionStepText.STRATEGY_NOTE_ANY}</p>
{/if}
{#if error}
  <p class="error" role="alert">{error}</p>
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
</style>
