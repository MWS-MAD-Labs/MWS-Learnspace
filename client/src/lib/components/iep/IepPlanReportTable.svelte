<script lang="ts">
  import { ActionsMenu, Badge, EmptyState, ListPopover, Table } from "#lib/components/ui/index.ts";
  import { IepGoalListText, IepIncompleteText, IepPeriodText } from "#lib/constants/copy.ts";
  import { BadgeTone, type TableColumn } from "#lib/constants/ui.ts";
  import type { IepPlanReportState } from "#lib/stores/iep-plan-report.svelte.ts";
  import { canAllowIncomplete, canDeleteReport, canGenerateRow, canTakeBackAllowance, coverageCounts, notCounted, notCountedLabel, owedLabel, periodInProgress, weeksCell, type PeriodRow } from "#lib/utils/iep-plan-report.ts";
  import { REPORT_STATUS_LABEL, REPORT_STATUS_TONE } from "#lib/utils/iep-report.ts";

  type Props = { state: IepPlanReportState; mayWrite: boolean; mayManage: boolean; caption: string; ongenerate: (row: PeriodRow) => void; onopen: (row: PeriodRow) => void };

  let { state, mayWrite, mayManage, caption, ongenerate, onopen }: Props = $props();

  // One menu for every row, so the actions look alike whatever the state of the report.
  const actionsOf = (row: PeriodRow) => [
    ...(row.report ? [{ label: IepPeriodText.OPEN, action: () => onopen(row) }] : []),
    ...(mayWrite ? [{ label: row.report ? IepPeriodText.GENERATE_AGAIN : IepPeriodText.GENERATE, disabled: !canGenerateRow(row, mayWrite) || state.saving !== null, action: () => ongenerate(row) }] : []),
    ...(canAllowIncomplete(row, mayManage) ? [{ label: IepIncompleteText.ALLOW, disabled: state.saving !== null, action: () => state.openAllow(row) }] : []),
    ...(canTakeBackAllowance(row, mayManage) ? [{ label: IepIncompleteText.TAKE_BACK, disabled: state.saving !== null, action: () => state.takeBack(row) }] : []),
    ...(canDeleteReport(row.report, mayWrite) ? [{ label: IepGoalListText.DELETE_REPORT, disabled: state.saving !== null, action: () => state.remove(row) }] : []),
  ];

  const columns: readonly TableColumn[] = [
    { key: "period", label: IepPeriodText.PERIOD },
    { key: "weeks", label: IepPeriodText.WEEKS },
    { key: "needed", label: IepPeriodText.MISSING },
    { key: "notCounted", label: IepPeriodText.NOT_COUNTED },
    { key: "permission", label: IepIncompleteText.PERMISSION },
    { key: "report", label: IepPeriodText.REPORT },
    { key: "action", label: IepPeriodText.ACTION },
  ];
</script>

{#if state.rows.length === 0}
  <EmptyState title={IepPeriodText.EMPTY} />
{:else}
  <Table {columns} rows={state.rows} rowKey={(row) => row.start} {caption}>
    {#snippet cell(row, column)}
      {#if column.key === "period"}
        {row.label}
      {:else if column.key === "weeks"}
        {weeksCell(row.coverage)}
      {:else if column.key === "needed"}
        {@const owed = coverageCounts(row.coverage).owed}
        {#if owed.length === 0}
          {IepPeriodText.NONE}
        {:else if owed.length === 1}
          <span title={owedLabel(owed[0]!, true)}>{owedLabel(owed[0]!)}</span>
        {:else}
          <ListPopover
            id="iep-owed-{row.start}"
            label="{owed.length} {IepPeriodText.MISSING_MANY}"
            dialogLabel="{IepPeriodText.MISSING_LIST}: {row.label}"
            groups={[{ items: owed.map((week) => ({ label: owedLabel(week, true) })) }]}
          />
        {/if}
      {:else if column.key === "notCounted"}
        {@const skipped = notCounted(row.coverage)}
        {#if skipped.length === 0}
          {IepPeriodText.NONE}
        {:else if skipped.length === 1}
          <span title={notCountedLabel(skipped[0]!, true)}>{notCountedLabel(skipped[0]!)}</span>
        {:else}
          <ListPopover
            id="iep-not-counted-{row.start}"
            label="{skipped.length} {IepPeriodText.NOT_COUNTED_MANY}"
            dialogLabel="{IepPeriodText.NOT_COUNTED_LIST}: {row.label}"
            groups={[{ items: skipped.map((week) => ({ label: notCountedLabel(week, true) })) }]}
          />
        {/if}
      {:else if column.key === "permission"}
        {@const allowance = row.coverage?.incomplete_allowance}
        {#if allowance}
          <ListPopover
            id="iep-allowance-{row.start}"
            label={IepIncompleteText.PERMISSION_GIVEN}
            dialogLabel="{IepIncompleteText.PERMISSION}: {row.label}"
            groups={[{ items: [{ label: allowance.reason, hint: `${IepIncompleteText.PERMISSION_FROM} ${allowance.granted_by}` }] }]}
          />
        {:else}
          {IepPeriodText.NONE}
        {/if}
      {:else if column.key === "report"}
        {#if row.report}
          <Badge label={REPORT_STATUS_LABEL[row.report.status]} tone={REPORT_STATUS_TONE[row.report.status]} />
        {:else if periodInProgress(row.coverage)}
          <Badge label={IepPeriodText.IN_PROGRESS} tone={BadgeTone.INFO} />
        {:else}
          <Badge label={IepPeriodText.NOT_GENERATED} tone={BadgeTone.NEUTRAL} />
        {/if}
      {:else}
        {@const items = actionsOf(row)}
        {#if items.length === 0}
          {IepPeriodText.NONE}
        {:else}
          <ActionsMenu id="iep-period-{row.start}" label="{IepPeriodText.ACTION}: {row.label}" {items} />
        {/if}
      {/if}
    {/snippet}
  </Table>
{/if}
