<script lang="ts">
  import type { Snippet } from "svelte";
  import { goto } from "$app/navigation";
  import { page } from "$app/state";
  import { PageHeader, TabRow } from "#lib/components/ui/index.ts";
  import { IepProgramTabLabel, IepText } from "#lib/constants/copy.ts";
  import { Route } from "#lib/constants/routes.ts";
  import { session } from "#lib/stores/session.svelte.ts";
  import { visibleIepTabs } from "#lib/utils/iep-tabs.ts";

  let { children }: { children: Snippet } = $props();
  const tabs = $derived(visibleIepTabs(session.user?.permissions ?? []));

  // Someone with no part in the IEP has no business here: every address of the tabs goes home.
  $effect(() => {
    if (session.user && tabs.length === 0) void goto(Route.HOME, { replaceState: true });
  });
</script>

<section class="page">
  <PageHeader title={IepText.TITLE} />
  <TabRow label={IepProgramTabLabel.NAVIGATION} {tabs} current={page.url.pathname} />
  {@render children()}
</section>

<style lang="scss">
  .page {
    display: flex;
    flex-direction: column;
    gap: var(--space-6);
  }
</style>
