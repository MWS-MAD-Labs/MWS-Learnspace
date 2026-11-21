<script lang="ts">
  import { Checkbox, Table } from "#lib/components/ui/index.ts";
  import { ClassText, InterventionStepText } from "#lib/constants/copy.ts";
  import { LIMITS } from "#lib/constants/limits.ts";
  import { StrategyPickColumn } from "#lib/constants/mtss.ts";
  import type { TableColumn } from "#lib/constants/ui.ts";
  import type { MtssStrategy } from "#lib/validation/mtss.ts";

  // The strategies to choose from, a checkbox for each, up to the most an intervention takes.
  let { id, strategies, selected, ontoggle }: { id: string; strategies: readonly MtssStrategy[]; selected: readonly string[]; ontoggle: (strategyId: string) => void } = $props();

  const full = $derived(selected.length >= LIMITS.MTSS_STRATEGIES_MAX);
  const columns: readonly TableColumn[] = [
    { key: StrategyPickColumn.PICK, label: "", accessibleLabel: InterventionStepText.COLUMN_PICK, width: "3rem" },
    { key: StrategyPickColumn.NAME, label: InterventionStepText.COLUMN_STRATEGY },
    { key: StrategyPickColumn.OVERVIEW, label: InterventionStepText.COLUMN_OVERVIEW },
    { key: StrategyPickColumn.DURATION, label: InterventionStepText.COLUMN_DURATION },
    { key: StrategyPickColumn.FORMAT, label: InterventionStepText.COLUMN_FORMAT },
  ];
</script>

<Table {columns} rows={strategies} rowKey={(strategy) => strategy.id} caption={InterventionStepText.STRATEGIES_TITLE} stackOnMobile={false}>
  {#snippet cell(strategy, column)}
    {#if column.key === StrategyPickColumn.PICK}
      {@const checked = selected.includes(strategy.id)}
      <Checkbox id="{id}-{strategy.id}" label={strategy.name} hideLabel round {checked} disabled={full && !checked} onchange={() => ontoggle(strategy.id)} />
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
