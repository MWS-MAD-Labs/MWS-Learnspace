<script lang="ts">
  import { onMount } from "svelte";
  import FocusAreaDialog from "#lib/components/mtss/FocusAreaDialog.svelte";
  import FocusAreaTable from "#lib/components/mtss/FocusAreaTable.svelte";
  import { Button, EmptyState, ErrorState, InlineLoader, PageHeader, Select } from "#lib/components/ui/index.ts";
  import { LoadStatus } from "#lib/constants/academic.ts";
  import { CatalogText, ClassText, FocusAreaText } from "#lib/constants/copy.ts";
  import { CatalogShow } from "#lib/constants/mtss.ts";
  import { Permission } from "#lib/constants/permissions.ts";
  import { MtssFocusAreasState } from "#lib/stores/mtss-focus-areas.svelte.ts";
  import { session } from "#lib/stores/session.svelte.ts";
  import { SHOW_LABEL } from "#lib/utils/mtss-catalog.ts";

  // Only MTSS managers come here; everyone else sees nothing, as the menu has no item for them.
  const allowed = session.user?.permissions.includes(Permission.MTSS_MANAGE) ?? false;
  const areas = new MtssFocusAreasState();
  const showOptions = Object.values(CatalogShow).map((show) => ({ value: show, label: SHOW_LABEL[show] }));

  onMount(() => {
    if (allowed) void areas.load();
  });
</script>

<section class="page">
  <PageHeader title={CatalogText.TITLE} />

  {#if !allowed || areas.status === LoadStatus.FORBIDDEN}
    <EmptyState title={ClassText.FORBIDDEN_TITLE} message={CatalogText.FORBIDDEN} />
  {:else if areas.status === LoadStatus.OK}
    <div class="bar">
      <Select id="catalog-show" label={CatalogText.SHOW} options={showOptions} value={areas.show} onchange={(value) => areas.setShow(value)} />
      <Button label={FocusAreaText.ADD} onclick={() => areas.openAdd()} />
    </div>
    <FocusAreaTable {areas} />
    <FocusAreaDialog {areas} />
  {:else if areas.status === LoadStatus.UNAVAILABLE || areas.status === LoadStatus.NOT_FOUND}
    <ErrorState title={CatalogText.FAILED_TITLE} onretry={() => areas.load()} />
  {:else}
    <InlineLoader label={CatalogText.LOADING} />
  {/if}
</section>

<style lang="scss">
  .page {
    display: flex;
    flex-direction: column;
    gap: var(--space-4);
  }

  .bar {
    display: flex;
    flex-wrap: wrap;
    align-items: flex-end;
    justify-content: space-between;
    gap: var(--space-3);
  }
</style>
