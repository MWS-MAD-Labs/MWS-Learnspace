<script lang="ts">
  import type { Snippet } from "svelte";
  import { page } from "$app/state";
  import { PageHeader, Tabs } from "#lib/components/ui/index.ts";
  import { IepReportTabLabel, IepText } from "#lib/constants/copy.ts";
  import { Route } from "#lib/constants/routes.ts";
  import { session } from "#lib/stores/session.svelte.ts";
  import { canReviewReports } from "#lib/utils/iep-report.ts";

  let { children }: { children: Snippet } = $props();

  const reviews = $derived(canReviewReports(session.user?.permissions ?? []));
  const tabs = [
    { label: IepReportTabLabel.STUDENTS, href: Route.IEP },
    { label: IepReportTabLabel.REVIEWS, href: Route.IEP_REPORTS },
  ];

</script>

<section class="page">
  <PageHeader title={IepText.TITLE} />
  {#if reviews}
    <Tabs label={IepReportTabLabel.NAVIGATION} {tabs} current={page.url.pathname} />
  {/if}
  {@render children()}
</section>

<style lang="scss">
  .page {
    display: flex;
    flex-direction: column;
    gap: var(--space-6);
  }
</style>
