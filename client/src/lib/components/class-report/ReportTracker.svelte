<script lang="ts">
  import { Badge, Button, Checkbox, EmptyState, ErrorState, FilterBar, InlineLoader, ListPopover, Pagination, PeriodStepper, Select, StatRow, Table } from "#lib/components/ui/index.ts";
  import { LoadStatus } from "#lib/constants/academic.ts";
  import { ReportTrackerText, TrackerReport } from "#lib/constants/class-report.ts";
  import { ClassTableText, ClassText, LayoutText, ListText } from "#lib/constants/copy.ts";
  import { classRoute } from "#lib/constants/routes.ts";
  import { LIMITS } from "#lib/constants/limits.ts";
  import { BadgeTone, ButtonVariant } from "#lib/constants/ui.ts";
  import type { ReportTrackerState } from "#lib/stores/report-tracker.svelte.ts";
  import { approvalKey, approvalOf, TRACKER_LABEL, TRACKER_TONE, trackerCell, trackerHref, trackerState, trackerTip } from "#lib/utils/report-tracker.ts";

  let { tracker }: { tracker: ReportTrackerState } = $props();
  const reports = Object.values(TrackerReport) as string[];
</script>

{#snippet metaText()}<span>{tracker.meta}</span>{/snippet}

<div class="tracker">
  {#if tracker.status === LoadStatus.OK}
    <StatRow stats={tracker.stats} />
  {/if}

  <FilterBar label={LayoutText.FILTERS} end={tracker.status === LoadStatus.OK ? metaText : undefined}>
    <PeriodStepper
      text={tracker.monthText}
      title={ReportTrackerText.MONTH}
      previousLabel={ReportTrackerText.PREVIOUS_MONTH}
      nextLabel={ReportTrackerText.NEXT_MONTH}
      canNext={tracker.canNext}
      onprevious={() => tracker.step(-1)}
      onnext={() => tracker.step(1)}
    />
    <Select id="tracker-grade" label={ClassTableText.GRADE} hideLabel options={tracker.gradeChoices} value={tracker.grade} onchange={(value) => tracker.setGrade(value)} />
    <Select id="tracker-unit" label={ClassTableText.UNIT} hideLabel options={tracker.unitChoices} value={tracker.unit} onchange={(value) => tracker.setUnit(value)} />
    <Select id="tracker-status" label={ReportTrackerText.STATUS} hideLabel options={tracker.statusChoices} value={tracker.trackerStatus} onchange={(value) => tracker.setStatus(value)} />
    {#if tracker.filtersChanged}
      <Button label={ClassTableText.RESET_FILTERS} variant={ButtonVariant.GHOST} onclick={() => tracker.resetFilters()} />
    {/if}
  </FilterBar>

  {#if tracker.status === LoadStatus.OK}
    {#if tracker.view.slice.total === 0}
      <EmptyState title={ReportTrackerText.NOTHING} />
    {:else}
      {#if tracker.approvals.length > 0}
        <div class="approve-bar">
          <p class="hint">{ReportTrackerText.APPROVE_HINT}</p>
          <div class="approve-act">
            <span class="count">{tracker.selected.size} {ReportTrackerText.SELECTED}{tracker.selected.size > LIMITS.NARRATIVE_BATCH_MAX ? `, ${ReportTrackerText.TOO_MANY} ${LIMITS.NARRATIVE_BATCH_MAX}` : ""}</span>
            <Button label={ReportTrackerText.APPROVE_SELECTED} disabled={!tracker.canApprove} loading={tracker.approving} onclick={() => void tracker.approveSelected()} />
          </div>
        </div>
      {/if}
      <Table columns={tracker.columns} rows={tracker.view.slice.rows} rowKey={(row) => row.class.id} caption={ReportTrackerText.CAPTION}>
        {#snippet cell(row, column)}
          {#if column.key === "class"}
            <a class="class-link" href={classRoute(row.class.id)}>{row.class.name}</a>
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
          {:else if reports.includes(column.key)}
            {@const found = trackerCell(row, column.key as TrackerReport)}
            {#if found}
              {@const state = trackerState(found)}
              {@const approval = approvalOf(row, column.key as TrackerReport, tracker.month)}
              {@const failure = approval ? tracker.failures[approvalKey(approval)] : undefined}
              <span class="cell">
                {#if approval}
                  <Checkbox
                    id="approve-{approvalKey(approval)}"
                    label="{ReportTrackerText.SELECT} {row.class.name}, {column.label}"
                    hideLabel
                    checked={tracker.selected.has(approvalKey(approval))}
                    onchange={() => tracker.toggle(approvalKey(approval))}
                  />
                {/if}
              <a class="status" href={trackerHref(row, column.key as TrackerReport, tracker.month)} title={trackerTip(found)} aria-label="{ReportTrackerText.OPEN}: {row.class.name}, {column.label}, {TRACKER_LABEL[state]}">
                <Badge label={TRACKER_LABEL[state]} tone={TRACKER_TONE[state]} />
              </a>
                {#if failure}
                  <span title={failure}><Badge label={ReportTrackerText.NOT_APPROVED} tone={BadgeTone.DANGER} /></span>
                {/if}
              </span>
            {/if}
          {/if}
        {/snippet}
        {#snippet footer()}
          <Pagination id="tracker-pagination" slice={tracker.view.slice} pageSize={tracker.view.pageSize} onpage={(page) => tracker.view.goTo(page)} onpagesize={(size) => tracker.view.setPageSize(size)} />
        {/snippet}
      </Table>
      <p class="hint">{ReportTrackerText.HINT}</p>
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
  }

  .status {
    display: inline-flex;
    border-radius: var(--radius-sm);

    &:hover {
      text-decoration: none;
      filter: brightness(0.97);
    }

    &:focus-visible {
      @include focus-ring;
    }
  }

  .approve-bar {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-3);
    margin-bottom: calc(var(--space-6) * -0.5);
  }

  .approve-act {
    display: flex;
    align-items: center;
    gap: var(--space-3);
  }

  .count {
    color: var(--color-text-muted);
    font-size: var(--text-sm);
  }

  .cell {
    display: inline-flex;
    align-items: center;
    gap: var(--space-2);
  }

  .more {
    margin-left: var(--space-1);

    :global(.trigger) {
      color: var(--color-text-muted);
      font-weight: 400;
    }
  }

  .hint {
    color: var(--color-text-muted);
    font-size: var(--text-xs);
  }
</style>
