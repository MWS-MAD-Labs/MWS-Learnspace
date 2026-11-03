<script lang="ts">
  import type { Snippet } from "svelte";
  import { page } from "$app/state";
  import { PageHeader, Tabs } from "#lib/components/ui/index.ts";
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

<section class="page">
  <PageHeader title={ObservationText.TITLE} subtitle={ObservationText.SUBTITLE} />
  {#if canManage}
    <Tabs label={ObservationTabLabel.NAVIGATION} {tabs} current={page.url.pathname} />
  {/if}
  {@render children()}
</section>

<style lang="scss">
  .page {
    display: flex;
    flex-direction: column;
    gap: var(--space-6);
  }
</style>
