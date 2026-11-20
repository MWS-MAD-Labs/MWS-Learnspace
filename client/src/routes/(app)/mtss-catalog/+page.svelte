<script lang="ts">
  import { onMount } from "svelte";
  import FocusAreaDialog from "#lib/components/mtss/FocusAreaDialog.svelte";
  import FocusAreaTable from "#lib/components/mtss/FocusAreaTable.svelte";
  import { Button, ErrorState, InlineLoader, Select } from "#lib/components/ui/index.ts";
  import { LoadStatus } from "#lib/constants/academic.ts";
  import { CatalogText, FocusAreaText } from "#lib/constants/copy.ts";
  import { CatalogShow } from "#lib/constants/mtss.ts";
  import { MtssFocusAreasState } from "#lib/stores/mtss-focus-areas.svelte.ts";
  import { SHOW_LABEL } from "#lib/utils/mtss-catalog.ts";

  const areas = new MtssFocusAreasState();
  const showOptions = Object.values(CatalogShow).map((show) => ({ value: show, label: SHOW_LABEL[show] }));

  onMount(() => void areas.load());
</script>

{#if areas.status === LoadStatus.OK}
  <div class="bar">
    <Select id="catalog-show" label={CatalogText.SHOW} options={showOptions} value={areas.show} onchange={(value) => areas.setShow(value)} />
    <Button label={FocusAreaText.ADD} onclick={() => areas.openAdd()} />
  </div>
  <FocusAreaTable {areas} />
  <FocusAreaDialog {areas} />
{:else if areas.status === LoadStatus.FORBIDDEN || areas.status === LoadStatus.UNAVAILABLE || areas.status === LoadStatus.NOT_FOUND}
  <ErrorState title={CatalogText.FAILED_TITLE} onretry={() => areas.load()} />
{:else}
  <InlineLoader label={CatalogText.LOADING} />
{/if}

<style lang="scss">
  .bar {
    display: flex;
    flex-wrap: wrap;
    align-items: flex-end;
    justify-content: space-between;
    gap: var(--space-3);
  }
</style>
