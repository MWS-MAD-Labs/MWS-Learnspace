<script lang="ts">
  import { onMount } from "svelte";
  import { goto } from "$app/navigation";
  import IepReviewQueue from "#lib/components/iep/IepReviewQueue.svelte";
  import IepStudentTable from "#lib/components/iep/IepStudentTable.svelte";
  import { Button, ErrorState, InlineLoader, Select, TabList } from "#lib/components/ui/index.ts";
  import { LoadStatus } from "#lib/constants/academic.ts";
  import { IepCatalogText, IepListText, IepNarrativeText, IepText } from "#lib/constants/copy.ts";
  import { ALL_PLAN_STATUSES, IepPlanStatus, IepQueue } from "#lib/constants/iep.ts";
  import { Permission } from "#lib/constants/permissions.ts";
  import { Route } from "#lib/constants/routes.ts";
  import { ButtonVariant } from "#lib/constants/ui.ts";
  import { IepListState } from "#lib/stores/iep-list.svelte.ts";
  import { session } from "#lib/stores/session.svelte.ts";
  import { canReviewReports, reviewStages } from "#lib/utils/iep-report.ts";
  import { PLAN_STATUS_LABEL, iepQueueTabs, iepSummary } from "#lib/utils/iep.ts";

  const allowed = $derived(session.user?.permissions.includes(Permission.IEP_READ) ?? false);
  const list = new IepListState();
  const reviewer = $derived(canReviewReports(session.user?.permissions ?? []));
  const stages = $derived(reviewStages(session.user?.permissions ?? []));
  const coordinator = $derived(session.user?.permissions.includes(Permission.IEP_MANAGE) ?? false);
  const writer = $derived(session.user?.permissions.includes(Permission.IEP_WRITE) ?? false);
  const summary = $derived(list.data ? iepSummary(list.data.paging.total, list.counts).join(" · ") : "");
  const tabs = $derived(iepQueueTabs(session.user?.permissions ?? [], list.counts));
  type StatusFilter = IepPlanStatus | typeof ALL_PLAN_STATUSES;
  const statusOptions: { value: StatusFilter; label: string }[] = [
    { value: ALL_PLAN_STATUSES, label: IepText.ALL_STATUSES },
    ...Object.values(IepPlanStatus).map((status) => ({ value: status, label: PLAN_STATUS_LABEL[status] })),
  ];

  // Someone with no part in the IEP has no business here: this address goes home.
  $effect(() => {
    if (session.user && !allowed) void goto(Route.HOME, { replaceState: true });
  });

  onMount(() => {
    if (!allowed) return;
    list.showCounts = reviewer;
    void list.load();
    void list.loadCounts();
  });
</script>

{#if allowed}
  <section class="page">
    {#if tabs.length > 1}
      <TabList id="iep-queue" label={IepListText.TABS_LABEL} {tabs} value={list.queue} onchange={(value) => list.setQueue(value)} />
    {/if}
    {#if list.queue === IepQueue.REPORTS_TO_REVIEW && stages.length > 0}
      <IepReviewQueue {stages} />
    {:else}
      {#if list.status === LoadStatus.OK && list.data}
        <div class="bar">
          <p class="summary">{summary}</p>
          <div class="tools">
            {#if writer}<Button label={IepNarrativeText.OPEN} variant={ButtonVariant.OUTLINE} onclick={() => goto(Route.NARRATIVE_TEXTS_IEP)} />{/if}
            {#if coordinator}<Button label={IepCatalogText.OPEN} variant={ButtonVariant.OUTLINE} onclick={() => goto(Route.IEP_CATALOG)} />{/if}
            <div class="filter">
              <Select id="iep-status" label={IepListText.FILTER_STATUS} hideLabel options={statusOptions} value={list.filter} onchange={(value) => list.setFilter(value)} />
            </div>
          </div>
        </div>
        <IepStudentTable {list} {reviewer} {coordinator} />
      {:else if list.status === LoadStatus.UNAVAILABLE || list.status === LoadStatus.FORBIDDEN || list.status === LoadStatus.NOT_FOUND}
        <ErrorState title={IepText.FAILED_TITLE} onretry={() => list.load()} />
      {:else}
        <InlineLoader label={IepText.LOADING} />
      {/if}
    {/if}
  </section>
{/if}

<style lang="scss">
  .page {
    display: flex;
    flex-direction: column;
    gap: var(--space-6);
  }

  .bar {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-3);
  }

  .summary {
    margin: 0;
    color: var(--color-primary);
    font-size: var(--text-sm);
    font-weight: 600;
  }

  .tools {
    display: flex;
    align-items: center;
    gap: var(--space-3);
  }

  .filter {
    min-width: 12rem;
  }
</style>
