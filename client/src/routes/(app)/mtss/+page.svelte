<script lang="ts">
  import { onMount } from "svelte";
  import { goto } from "$app/navigation";
  import MtssCaseTable from "#lib/components/mtss/MtssCaseTable.svelte";
  import MtssDecisionQueue from "#lib/components/mtss/MtssDecisionQueue.svelte";
  import MtssStrategyDetail from "#lib/components/mtss/MtssStrategyDetail.svelte";
  import MtssStrategyDialog from "#lib/components/mtss/MtssStrategyDialog.svelte";
  import MtssStrategyTable from "#lib/components/mtss/MtssStrategyTable.svelte";
  import { Button, ErrorState, InlineLoader, PageHeader, SearchInput, Select, TabList } from "#lib/components/ui/index.ts";
  import { LoadStatus } from "#lib/constants/academic.ts";
  import { MtssText } from "#lib/constants/copy.ts";
  import { LIMITS } from "#lib/constants/limits.ts";
  import { ALL, MtssActiveFilter, MtssCaseStatus, MtssTab } from "#lib/constants/mtss.ts";
  import { Permission } from "#lib/constants/permissions.ts";
  import { Route } from "#lib/constants/routes.ts";
  import { MtssCasesState } from "#lib/stores/mtss-cases.svelte.ts";
  import { MtssDecisionQueueState } from "#lib/stores/mtss-decision-queue.svelte.ts";
  import { MtssStrategiesState } from "#lib/stores/mtss-strategies.svelte.ts";
  import { session } from "#lib/stores/session.svelte.ts";
  import { STATUS_LABEL, TIER_LABEL, areaOptions, canKeepStrategies, canOpenCase, mtssTabs, tierOptions } from "#lib/utils/mtss.ts";

  const permissions = $derived(session.user?.permissions ?? []);
  const allowed = $derived(permissions.includes(Permission.MTSS_READ));
  const tabs = $derived(mtssTabs(permissions));
  const writer = $derived(canOpenCase(permissions));
  const keeper = $derived(canKeepStrategies(permissions));

  let tab = $state<MtssTab>(MtssTab.CASES);
  const cases = new MtssCasesState();
  const library = new MtssStrategiesState();
  const queue = new MtssDecisionQueueState();
  let strategiesLoaded = false;
  let queueLoaded = false;

  const statusOptions = [{ value: ALL, label: MtssText.ALL_STATUSES }, ...Object.values(MtssCaseStatus).map((value) => ({ value, label: STATUS_LABEL[value] }))];
  const caseAreaOptions = [{ value: ALL, label: MtssText.ALL_AREAS }, ...areaOptions];
  const tierFilterOptions = [{ value: ALL, label: MtssText.ALL_TIERS }, ...tierOptions.map((option) => ({ value: option.value, label: TIER_LABEL[option.value] }))];
  const activeOptions = [
    { value: MtssActiveFilter.TRUE, label: MtssText.ACTIVE_ONLY },
    { value: MtssActiveFilter.FALSE, label: MtssText.RETIRED_ONLY },
    { value: MtssActiveFilter.ALL, label: MtssText.ALL_STRATEGIES },
  ];

  // Someone with no part in MTSS has no business here: this address goes home.
  $effect(() => {
    if (session.user && !allowed) void goto(Route.HOME, { replaceState: true });
  });

  onMount(() => {
    if (allowed) void cases.load();
  });

  function show(next: MtssTab) {
    tab = next;
    if (next === MtssTab.STRATEGIES && !strategiesLoaded) {
      strategiesLoaded = true;
      void library.load();
    }
    if (next === MtssTab.DECISIONS && !queueLoaded) {
      queueLoaded = true;
      void queue.load();
    }
  }
</script>

{#if allowed}
  <section class="page">
    <PageHeader title={MtssText.TITLE}>
      {#snippet action()}
        {#if tab === MtssTab.CASES && writer}
          <Button label={MtssText.OPEN_CASE} onclick={() => goto(Route.MTSS_NEW_CASE)} />
        {:else if tab === MtssTab.STRATEGIES && keeper}
          <Button label={MtssText.ADD_STRATEGY} onclick={() => library.openAdd()} />
        {/if}
      {/snippet}
    </PageHeader>

    <TabList id="mtss-views" label={MtssText.TABS_LABEL} {tabs} value={tab} onchange={show} />

    {#if tab === MtssTab.CASES}
      <div class="bar">
        <Select id="mtss-status" label={MtssText.STATUS_FILTER} options={statusOptions} value={cases.statusFilter} onchange={(value) => cases.setStatus(value)} />
        <Select id="mtss-area" label={MtssText.AREA_FILTER} options={caseAreaOptions} value={cases.areaFilter} onchange={(value) => cases.setArea(value)} />
      </div>
      {#if cases.status === LoadStatus.OK && cases.data}
        <MtssCaseTable list={cases} />
      {:else if cases.status === LoadStatus.UNAVAILABLE || cases.status === LoadStatus.FORBIDDEN || cases.status === LoadStatus.NOT_FOUND}
        <ErrorState title={MtssText.FAILED_TITLE} onretry={() => cases.load()} />
      {:else}
        <InlineLoader label={MtssText.LOADING} />
      {/if}
    {:else if tab === MtssTab.DECISIONS}
      <MtssDecisionQueue {queue} />
    {:else}
      <div class="bar">
        <Select id="mtss-tier" label={MtssText.TIER_FILTER} options={tierFilterOptions} value={library.tier} onchange={(value) => library.setTier(value)} />
        {#if keeper}
          <Select id="mtss-active" label={MtssText.ACTIVE_FILTER} options={activeOptions} value={library.active} onchange={(value) => library.setActive(value)} />
        {/if}
        <SearchInput
          id="mtss-strategy-search"
          label={MtssText.SEARCH_STRATEGIES}
          placeholder={MtssText.SEARCH_STRATEGIES_PLACEHOLDER}
          value={library.search}
          maxlength={LIMITS.MTSS_SEARCH_MAX}
          clearLabel={MtssText.SEARCH_CLEAR}
          oninput={(value) => library.setSearch(value)}
          onsubmit={() => library.runSearch()}
          onclear={() => library.clearSearch()}
        />
      </div>
      {#if library.status === LoadStatus.OK && library.data}
        <MtssStrategyTable {library} {keeper} />
      {:else if library.status === LoadStatus.UNAVAILABLE || library.status === LoadStatus.FORBIDDEN || library.status === LoadStatus.NOT_FOUND}
        <ErrorState title={MtssText.FAILED_TITLE} onretry={() => library.load()} />
      {:else}
        <InlineLoader label={MtssText.LOADING} />
      {/if}
      <MtssStrategyDetail {library} />
      <MtssStrategyDialog {library} />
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
    align-items: flex-end;
    gap: var(--space-3);
  }
</style>
