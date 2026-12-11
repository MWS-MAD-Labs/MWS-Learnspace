<script lang="ts">
    import { Badge, ActionsMenu, ListPopover, Pagination, Table } from "#lib/components/ui/index.ts";
  import { CatalogText, ClassText, FocusAreaText, InterventionStepText, StrategyCatalogText } from "#lib/constants/copy.ts";
  import { StrategyColumn } from "#lib/constants/mtss.ts";
  import { BadgeTone, type TableColumn } from "#lib/constants/ui.ts";
  import type { MtssStrategyCatalogState } from "#lib/stores/mtss-strategy-catalog.svelte.ts";
  import { TIER_LABEL } from "#lib/utils/mtss-intervention.ts";

  let { strategies }: { strategies: MtssStrategyCatalogState } = $props();

  const columns: readonly TableColumn[] = [
    { key: StrategyColumn.NAME, label: StrategyCatalogText.COLUMN_NAME },
    { key: StrategyColumn.FOCUS_AREAS, label: StrategyCatalogText.COLUMN_FOCUS_AREAS },
    { key: StrategyColumn.TIERS, label: StrategyCatalogText.COLUMN_TIERS },
    { key: StrategyColumn.DURATION, label: StrategyCatalogText.COLUMN_DURATION },
    { key: StrategyColumn.FORMAT, label: StrategyCatalogText.COLUMN_FORMAT },
    { key: StrategyColumn.STATUS, label: StrategyCatalogText.COLUMN_STATUS },
    { key: StrategyColumn.CREATED_BY, label: StrategyCatalogText.COLUMN_CREATED_BY },
    { key: StrategyColumn.ACTIONS, label: "", accessibleLabel: StrategyCatalogText.COLUMN_ACTIONS, width: "3rem" },
  ];
</script>

{#if strategies.data && strategies.slice}
  {#if strategies.slice.total === 0}
    <p class="empty">{strategies.filtered ? CatalogText.EMPTY_FILTERED : StrategyCatalogText.EMPTY_TITLE}</p>
  {:else}
    <Table {columns} rows={strategies.data.items} rowKey={(strategy) => strategy.id} caption={StrategyCatalogText.CAPTION}>
      {#snippet cell(strategy, column)}
        {#if column.key === StrategyColumn.NAME}
          <span class="name" title={strategy.name}>{strategy.name}</span>
        {:else if column.key === StrategyColumn.FOCUS_AREAS}
          {#if strategy.focus_areas.length === 1}
            {strategy.focus_areas[0]!.name}
          {:else}
            <ListPopover
              id="strategy-areas-{strategy.id}"
              label="{strategy.focus_areas.length} {StrategyCatalogText.FOCUS_AREAS_MANY}"
              dialogLabel="{StrategyCatalogText.FOCUS_AREAS_LIST} {strategy.name}"
              groups={[{ items: strategy.focus_areas.map((area) => ({ label: area.name })) }]}
            />
          {/if}
        {:else if column.key === StrategyColumn.TIERS}
          {#if strategy.tiers.length === 1}
            {TIER_LABEL[strategy.tiers[0]!]}
          {:else}
            <ListPopover
              id="strategy-tiers-{strategy.id}"
              label="{strategy.tiers.length} {StrategyCatalogText.TIERS_MANY}"
              dialogLabel="{StrategyCatalogText.TIERS_LIST} {strategy.name}"
              groups={[{ items: strategy.tiers.map((tier) => ({ label: TIER_LABEL[tier] })) }]}
            />
          {/if}
        {:else if column.key === StrategyColumn.DURATION}
          {strategy.duration_minutes ? `${strategy.duration_minutes} ${StrategyCatalogText.MINUTES}` : ClassText.EMPTY_VALUE}
        {:else if column.key === StrategyColumn.FORMAT}
          {strategy.group_friendly ? InterventionStepText.FORMAT_GROUP : InterventionStepText.FORMAT_INDIVIDUAL}
        {:else if column.key === StrategyColumn.STATUS}
          <Badge label={strategy.is_active ? FocusAreaText.ACTIVE : FocusAreaText.RETIRED} tone={strategy.is_active ? BadgeTone.SUCCESS : BadgeTone.NEUTRAL} />
        {:else if column.key === StrategyColumn.CREATED_BY}
          {#if strategy.created_by}{strategy.created_by.name}{:else}<span class="muted">{FocusAreaText.SYSTEM}</span>{/if}
        {:else}
          <ActionsMenu
            id="strategy-actions-{strategy.id}"
            label="{StrategyCatalogText.ROW_ACTIONS}: {strategy.name}"
            items={[
              { label: StrategyCatalogText.EDIT, action: () => strategies.openEdit(strategy) },
              strategy.is_active ? { label: StrategyCatalogText.RETIRE, action: () => void strategies.retire(strategy) } : { label: StrategyCatalogText.RESTORE, action: () => void strategies.restore(strategy) },
            ]}
          />
        {/if}
      {/snippet}
      {#snippet footer()}
        <Pagination id="strategy-catalog-pages" slice={strategies.slice} pageSize={strategies.pageSize} onpage={(page) => strategies.goTo(page)} onpagesize={(size) => strategies.setPageSize(size)} />
      {/snippet}
    </Table>
  {/if}
{/if}

<style lang="scss">
  .name {
    display: block;
    max-width: 13.75rem;
    overflow: hidden;
    font-weight: 600;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .muted {
    color: var(--color-text-muted);
  }


  .empty {
    margin: 0;
    padding: var(--space-3) var(--space-4);
    border: 1px solid var(--color-border-subtle);
    border-radius: var(--radius-lg);
    background: var(--color-surface-sunken);
  }
</style>
