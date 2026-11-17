<script lang="ts">
  import { Archive, Pencil, RotateCcw } from "@lucide/svelte";
  import { Badge, EmptyState, IconButton, ListPopover, Pagination, Table } from "#lib/components/ui/index.ts";
  import { ClassText, MtssText } from "#lib/constants/copy.ts";
  import { BadgeTone, ButtonVariant, EmptyStateVariant, IconButtonSize } from "#lib/constants/ui.ts";
  import type { MtssStrategiesState } from "#lib/stores/mtss-strategies.svelte.ts";
  import { AREA_LABEL, StrategyColumn, TIER_LABEL, durationLabel, strategyColumns } from "#lib/utils/mtss.ts";

  let { library, keeper = false }: { library: MtssStrategiesState; keeper?: boolean } = $props();
</script>

{#if library.slice && library.slice.total === 0}
  <EmptyState title={library.filtered ? MtssText.EMPTY_STRATEGIES_FILTERED : MtssText.EMPTY_STRATEGIES_TITLE} variant={library.filtered ? EmptyStateVariant.FILTER : EmptyStateVariant.DEFAULT} />
{:else if library.slice && library.data}
  <Table columns={strategyColumns(keeper)} rows={library.data.items} rowKey={(item) => item.id} caption={MtssText.STRATEGIES_CAPTION}>
    {#snippet cell(item, column)}
      {#if column.key === StrategyColumn.NAME}
        <button class="link" type="button" onclick={() => library.view(item)}>{item.name}</button>
      {:else if column.key === StrategyColumn.TIERS}
        {#if item.tiers.length === 1}
          {TIER_LABEL[item.tiers[0]!]}
        {:else}
          <ListPopover
            id="mtss-tiers-{item.id}"
            label="{item.tiers.length} {MtssText.TIERS_MANY}"
            dialogLabel="{MtssText.TIERS_LIST}: {item.name}"
            groups={[{ items: item.tiers.map((tier) => ({ label: TIER_LABEL[tier] })) }]}
          />
        {/if}
      {:else if column.key === StrategyColumn.AREAS}
        {#if item.areas.length === 1}
          {AREA_LABEL[item.areas[0]!]}
        {:else}
          <ListPopover
            id="mtss-strategy-areas-{item.id}"
            label="{item.areas.length} {MtssText.AREAS_MANY}"
            dialogLabel="{MtssText.AREAS_LIST}: {item.name}"
            groups={[{ items: item.areas.map((area) => ({ label: AREA_LABEL[area] })) }]}
          />
        {/if}
      {:else if column.key === StrategyColumn.DURATION}
        {durationLabel(item) ?? ClassText.EMPTY_VALUE}
      {:else if column.key === StrategyColumn.GROUP}
        {item.group_friendly ? MtssText.GROUP_FRIENDLY : MtssText.ONE_TO_ONE}
      {:else if column.key === StrategyColumn.ACTIVE}
        <Badge label={item.is_active ? MtssText.ACTIVE : MtssText.RETIRED} tone={item.is_active ? BadgeTone.SUCCESS : BadgeTone.NEUTRAL} />
      {:else if column.key === StrategyColumn.ACTIONS}
        {#if keeper}
          <span class="actions">
            <IconButton label="{MtssText.EDIT_STRATEGY}: {item.name}" icon={Pencil} variant={ButtonVariant.GHOST} size={IconButtonSize.COMPACT} onclick={() => library.openEdit(item)} />
            <IconButton
              label="{item.is_active ? MtssText.RETIRE : MtssText.REACTIVATE}: {item.name}"
              icon={item.is_active ? Archive : RotateCcw}
              variant={ButtonVariant.GHOST}
              size={IconButtonSize.COMPACT}
              disabled={library.busy !== null}
              onclick={() => library.toggleActive(item)}
            />
          </span>
        {:else}
          {ClassText.EMPTY_VALUE}
        {/if}
      {/if}
    {/snippet}
  </Table>
  <Pagination id="mtss-strategies" slice={library.slice} pageSize={library.pageSize} onpage={(page) => library.goTo(page)} onpagesize={(size) => library.setPageSize(size)} />
{/if}

<style lang="scss">
  .link {
    padding: 0;
    border: 0;
    background: none;
    color: var(--color-text);
    font: inherit;
    font-weight: 500;
    text-align: left;
    text-decoration: underline;
    text-underline-offset: 2px;
    cursor: pointer;
  }

  .actions {
    display: inline-flex;
    gap: var(--space-1);
  }
</style>
