<script lang="ts">
  import { goto } from "$app/navigation";
  import { onMount } from "svelte";
  import { page } from "$app/state";
  import ReportTracker from "#lib/components/class-report/ReportTracker.svelte";
  import WaitingReports from "#lib/components/class-report/WaitingReports.svelte";
  import { Page, PageHeader } from "#lib/components/ui/index.ts";
  import { ReportTrackerText } from "#lib/constants/class-report.ts";
  import { readMonth } from "#lib/utils/class-report.ts";
  import { Route } from "#lib/constants/routes.ts";
  import { ReportTrackerState } from "#lib/stores/report-tracker.svelte.ts";
  import { session } from "#lib/stores/session.svelte.ts";
  import { canSeeReports } from "#lib/utils/report-tracker.ts";

  const permissions = $derived(session.user?.permissions ?? []);
  const allowed = $derived(canSeeReports(permissions));
  const asked = page.url.searchParams.get("month");
  const tracker = new ReportTrackerState(asked && readMonth(asked));

  // Someone with no part in the reports has none to see: the address goes to the classes.
  onMount(() => {
    if (!allowed) void goto(Route.CLASSES, { replace: true });
    else {
      void tracker.waiting.load();
      void tracker.load();
    }
  });
</script>

{#if allowed}
  <Page>
    <PageHeader title={ReportTrackerText.TITLE} />
    <WaitingReports waiting={tracker.waiting} />
    <ReportTracker {tracker} {permissions} />
  </Page>
{/if}
