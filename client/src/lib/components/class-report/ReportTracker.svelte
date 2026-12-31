<script lang="ts">
  import { Badge, Button, Checkbox, EmptyState, ErrorState, FilterBar, InlineLoader, ListPopover, Pagination, PeriodStepper, Select, Table } from "#lib/components/ui/index.ts";
  import { LoadStatus } from "#lib/constants/academic.ts";
  import { ReportTrackerText } from "#lib/constants/class-report.ts";
  import { ClassTableText, ClassText, LayoutText, ListText } from "#lib/constants/copy.ts";
  import { REPORT_REVIEW_PHASES_ROUTE } from "#lib/constants/routes.ts";
  import { BadgeTone, ButtonVariant } from "#lib/constants/ui.ts";
  import type { ReportTrackerState } from "#lib/stores/report-tracker.svelte.ts";
  import { approvalKey, approvalOf, canTrackReports, draftValue, PICK_COLUMN, reviewValue, rowApprovals, rowHref, sentValue, setupGaps, signOffValue, TrackerColumn, trailItems, waitingValue, type TrackerValue } from "#lib/utils/report-tracker.ts";

  let { tracker, permissions }: { tracker: ReportTrackerState; permissions: readonly string[] } = $props();

  // A teacher has a few classes of their own, with nothing to filter.
  const reviews = $derived(canTrackReports(permissions));
  const gaps = $derived(tracker.status === LoadStatus.OK ? setupGaps(tracker.items, permissions) : []);
</script>

{#snippet value(given: TrackerValue | null)}
  {#if !given}
    {ClassText.EMPTY_VALUE}
  {:else if "badge" in given}
    <span title={given.title}><Badge label={given.badge} tone={given.tone} /></span>
  {:else}
    <span title={given.title}>{given.text}</span>
  {/if}
{/snippet}

<div class="tracker">
  {#if gaps.length > 0}
    <div class="gaps" role="status">
      <div>
        {#each gaps as gap (gap)}<p>{gap}</p>{/each}
      </div>
      <a href={REPORT_REVIEW_PHASES_ROUTE}>{ReportTrackerText.OPEN_SETUP}</a>
    </div>
  {/if}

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
            {#if row.homeroom.length > 0}
              {row.homeroom[0]!.name}
              {#if row.homeroom.length > 1}
                <span class="more">
                  <ListPopover
                    id="tracker-homeroom-{row.class.id}"
                    label="+{row.homeroom.length - 1}"
                    dialogLabel="{ListText.HOMEROOM_LIST} {row.class.name}"
                    groups={[{ items: row.homeroom.map((teacher) => ({ label: teacher.name })) }]}
                  />
                </span>
              {/if}
            {:else}
              {ClassText.EMPTY_VALUE}
            {/if}
          {:else if column.key === TrackerColumn.DRAFT}
            {@render value(draftValue(row.report))}
          {:else if column.key === TrackerColumn.REVIEW}
            {@const review = reviewValue(row.report)}
            {#if review && "rounds" in review}
              {@const title = `${ReportTrackerText.REVIEW} · ${row.class.name}`}
              <ListPopover id="tracker-review-{row.class.id}" label={review.rounds} dialogLabel={title} groups={[{ items: trailItems(row.report, tracker.deadline) }]} />
            {:else}
              {@render value(review)}
            {/if}
          {:else if column.key === TrackerColumn.SIGN_OFF}
            {@render value(signOffValue(row.report))}
          {:else if column.key === TrackerColumn.SENT}
            {@render value(sentValue(row.report))}
          {:else}
            {@const approval = approvalOf(row, tracker.month)}
            {@const failure = approval ? tracker.failures[approvalKey(approval)] : undefined}
            {@render value(failure ? { badge: ReportTrackerText.NOT_APPROVED, tone: BadgeTone.DANGER, title: failure } : waitingValue(row.report))}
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

  .gaps {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-2) var(--space-4);
    padding: var(--space-3) var(--space-4);
    border-radius: var(--radius-md);
    background: var(--color-warning-soft);
    color: var(--color-warning);
    font-size: var(--text-sm);

    p {
      margin: 0;
    }
  }

  .more {
    margin-left: var(--space-1);

    :global(.trigger) {
      color: var(--color-text-muted);
      font-weight: 400;
    }
  }
</style>
