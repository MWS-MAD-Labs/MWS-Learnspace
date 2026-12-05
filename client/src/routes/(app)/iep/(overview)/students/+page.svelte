<script lang="ts">
  import { onMount } from "svelte";
  import { goto } from "$app/navigation";
  import IepStudentTable from "#lib/components/iep/IepStudentTable.svelte";
  import { Button, ErrorState, InlineLoader, SearchInput, Select, TabList } from "#lib/components/ui/index.ts";
  import { LoadStatus } from "#lib/constants/academic.ts";
  import { IepCatalogText, IepListText, IepText, RosterText } from "#lib/constants/copy.ts";
  import { ALL_PLAN_STATUSES, IepPlanStatus } from "#lib/constants/iep.ts";
  import { LIMITS } from "#lib/constants/limits.ts";
  import { Permission } from "#lib/constants/permissions.ts";
  import { Route } from "#lib/constants/routes.ts";
  import { ButtonVariant } from "#lib/constants/ui.ts";
  import { IepListState } from "#lib/stores/iep-list.svelte.ts";
  import { session } from "#lib/stores/session.svelte.ts";
  import { canReviewReports } from "#lib/utils/iep-report.ts";
  import { PLAN_STATUS_LABEL, iepQueueTabs } from "#lib/utils/iep.ts";

  const allowed = $derived(session.user?.permissions.includes(Permission.IEP_READ) ?? false);
  const list = new IepListState();
  const reviewer = $derived(canReviewReports(session.user?.permissions ?? []));
  const coordinator = $derived(session.user?.permissions.includes(Permission.IEP_MANAGE) ?? false);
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
    list.showCounts = coordinator;
    void list.load();
    void list.loadCounts();
  });
</script>

{#if allowed}
  <section class="page">
    {#if tabs.length > 1}
      <TabList id="iep-queue" label={IepListText.TABS_LABEL} {tabs} value={list.queue} onchange={(value) => list.setQueue(value)} />
    {/if}
    {#if list.status === LoadStatus.OK && list.data}
      <div class="bar">
        <div class="filters">
          <Select id="iep-status" label={IepListText.FILTER_STATUS} hideLabel options={statusOptions} value={list.filter} onchange={(value) => list.setFilter(value)} />
          <SearchInput
            id="iep-search"
            label={RosterText.SEARCH_STUDENTS}
            placeholder={RosterText.SEARCH_STUDENTS_PLACEHOLDER}
            value={list.search}
            maxlength={LIMITS.IEP_SEARCH_MAX}
            clearLabel={RosterText.SEARCH_CLEAR}
            oninput={(value) => list.setSearch(value)}
            onsubmit={() => list.runSearch()}
            onclear={() => list.clearSearch()}
          />
        </div>
        {#if coordinator}<Button label={IepCatalogText.OPEN} variant={ButtonVariant.OUTLINE} onclick={() => goto(Route.IEP_CATALOG)} />{/if}
      </div>
      <IepStudentTable {list} {reviewer} />
    {:else if list.status === LoadStatus.UNAVAILABLE || list.status === LoadStatus.FORBIDDEN || list.status === LoadStatus.NOT_FOUND}
      <ErrorState title={IepText.FAILED_TITLE} onretry={() => list.load()} />
    {:else}
      <InlineLoader label={IepText.LOADING} />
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

  .filters {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--space-3);
    min-width: 0;
  }
</style>
