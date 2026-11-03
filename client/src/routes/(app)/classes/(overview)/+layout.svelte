<script lang="ts">
  import type { Snippet } from "svelte";
  import { page } from "$app/state";
  import { PageHeader, Tabs } from "#lib/components/ui/index.ts";
  import { ClassesTabLabel, ClassText } from "#lib/constants/copy.ts";
  import { Permission } from "#lib/constants/permissions.ts";
  import { Route } from "#lib/constants/routes.ts";
  import { session } from "#lib/stores/session.svelte.ts";

  let { children }: { children: Snippet } = $props();

  const canSeeAnalytics = $derived(session.user?.permissions.includes(Permission.ATTENDANCE_READ) ?? false);
  const tabs = $derived([
    { label: ClassesTabLabel.CLASSES, href: Route.CLASSES },
    { label: ClassesTabLabel.ANALYTICS, href: Route.CLASSES_ANALYTICS },
  ]);
</script>

<section class="page">
  <PageHeader title={ClassText.TITLE} />
  {#if canSeeAnalytics}
    <Tabs label={ClassesTabLabel.NAVIGATION} {tabs} current={page.url.pathname} />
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
