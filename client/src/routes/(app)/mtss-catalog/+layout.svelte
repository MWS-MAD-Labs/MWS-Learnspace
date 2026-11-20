<script lang="ts">
  import type { Snippet } from "svelte";
  import { page } from "$app/state";
  import { EmptyState, PageHeader, Tabs } from "#lib/components/ui/index.ts";
  import { CatalogText, ClassText, GoalCatalogText } from "#lib/constants/copy.ts";
  import { session } from "#lib/stores/session.svelte.ts";
  import { catalogTabs } from "#lib/utils/mtss-catalog.ts";

  let { children }: { children: Snippet } = $props();

  // Only MTSS managers come here; everyone else sees nothing, as the menu has no item for them.
  const tabs = $derived(catalogTabs(session.user?.permissions ?? []));
</script>

<section class="page">
  <PageHeader title={CatalogText.TITLE} />
  {#if tabs.length === 0}
    <EmptyState title={ClassText.FORBIDDEN_TITLE} message={CatalogText.FORBIDDEN} />
  {:else}
    {#if tabs.length > 1}
      <Tabs label={GoalCatalogText.NAVIGATION} {tabs} current={page.url.pathname} />
    {/if}
    {@render children()}
  {/if}
</section>

<style lang="scss">
  .page {
    display: flex;
    flex-direction: column;
    gap: var(--space-4);
  }
</style>
