<script lang="ts">
  import type { Snippet } from "svelte";
  import { page } from "$app/state";
  import { Tabs } from "#lib/components/ui/index.ts";
  import { ReportSubTabLabel } from "#lib/constants/class-report.ts";
  import { classMonthlyReportMonthlyRoute, classMonthlyReportRoute } from "#lib/constants/routes.ts";

  let { children }: { children: Snippet } = $props();

  const classId = $derived(page.params.id ?? "");
  const overview = $derived(classMonthlyReportRoute(classId));
  const monthly = $derived(classMonthlyReportMonthlyRoute(classId));
  const tabs = $derived([
    { label: ReportSubTabLabel.OVERVIEW, href: overview },
    { label: ReportSubTabLabel.MONTHLY, href: monthly },
  ]);
  // The overview is the only page at its own address; the month and the document of a student are the Monthly tab.
  const current = $derived(page.url.pathname === overview ? overview : monthly);
</script>

<div class="sub">
  <Tabs label={ReportSubTabLabel.NAVIGATION} {tabs} {current} />
  {@render children()}
</div>

<style lang="scss">
  .sub {
    display: flex;
    flex-direction: column;
    gap: var(--space-4);
  }
</style>
