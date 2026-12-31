<script lang="ts">
  import { onMount } from "svelte";
  import { page } from "$app/state";
  import ReportTracker from "#lib/components/class-report/ReportTracker.svelte";
  import WaitingReports from "#lib/components/class-report/WaitingReports.svelte";
  import { ReportTrackerState } from "#lib/stores/report-tracker.svelte.ts";
  import { session } from "#lib/stores/session.svelte.ts";
  import { readMonth } from "#lib/utils/class-report.ts";

  const asked = page.url.searchParams.get("month");
  const tracker = new ReportTrackerState(asked && readMonth(asked));

  onMount(() => {
    void tracker.waiting.load();
    void tracker.load();
  });
</script>

<WaitingReports waiting={tracker.waiting} />
<ReportTracker {tracker} permissions={session.user?.permissions ?? []} />
