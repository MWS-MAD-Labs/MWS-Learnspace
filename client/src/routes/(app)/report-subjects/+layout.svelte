<script lang="ts">
  import type { Snippet } from "svelte";
  import { page } from "$app/state";
  import { EmptyState, Page, PageHeader, Tabs } from "#lib/components/ui/index.ts";
  import { ReportSubjectsText } from "#lib/constants/class-report.ts";
  import { ClassText } from "#lib/constants/copy.ts";
  import { session } from "#lib/stores/session.svelte.ts";
  import { reportSetupTabs } from "#lib/utils/report-subjects.ts";

  let { children }: { children: Snippet } = $props();

  // Only whoever manages the reports comes here; the menu has no item for anyone else.
  const tabs = $derived(reportSetupTabs(session.user?.permissions ?? []));
</script>

<Page>
  <PageHeader title={ReportSubjectsText.TITLE} />
  {#if tabs.length === 0}
    <EmptyState title={ClassText.FORBIDDEN_TITLE} message={ClassText.FORBIDDEN_MESSAGE} />
  {:else}
    {#if tabs.length > 1}
      <Tabs label={ReportSubjectsText.NAVIGATION} {tabs} current={page.url.pathname} />
    {/if}
    {@render children()}
  {/if}
</Page>
