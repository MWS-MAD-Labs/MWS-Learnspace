<script lang="ts">
  import type { Snippet } from "svelte";
  import { goto } from "$app/navigation";
  import { page } from "$app/state";
  import { Page, PageHeader, SegmentedControl } from "#lib/components/ui/index.ts";
  import { ClassesViewText, ClassText } from "#lib/constants/copy.ts";
  import { session } from "#lib/stores/session.svelte.ts";
  import { attention } from "#lib/stores/attention.svelte.ts";
  import { AttentionKey } from "#lib/constants/attention.ts";
  import { classesViews, viewHref, viewOfPath } from "#lib/utils/report-tracker.ts";

  let { children }: { children: Snippet } = $props();

  // The switch between the classes and the tracker of their reports, only for those who have both.
  const views = $derived(classesViews(session.user?.permissions ?? [], attention.flags[AttentionKey.CLASS_REPORTS] === true));
</script>

{#snippet viewSwitch()}
  <SegmentedControl id="classes-view" legend={ClassesViewText.LEGEND} options={views} value={viewOfPath(page.url.pathname)} onchange={(view) => goto(viewHref(view))} />
{/snippet}

<Page>
  <PageHeader title={ClassText.TITLE} actions={views.length > 1 ? viewSwitch : undefined} />
  {@render children()}
</Page>
