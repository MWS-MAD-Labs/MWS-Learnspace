<script lang="ts">
  import type { Snippet } from "svelte";
  import { goto } from "$app/navigation";
  import { page } from "$app/state";
  import { Page, PageHeader, TabRow } from "#lib/components/ui/index.ts";
  import { ReportTrackerText } from "#lib/constants/class-report.ts";
  import { session } from "#lib/stores/session.svelte.ts";
  import { reportsRedirect, visibleReportTabs } from "#lib/utils/report-tabs.ts";

  let { children }: { children: Snippet } = $props();
  const permissions = $derived(session.user?.permissions ?? []);
  const target = $derived(reportsRedirect(permissions, page.url.pathname));

  // The address of a tab the person does not have goes to the one they have.
  $effect(() => {
    if (session.user && target) void goto(target, { replace: true });
  });
</script>

{#if !target}
  <Page>
    <PageHeader title={ReportTrackerText.TITLE} />
    <TabRow label={ReportTrackerText.TABS} tabs={visibleReportTabs(permissions)} current={page.url.pathname} />
    {@render children()}
  </Page>
{/if}
