<script lang="ts">
  import { onMount } from "svelte";
  import { page } from "$app/state";
  import WaitingReports from "#lib/components/class-report/WaitingReports.svelte";
  import IepReportTracker from "#lib/components/iep/IepReportTracker.svelte";
  import { IepReportTrackerState } from "#lib/stores/iep-report-tracker.svelte.ts";
  import { session } from "#lib/stores/session.svelte.ts";

  const tracker = new IepReportTrackerState(page.url.searchParams);

  onMount(() => {
    void tracker.waiting.load();
    void tracker.load();
  });
</script>

<WaitingReports waiting={tracker.waiting} />
<IepReportTracker {tracker} permissions={session.user?.permissions ?? []} />
