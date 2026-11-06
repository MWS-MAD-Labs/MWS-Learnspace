<script lang="ts">
  import type { Snippet } from "svelte";
  import { goto } from "$app/navigation";
  import { page } from "$app/state";
  import { PageHeader, Tabs } from "#lib/components/ui/index.ts";
  import { AttendanceRequestText } from "#lib/constants/copy.ts";
  import { Route } from "#lib/constants/routes.ts";
  import { session } from "#lib/stores/session.svelte.ts";
  import { visibleRequestTabs } from "#lib/utils/request-tabs.ts";

  let { children }: { children: Snippet } = $props();
  const tabs = $derived(visibleRequestTabs(session.user?.permissions ?? []));
  const here = $derived(tabs.some((tab) => tab.href === page.url.pathname));

  // An address that is not theirs goes to the section that is, or home when the feature is not theirs at all.
  $effect(() => {
    if (!session.user || here) return;
    void goto(tabs[0]?.href ?? Route.HOME, { replaceState: true });
  });
</script>

{#if here}
  <section class="page">
    <PageHeader title={AttendanceRequestText.TITLE} />
    {#if tabs.length > 1}
      <Tabs label={AttendanceRequestText.NAVIGATION} {tabs} current={page.url.pathname} />
    {/if}
    {@render children()}
  </section>
{/if}

<style lang="scss">
  .page {
    display: flex;
    flex-direction: column;
    gap: var(--space-6);
  }
</style>
