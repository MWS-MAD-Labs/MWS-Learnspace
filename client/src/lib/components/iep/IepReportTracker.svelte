<script lang="ts">
  import SetupGaps from "#lib/components/class-report/SetupGaps.svelte";
  import TrackerCell from "#lib/components/class-report/TrackerCell.svelte";
  import TrackerPeople from "#lib/components/class-report/TrackerPeople.svelte";
  import { Button, EmptyState, ErrorState, FilterBar, InlineLoader, Pagination, PeriodStepper, Select, Table } from "#lib/components/ui/index.ts";
  import { LoadStatus } from "#lib/constants/academic.ts";
  import { ReportTrackerText } from "#lib/constants/class-report.ts";
  import { ClassTableText, ClassText, LayoutText } from "#lib/constants/copy.ts";
  import { ButtonVariant } from "#lib/constants/ui.ts";
  import type { IepReportTrackerState } from "#lib/stores/iep-report-tracker.svelte.ts";
  import { canReviewReports } from "#lib/utils/iep-report.ts";
  import { IEP_BLOCK_TIP, iepRowHref, iepSetupGaps, IepTrackerColumn, partsOf } from "#lib/utils/iep-report-tracker.ts";

  let { tracker, permissions }: { tracker: IepReportTrackerState; permissions: readonly string[] } = $props();

  // An SE teacher has a few students of their own, with nothing to filter.
  const reviews = $derived(canReviewReports(permissions));
  const gaps = $derived(tracker.status === LoadStatus.OK ? iepSetupGaps(tracker.items, tracker.kind, permissions) : []);
</script>

<div class="tracker">
  <SetupGaps {gaps} />

  <FilterBar label={LayoutText.FILTERS}>
    <PeriodStepper
      text={tracker.monthText}
      title={ReportTrackerText.MONTH}
      previousLabel={ReportTrackerText.PREVIOUS_MONTH}
      nextLabel={ReportTrackerText.NEXT_MONTH}
      canNext={tracker.canNext}
      onprevious={() => tracker.step(-1)}
      onnext={() => tracker.step(1)}
    />
    {#if tracker.kinds.length > 0}
      <Select id="iep-tracker-kind" label={ReportTrackerText.KIND} hideLabel options={tracker.kinds} value={tracker.kind} onchange={(value) => tracker.setKind(value)} />
    {/if}
    {#if tracker.weeks.length > 0 && tracker.week}
      <Select id="iep-tracker-week" label={ReportTrackerText.WEEK} hideLabel options={tracker.weeks} value={tracker.week} onchange={(value) => tracker.setWeek(value)} />
    {/if}
    {#if reviews}
      <Select id="iep-tracker-unit" label={ClassTableText.UNIT} hideLabel options={tracker.unitChoices} value={tracker.filters.unit} onchange={(unit) => tracker.setFilters({ unit })} />
      <Select id="iep-tracker-status" label={ReportTrackerText.STATUS} hideLabel options={tracker.statusChoices} value={tracker.filters.status} onchange={(status) => tracker.setFilters({ status })} />
      {#if tracker.filtersChanged}
        <Button label={ClassTableText.RESET_FILTERS} variant={ButtonVariant.GHOST} onclick={() => tracker.resetFilters()} />
      {/if}
    {/if}
  </FilterBar>

  {#if tracker.status === LoadStatus.OK && tracker.data}
    {@const data = tracker.data}
    {#if tracker.view.slice.total === 0}
      <EmptyState title={ReportTrackerText.NOTHING_IEP} />
    {:else}
      <Table columns={tracker.columns} rows={tracker.view.slice.rows} rowKey={(row) => row.student.id} caption={ReportTrackerText.CAPTION_IEP} stackOnMobile={false}>
        {#snippet cell(row, column)}
          {#if column.key === IepTrackerColumn.STUDENT}
            <a class="student-link" href={iepRowHref(row, data, permissions)}>{row.student.full_name}</a>
          {:else if column.key === IepTrackerColumn.CLASS}
            {row.class_name ?? ClassText.EMPTY_VALUE}
          {:else if column.key === IepTrackerColumn.SE_TEACHER}
            <TrackerPeople id="iep-tracker-teachers-{row.student.id}" people={row.se_teachers} dialogLabel="{ReportTrackerText.SE_TEACHERS} {row.student.full_name}" />
          {:else}
            <TrackerCell id="iep-tracker-review-{row.student.id}" name={row.student.full_name} column={column.key} report={row.report} deadline={data.fill_deadline} parts={partsOf(data.kind)} tips={IEP_BLOCK_TIP} />
          {/if}
        {/snippet}
        {#snippet footer()}
          <Pagination id="iep-tracker-pagination" slice={tracker.view.slice} pageSize={tracker.view.pageSize} onpage={(page) => tracker.view.goTo(page)} onpagesize={(size) => tracker.view.setPageSize(size)} />
        {/snippet}
      </Table>
    {/if}
  {:else if tracker.status === LoadStatus.LOADING}
    <InlineLoader label={ReportTrackerText.LOADING} />
  {:else}
    <ErrorState title={ReportTrackerText.FAILED_IEP} onretry={() => tracker.load()} />
  {/if}
</div>

<style lang="scss">
  .tracker {
    display: flex;
    flex-direction: column;
    gap: var(--space-6);
  }

  .student-link {
    font-weight: 600;
    white-space: nowrap;
  }
</style>
