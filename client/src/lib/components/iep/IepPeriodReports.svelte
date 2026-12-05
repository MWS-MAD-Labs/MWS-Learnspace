<script lang="ts">
  import { onMount } from "svelte";
  import { goto } from "$app/navigation";
  import { page } from "$app/state";
  import IepDocSection from "./IepDocSection.svelte";
  import IepMonthPanel from "./IepMonthPanel.svelte";
  import ReportShell from "#lib/components/class-report/ReportShell.svelte";
  import { Badge, EmptyState, ErrorState, InlineLoader, SearchInput, Table } from "#lib/components/ui/index.ts";
  import { LoadStatus } from "#lib/constants/academic.ts";
  import { ClassText, IepPeriodListText, RosterText } from "#lib/constants/copy.ts";
  import type { IepReportType } from "#lib/constants/iep.ts";
  import { LIMITS } from "#lib/constants/limits.ts";
  import { iepNarrativeListRoute } from "#lib/constants/routes.ts";
  import { IepPeriodReportsState } from "#lib/stores/iep-period-reports.svelte.ts";
  import { DOCUMENT_LIST_COLUMNS, NARRATIVE_LIST_COLUMNS, IEP_KIND_TAB, PERIOD_PARAM, PERIOD_RAIL_TITLE, PeriodColumn, filterByName, narrativeStatusLabel, periodCell, periodRailRows, periodRowHref } from "#lib/utils/iep-period-reports.ts";
  import { REPORT_STATUS_LABEL, REPORT_STATUS_TONE } from "#lib/utils/iep-report.ts";

  // One row for each student of the SE teacher with the report of a kind and a period. In the Narrative tab a row opens the cards of its narrative, in the tab
  // of a kind it opens the document of the student.
  let { type, narrative = false }: { type: IepReportType; narrative?: boolean } = $props();
  // svelte-ignore state_referenced_locally
  const reports = new IepPeriodReportsState(type, page.url.searchParams.get(PERIOD_PARAM));
  let search = $state("");
  const columns = narrative ? NARRATIVE_LIST_COLUMNS : DOCUMENT_LIST_COLUMNS;
  const rows = $derived(periodRailRows(reports.periods));
  const shown = $derived(filterByName(reports.items, search));

  function choose(start: string) {
    const base = narrative ? iepNarrativeListRoute(type) : IEP_KIND_TAB[type];
    void goto(`${base}${base.includes("?") ? "&" : "?"}${PERIOD_PARAM}=${encodeURIComponent(start)}`, { replaceState: true });
    void reports.setPeriod(start);
  }

  onMount(() => void reports.load());
</script>

<section class="list">
  {#if reports.status === LoadStatus.LOADING && reports.periods.length === 0}
    <InlineLoader label={IepPeriodListText.LOADING} />
  {:else if reports.status !== LoadStatus.OK && reports.status !== LoadStatus.LOADING}
    <ErrorState title={IepPeriodListText.FAILED} onretry={() => void reports.load()} />
  {:else if reports.periods.length === 0}
    <EmptyState title={IepPeriodListText.NO_PERIODS} />
  {:else}
    <ReportShell>
      {#snippet side()}
        <IepMonthPanel title={PERIOD_RAIL_TITLE[type]} split={false} {rows} selected={reports.period} onselect={choose} />
      {/snippet}
      <IepDocSection plain id="iep-period-students-{type}" number={1} title={IepPeriodListText.STUDENTS}>
        <SearchInput id="iep-period-search-{type}" label={RosterText.SEARCH_STUDENTS} placeholder={RosterText.SEARCH_STUDENTS_PLACEHOLDER} maxlength={LIMITS.IEP_SEARCH_MAX} clearLabel={RosterText.SEARCH_CLEAR} value={search} oninput={(value) => (search = value)} onclear={() => (search = "")} />
        {#if reports.status === LoadStatus.LOADING}
          <InlineLoader label={IepPeriodListText.LOADING} />
        {:else if shown.length === 0}
          <EmptyState title={reports.items.length === 0 ? IepPeriodListText.NO_REPORTS : ClassText.NO_MATCH} />
        {:else}
          <Table {columns} rows={shown} rowKey={(item) => item.id} caption={IepPeriodListText.CAPTION} stackOnMobile={false} stickyFirst>
            {#snippet cell(item, column)}
              {#if column.key === PeriodColumn.STUDENT}
                <a class="link" href={periodRowHref(item, narrative)}>{item.student.full_name}</a>
              {:else if column.key === PeriodColumn.STATUS}
                <Badge label={REPORT_STATUS_LABEL[item.status]} tone={REPORT_STATUS_TONE[item.status]} />
              {:else if column.key === PeriodColumn.NARRATIVE}
                <span>{periodCell(item, column.key)}</span>
                {#if narrativeStatusLabel(item)}<Badge label={narrativeStatusLabel(item) ?? ""} />{/if}
              {:else}
                {periodCell(item, column.key)}
              {/if}
            {/snippet}
          </Table>
        {/if}
      </IepDocSection>
    </ReportShell>
  {/if}
</section>

<style lang="scss">
  .list {
    display: flex;
    flex-direction: column;
    gap: var(--space-4);
  }

  .link {
    color: var(--color-primary);
    font-weight: 500;
    text-decoration: none;

    &:hover,
    &:focus-visible {
      text-decoration: underline;
      text-underline-offset: 2px;
    }
  }
</style>
