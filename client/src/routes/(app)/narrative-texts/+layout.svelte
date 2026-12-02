<script lang="ts">
  import type { Snippet } from "svelte";
  import { page } from "$app/state";
  import { EmptyState, PageHeader, Tabs } from "#lib/components/ui/index.ts";
  import { ClassText, NarrativeTextsText } from "#lib/constants/copy.ts";
  import { session } from "#lib/stores/session.svelte.ts";
  import { narrativeTabs } from "#lib/utils/narrative-texts.ts";

  let { children }: { children: Snippet } = $props();

  // The texts a person keeps for what they write; a tab left alone is not shown.
  const tabs = $derived(narrativeTabs(session.user?.permissions ?? []));
</script>

<section class="page">
  <PageHeader title={NarrativeTextsText.TITLE} />
  {#if session.user && tabs.length === 0}
    <EmptyState title={ClassText.FORBIDDEN_TITLE} message={NarrativeTextsText.FORBIDDEN} />
  {:else}
    {#if tabs.length > 1}
      <Tabs label={NarrativeTextsText.NAVIGATION} {tabs} current={page.url.pathname} />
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
