<script lang="ts">
  import { Checkbox, InlineLoader, Table } from "#lib/components/ui/index.ts";
  import { LoadStatus } from "#lib/constants/academic.ts";
  import { ClassText, InterventionStepText } from "#lib/constants/copy.ts";
  import { LIMITS } from "#lib/constants/limits.ts";
  import { StrategyPickColumn } from "#lib/constants/mtss.ts";
  import type { TableColumn } from "#lib/constants/ui.ts";
  import type { MtssInterventionFormState } from "#lib/stores/mtss-intervention-form.svelte.ts";

  let { intake, error }: { intake: MtssInterventionFormState; error?: string } = $props();

  const full = $derived(intake.form.strategy_ids.length >= LIMITS.MTSS_STRATEGIES_MAX);
  const columns: readonly TableColumn[] = [
    { key: StrategyPickColumn.PICK, label: "", accessibleLabel: InterventionStepText.COLUMN_PICK, width: "3rem" },
    { key: StrategyPickColumn.NAME, label: InterventionStepText.COLUMN_STRATEGY },
    { key: StrategyPickColumn.OVERVIEW, label: InterventionStepText.COLUMN_OVERVIEW },
    { key: StrategyPickColumn.DURATION, label: InterventionStepText.COLUMN_DURATION },
    { key: StrategyPickColumn.FORMAT, label: InterventionStepText.COLUMN_FORMAT },
  ];
</script>

{#if intake.strategyStatus === LoadStatus.LOADING}
  <InlineLoader label={InterventionStepText.STRATEGY_LOADING} />
{:else if intake.strategies.length === 0}
  <p class="muted">{InterventionStepText.STRATEGY_NONE}</p>
{:else}
  <Table {columns} rows={intake.strategies} rowKey={(strategy) => strategy.id} caption={InterventionStepText.STRATEGIES_TITLE} stackOnMobile={false}>
    {#snippet cell(strategy, column)}
      {#if column.key === StrategyPickColumn.PICK}
        {@const checked = intake.form.strategy_ids.includes(strategy.id)}
        <Checkbox id="intervention-strategy-{strategy.id}" label={strategy.name} hideLabel {checked} disabled={full && !checked} onchange={() => intake.toggleStrategy(strategy.id)} />
      {:else if column.key === StrategyPickColumn.NAME}
        {strategy.name}
      {:else if column.key === StrategyPickColumn.OVERVIEW}
        {strategy.overview}
      {:else if column.key === StrategyPickColumn.DURATION}
        {strategy.duration_minutes ? `${strategy.duration_minutes} ${InterventionStepText.STRATEGY_MINUTES}` : ClassText.EMPTY_VALUE}
      {:else}
        {strategy.group_friendly ? InterventionStepText.FORMAT_GROUP : InterventionStepText.FORMAT_INDIVIDUAL}
      {/if}
    {/snippet}
  </Table>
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
