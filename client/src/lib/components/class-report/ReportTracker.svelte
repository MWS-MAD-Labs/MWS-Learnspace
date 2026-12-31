<script lang="ts">
  import SetupGaps from "./SetupGaps.svelte";
  import TrackerCell from "./TrackerCell.svelte";
  import TrackerPeople from "./TrackerPeople.svelte";
  import { Button, Checkbox, EmptyState, ErrorState, FilterBar, InlineLoader, Pagination, PeriodStepper, Select, Table } from "#lib/components/ui/index.ts";
  import { LoadStatus } from "#lib/constants/academic.ts";
  import { ReportTrackerText } from "#lib/constants/class-report.ts";
  import { ClassTableText, LayoutText, ListText } from "#lib/constants/copy.ts";
  import { ButtonVariant } from "#lib/constants/ui.ts";
  import type { ReportTrackerState } from "#lib/stores/report-tracker.svelte.ts";
  import { approvalKey, approvalOf, canTrackReports, PICK_COLUMN, rowApprovals, rowHref, setupGaps, TrackerColumn } from "#lib/utils/report-tracker.ts";

  let { tracker, permissions }: { tracker: ReportTrackerState; permissions: readonly string[] } = $props();

  // A teacher has a few classes of their own, with nothing to filter.
  const reviews = $derived(canTrackReports(permissions));
  const gaps = $derived(tracker.status === LoadStatus.OK ? setupGaps(tracker.items, permissions) : []);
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
    {#if tracker.items.length > 0}<span class="report">{tracker.reportName}</span>{/if}
    {#if reviews}
      <Select id="tracker-unit" label={ClassTableText.UNIT} hideLabel options={tracker.unitChoices} value={tracker.unit} onchange={(value) => tracker.setUnit(value)} />
      <Select id="tracker-status" label={ReportTrackerText.STATUS} hideLabel options={tracker.statusChoices} value={tracker.trackerStatus} onchange={(value) => tracker.setStatus(value)} />
      {#if tracker.filtersChanged}
        <Button label={ClassTableText.RESET_FILTERS} variant={ButtonVariant.GHOST} onclick={() => tracker.resetFilters()} />
      {/if}
    {/if}
    {#snippet end()}
      {#if tracker.status === LoadStatus.OK && tracker.approvals.length > 0}
        {#if tracker.selected.size > 0}<span>{tracker.selected.size} {ReportTrackerText.SELECTED}</span>{/if}
        <Button label={tracker.approveLabel} disabled={!tracker.canApprove} loading={tracker.approving} onclick={() => void tracker.approveSelected()} />
      {/if}
    {/snippet}
  </FilterBar>

  {#if tracker.status === LoadStatus.OK}
    {#if tracker.view.slice.total === 0}
      <EmptyState title={ReportTrackerText.NOTHING} />
    {:else}
      <Table columns={tracker.columns} rows={tracker.view.slice.rows} rowKey={(row) => row.class.id} caption={ReportTrackerText.CAPTION} stackOnMobile={false}>
        {#snippet header(column)}
          {#if column.key === PICK_COLUMN}
            <Checkbox id="tracker-pick-all" label={ReportTrackerText.SELECT_ALL} hideLabel checked={tracker.allSelected} indeterminate={tracker.selected.size > 0 && !tracker.allSelected} disabled={tracker.pickable.length === 0} onchange={() => tracker.toggleAll()} />
          {:else}
            {column.label}
          {/if}
        {/snippet}
        {#snippet cell(row, column)}
          {#if column.key === PICK_COLUMN}
            <Checkbox id="tracker-pick-{row.class.id}" label="{ReportTrackerText.SELECT} {row.class.name}" hideLabel checked={tracker.selected.has(row.class.id)} disabled={rowApprovals(row, tracker.month).length === 0} onchange={() => tracker.toggle(row.class.id)} />
          {:else if column.key === "class"}
            <a class="class-link" href={rowHref(row, tracker.month, permissions)}>{row.class.name}</a>
          {:else if column.key === "homeroom"}
            <TrackerPeople id="tracker-homeroom-{row.class.id}" people={row.homeroom} dialogLabel="{ListText.HOMEROOM_LIST} {row.class.name}" />
          {:else}
            {@const approval = column.key === TrackerColumn.WAITING ? approvalOf(row, tracker.month) : null}
            {@const failure = approval ? tracker.failures[approvalKey(approval)] : undefined}
            <TrackerCell id="tracker-review-{row.class.id}" name={row.class.name} column={column.key} report={row.report} deadline={tracker.deadline} {failure} />
          {/if}
        {/snippet}
        {#snippet footer()}
          <Pagination id="tracker-pagination" slice={tracker.view.slice} pageSize={tracker.view.pageSize} onpage={(page) => tracker.view.goTo(page)} onpagesize={(size) => tracker.view.setPageSize(size)} />
        {/snippet}
      </Table>
    {/if}
  {:else if tracker.status === LoadStatus.LOADING}
    <InlineLoader label={ReportTrackerText.LOADING} />
  {:else}
    <ErrorState title={ReportTrackerText.FAILED} onretry={() => tracker.load()} />
  {/if}
</div>

<style lang="scss">
  .tracker {
    display: flex;
    flex-direction: column;
    gap: var(--space-6);
  }

  .class-link {
    font-weight: 600;
    white-space: nowrap;
  }

  .report {
    display: flex;
    align-items: center;
    min-height: var(--control-height);
    color: var(--color-text-muted);
    font-size: var(--text-sm);
  }
</style>
