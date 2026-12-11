<script lang="ts">
  import type { Snippet } from "svelte";
  import { page } from "$app/state";
  import { Page, PageHeader, Tabs } from "#lib/components/ui/index.ts";
  import { ObservationTabLabel, ObservationText } from "#lib/constants/copy.ts";
  import { Permission } from "#lib/constants/permissions.ts";
  import { Route } from "#lib/constants/routes.ts";
  import { session } from "#lib/stores/session.svelte.ts";

  let { children }: { children: Snippet } = $props();

  const canManage = $derived(session.user?.permissions.includes(Permission.OBSERVATION_MANAGE) ?? false);
  const tabs = [
    { label: ObservationTabLabel.ASSIGNMENTS, href: Route.OBSERVATIONS },
    { label: ObservationTabLabel.INSTRUMENTS, href: Route.OBSERVATION_INSTRUMENTS },
  ];
</script>

<Page>
  <PageHeader title={ObservationText.TITLE} />
  {#if canManage}
    <Tabs label={ObservationTabLabel.NAVIGATION} {tabs} current={page.url.pathname} />
  {/if}
  {@render children()}
</Page>

