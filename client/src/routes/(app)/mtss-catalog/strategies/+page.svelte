<script lang="ts">
  import { onMount } from "svelte";
  import StrategyCatalogTable from "#lib/components/mtss/StrategyCatalogTable.svelte";
  import StrategyDialog from "#lib/components/mtss/StrategyDialog.svelte";
  import { AddButton, ErrorState, FilterBar, InlineLoader, SearchInput, Select } from "#lib/components/ui/index.ts";
  import { LoadStatus } from "#lib/constants/academic.ts";
  import { CatalogText, LayoutText, StrategyCatalogText } from "#lib/constants/copy.ts";
  import { LIMITS } from "#lib/constants/limits.ts";
  import { ALL, CatalogShow, MtssTier } from "#lib/constants/mtss.ts";
  import { MtssStrategyCatalogState } from "#lib/stores/mtss-strategy-catalog.svelte.ts";
  import { SHOW_LABEL, catalogCount } from "#lib/utils/mtss-catalog.ts";
  import { TIERS, TIER_LABEL } from "#lib/utils/mtss-intervention.ts";

  const strategies = new MtssStrategyCatalogState();
  const areaOptions = $derived([{ value: ALL as string, label: StrategyCatalogText.ALL_AREAS }, ...strategies.areas.map((area) => ({ value: area.id, label: area.name }))]);
  const tierOptions = [{ value: ALL as string, label: StrategyCatalogText.ALL_TIERS }, ...TIERS.map((tier) => ({ value: tier as string, label: TIER_LABEL[tier] }))];
  const showOptions = Object.values(CatalogShow).map((show) => ({ value: show, label: SHOW_LABEL[show] }));
  let typed = $state("");

  onMount(() => void strategies.load());
</script>

{#if strategies.status === LoadStatus.OK}
  <FilterBar label={LayoutText.FILTERS} onsubmit={() => void strategies.search(typed)}>
        <SearchInput
          id="strategy-search"
          label={StrategyCatalogText.SEARCH}
          placeholder={StrategyCatalogText.SEARCH_PLACEHOLDER}
          value={typed}
          maxlength={LIMITS.MTSS_SEARCH_MAX}
          clearLabel={StrategyCatalogText.SEARCH_CLEAR}
          oninput={(value) => (typed = value)}
          onsubmit={() => strategies.search(typed)}
          onclear={() => {
            typed = "";
            void strategies.search("");
          }}
        />
      <Select id="strategy-filter-area" label={StrategyCatalogText.FILTER_AREA} hideLabel options={areaOptions} value={strategies.areaFilter} onchange={(value) => strategies.setArea(value)} />
      <Select id="strategy-filter-tier" label={StrategyCatalogText.FILTER_TIER} hideLabel options={tierOptions} value={strategies.tierFilter} onchange={(value) => strategies.setTier(value as MtssTier | typeof ALL)} />
      <Select id="strategy-filter-show" label={CatalogText.SHOW} hideLabel prefix={CatalogText.SHOW} options={showOptions} value={strategies.show} onchange={(value) => strategies.setShow(value)} />
    {#if strategies.data}<span class="count">{catalogCount(strategies.data.paging.total, CatalogText.STRATEGY_ONE, CatalogText.STRATEGY_MANY)}</span>{/if}
    {#snippet end()}<AddButton label={StrategyCatalogText.ADD} onclick={() => strategies.openAdd()} />{/snippet}
  </FilterBar>
  <StrategyCatalogTable {strategies} />
  <StrategyDialog {strategies} />
{:else if strategies.status === LoadStatus.FORBIDDEN || strategies.status === LoadStatus.UNAVAILABLE || strategies.status === LoadStatus.NOT_FOUND}
  <ErrorState title={CatalogText.FAILED_TITLE} onretry={() => strategies.load()} />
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
