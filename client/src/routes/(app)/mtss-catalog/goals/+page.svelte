<script lang="ts">
  import { onMount } from "svelte";
  import GoalTemplateDialog from "#lib/components/mtss/GoalTemplateDialog.svelte";
  import GoalTemplateTable from "#lib/components/mtss/GoalTemplateTable.svelte";
  import { AddButton, ErrorState, FilterBar, InlineLoader, Select } from "#lib/components/ui/index.ts";
  import { LoadStatus } from "#lib/constants/academic.ts";
  import { CatalogText, GoalCatalogText, LayoutText } from "#lib/constants/copy.ts";
  import { ALL, CatalogShow, MtssTier } from "#lib/constants/mtss.ts";
  import { MtssGoalCatalogState } from "#lib/stores/mtss-goal-catalog.svelte.ts";
  import { SHOW_LABEL, catalogCount } from "#lib/utils/mtss-catalog.ts";
  import { TIERS, TIER_LABEL } from "#lib/utils/mtss-intervention.ts";

  const goals = new MtssGoalCatalogState();
  const areaOptions = $derived([{ value: ALL as string, label: GoalCatalogText.ALL_AREAS }, ...goals.areas.map((area) => ({ value: area.id, label: area.name }))]);
  const tierOptions = [{ value: ALL as string, label: GoalCatalogText.ALL_TIERS }, ...TIERS.map((tier) => ({ value: tier as string, label: TIER_LABEL[tier] }))];
  const showOptions = Object.values(CatalogShow).map((show) => ({ value: show, label: SHOW_LABEL[show] }));

  onMount(() => void goals.load());
</script>

{#if goals.status === LoadStatus.OK}
  <FilterBar label={LayoutText.FILTERS}>
      <Select id="goal-filter-area" label={GoalCatalogText.FILTER_AREA} hideLabel options={areaOptions} value={goals.areaFilter} onchange={(value) => goals.setArea(value)} />
      <Select id="goal-filter-tier" label={GoalCatalogText.FILTER_TIER} hideLabel options={tierOptions} value={goals.tierFilter} onchange={(value) => goals.setTier(value as MtssTier | typeof ALL)} />
      <Select id="goal-filter-show" label={CatalogText.SHOW} hideLabel prefix={CatalogText.SHOW} options={showOptions} value={goals.show} onchange={(value) => goals.setShow(value)} />
    {#if goals.data}<span class="count">{catalogCount(goals.data.paging.total, CatalogText.GOAL_ONE, CatalogText.GOAL_MANY)}</span>{/if}
    {#snippet end()}<AddButton label={GoalCatalogText.ADD} onclick={() => goals.openAdd()} />{/snippet}
  </FilterBar>
  <GoalTemplateTable {goals} />
  <GoalTemplateDialog {goals} />
{:else if goals.status === LoadStatus.FORBIDDEN || goals.status === LoadStatus.UNAVAILABLE || goals.status === LoadStatus.NOT_FOUND}
  <ErrorState title={CatalogText.FAILED_TITLE} onretry={() => goals.load()} />
{:else}
  <InlineLoader label={CatalogText.LOADING} />
{/if}

<style lang="scss">
  .count {
    align-self: center;
    color: var(--color-text-muted);
    font-size: var(--text-sm);
    font-variant-numeric: tabular-nums;
  }
</style>
