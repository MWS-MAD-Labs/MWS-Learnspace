<script lang="ts">
  import { goto } from "$app/navigation";
  import { onMount } from "svelte";
  import ReportTracker from "#lib/components/class-report/ReportTracker.svelte";
  import { Route } from "#lib/constants/routes.ts";
  import { ReportTrackerState } from "#lib/stores/report-tracker.svelte.ts";
  import { session } from "#lib/stores/session.svelte.ts";
  import { canTrackReports } from "#lib/utils/report-tracker.ts";
  import { markAllReportNotificationsRead } from "#lib/api/user-notification-api.ts";

  const allowed = $derived(canTrackReports(session.user?.permissions ?? []));
  const tracker = new ReportTrackerState();

  // Someone who reviews no report has no tracker: the address goes to the classes.
  onMount(() => {
    if (!allowed) void goto(Route.CLASSES, { replaceState: true });
    else {
      void markAllReportNotificationsRead();
      void tracker.load();
    }
  });
</script>

{#if allowed}
  <ReportTracker {tracker} />
{/if}
