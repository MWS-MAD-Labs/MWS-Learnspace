<script lang="ts">
  import type { Snippet } from "svelte";
  import { goto } from "$app/navigation";
  import { page } from "$app/state";
  import { PageHeader, Tabs } from "#lib/components/ui/index.ts";
  import { DirectoryText } from "#lib/constants/copy.ts";
  import { Permission } from "#lib/constants/permissions.ts";
  import { Route } from "#lib/constants/routes.ts";
  import { session } from "#lib/stores/session.svelte.ts";
  let { children }: { children: Snippet } = $props();
  const allowed = $derived(session.user?.permissions.includes(Permission.DIRECTORY_READ) ?? false);
  const tabs = [{ label: DirectoryText.STUDENTS, href: Route.DIRECTORY }, { label: DirectoryText.TEACHERS, href: Route.DIRECTORY_TEACHERS }];
  $effect(() => { if (session.user && !allowed) void goto(Route.HOME, { replaceState: true }); });
</script>

{#if allowed}
  <section class="page">
    <PageHeader title={DirectoryText.TITLE} />
    <Tabs label={DirectoryText.NAVIGATION} {tabs} current={page.url.pathname} />
    {@render children()}
  </section>
{/if}

<style lang="scss">.page { display: flex; flex-direction: column; gap: var(--space-6); }</style>
