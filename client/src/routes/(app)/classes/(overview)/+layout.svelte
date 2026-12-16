<script lang="ts">
  import type { Snippet } from "svelte";
  import { goto } from "$app/navigation";
  import { page } from "$app/state";
  import { Page, PageHeader, SegmentedControl } from "#lib/components/ui/index.ts";
  import { ClassesViewText, ClassText } from "#lib/constants/copy.ts";
  import { onMount } from "svelte";
  import { Permission } from "#lib/constants/permissions.ts";
  import { narrativeApprovals } from "#lib/stores/narrative-approvals.svelte.ts";
  import { session } from "#lib/stores/session.svelte.ts";
  import { classesViews, viewHref, viewOfPath } from "#lib/utils/report-tracker.ts";

  let { children }: { children: Snippet } = $props();

  // The switch between the classes, the tracker of their reports and the narratives to approve, each only for those it is for.
  const views = $derived(classesViews(session.user?.permissions ?? [], narrativeApprovals.isReviewer));

  // Who reads reports may review narratives in a phase of a unit: the server says, with what waits for them.
  onMount(() => {
    if (session.user?.permissions.includes(Permission.REPORT_READ)) void narrativeApprovals.load();
  });
</script>

{#snippet viewSwitch()}
  <SegmentedControl id="classes-view" legend={ClassesViewText.LEGEND} options={views} value={viewOfPath(page.url.pathname)} onchange={(view) => goto(viewHref(view))} />
{/snippet}

<Page>
  <PageHeader title={ClassText.TITLE} actions={views.length > 1 ? viewSwitch : undefined} />
  {@render children()}
</Page>
