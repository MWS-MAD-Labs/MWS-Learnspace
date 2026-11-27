<script lang="ts">
  import { TabRow } from "#lib/components/ui/index.ts";
  import { provideTabBar } from "#lib/stores/tab-bar-context.ts";
  import { TabBarState } from "#lib/stores/tab-bar.svelte.ts";
  import MonthlyPage from "../../routes/(app)/classes/[id]/monthly-report/+page.svelte";

  // The monthly report as the layout of a class shows it: its page, and the row of tabs where the page puts Send to Coordinator.
  const bar = new TabBarState();
  bar.hosted = true;
  provideTabBar(bar);
</script>

<TabRow label="Class sections" tabs={[{ label: "Students", href: "/a" }, { label: "Monthly Report", href: "/b" }]} current="/b" actions={bar.items} />
<MonthlyPage />
