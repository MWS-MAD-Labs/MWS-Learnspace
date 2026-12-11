<script lang="ts">
  import { onMount } from "svelte";
  import FocusAreaDialog from "#lib/components/mtss/FocusAreaDialog.svelte";
  import FocusAreaTable from "#lib/components/mtss/FocusAreaTable.svelte";
  import { AddButton, ErrorState, FilterBar, InlineLoader, Select } from "#lib/components/ui/index.ts";
  import { LoadStatus } from "#lib/constants/academic.ts";
  import { CatalogText, FocusAreaText, LayoutText } from "#lib/constants/copy.ts";
  import { CatalogShow } from "#lib/constants/mtss.ts";
  import { MtssFocusAreasState } from "#lib/stores/mtss-focus-areas.svelte.ts";
  import { SHOW_LABEL, catalogCount } from "#lib/utils/mtss-catalog.ts";

  const areas = new MtssFocusAreasState();
  const showOptions = Object.values(CatalogShow).map((show) => ({ value: show, label: SHOW_LABEL[show] }));

  onMount(() => void areas.load());
</script>

{#if areas.status === LoadStatus.OK}
  <FilterBar label={LayoutText.FILTERS}>
    <Select id="catalog-show" label={CatalogText.SHOW} hideLabel prefix={CatalogText.SHOW} options={showOptions} value={areas.show} onchange={(value) => areas.setShow(value)} />
    <span class="count">{catalogCount(areas.areas.length, CatalogText.FOCUS_AREA_ONE, CatalogText.FOCUS_AREA_MANY)}</span>
    {#snippet end()}<AddButton label={FocusAreaText.ADD} onclick={() => areas.openAdd()} />{/snippet}
  </FilterBar>
  <FocusAreaTable {areas} />
  <FocusAreaDialog {areas} />
{:else if areas.status === LoadStatus.FORBIDDEN || areas.status === LoadStatus.UNAVAILABLE || areas.status === LoadStatus.NOT_FOUND}
  <ErrorState title={CatalogText.FAILED_TITLE} onretry={() => areas.load()} />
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
