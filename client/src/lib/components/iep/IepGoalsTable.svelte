<script lang="ts">
  import ClampedText from "./ClampedText.svelte";
  import GoalStatus from "./GoalStatus.svelte";
  import GoalTag from "./GoalTag.svelte";
  import IepGoalRevisionDialog from "./IepGoalRevisionDialog.svelte";
  import IepHistoryDialog from "./IepHistoryDialog.svelte";
  import IepNoteList from "./IepNoteList.svelte";
  import IepReopenDialog from "./IepReopenDialog.svelte";
  import { ActionsMenu, ListPopover, Pagination, SegmentedControl, Table } from "#lib/components/ui/index.ts";
  import { IepGoalListText, IepGoalReviewLabel, IepPlanText, IepText } from "#lib/constants/copy.ts";
  import { ALL_GOAL_STATUSES, IepGoalReviewStatus, IepGoalStatus } from "#lib/constants/iep.ts";
  import type { IepDesignState } from "#lib/stores/iep-design.svelte.ts";
  import { GOAL_TABLE_COLUMNS, goalMenuItems, ownersList } from "#lib/utils/iep-goal-table.ts";
  import { GOAL_STATUS_LABEL, hasBothGoalStatuses } from "#lib/utils/iep.ts";
  import type { IepDesign } from "#lib/validation/iep.ts";

  // The goals of the year with where each stands, to read. The words come from the Plan IEP; here the coordinator only reopens an achieved goal
  // and decides on one that was written before the Plan IEP was the place for it.
  let { state, design }: { state: IepDesignState; design: IepDesign } = $props();

  const filters: { value: IepGoalStatus | typeof ALL_GOAL_STATUSES; label: string }[] = [
    { value: ALL_GOAL_STATUSES, label: IepGoalListText.ALL },
    { value: IepGoalStatus.ACTIVE, label: IepGoalListText.ACTIVE },
    { value: IepGoalStatus.ACHIEVED, label: IepGoalListText.ACHIEVED },
  ];
</script>

{#snippet pages()}
  <Pagination id="iep-goals" slice={state.goalRows} pageSize={state.goalPageSize} onpage={(page) => state.setGoalPage(page)} onpagesize={(size) => state.setGoalPageSize(size)} />
{/snippet}

<section class="goals" aria-labelledby="iep-goals-title">
  <h2 id="iep-goals-title">{IepPlanText.GOALS_TITLE}</h2>
  <IepNoteList notes={design.notes} {state} canWrite={design.can_write} canManage={design.can_manage} />
  <!-- The filter is for a plan that has both active and achieved goals. -->
  {#if hasBothGoalStatuses(design.goals)}
    <SegmentedControl id="iep-goal-filter" legend={IepGoalListText.FILTER_LEGEND} options={filters} value={state.goalFilter} onchange={(value) => state.setGoalFilter(value)} />
  {/if}
  <Table footer={state.goalRows.total > 0 ? pages : undefined} columns={GOAL_TABLE_COLUMNS} rows={state.goalRows.rows} rowKey={(goal) => goal.id} caption={IepGoalListText.CAPTION}>
    {#snippet cell(goal, column)}
      {#if column.key === "number"}
        <GoalTag number={goal.number} />
      {:else if column.key === "short"}
        {#if goal.current.short_goal?.number}
          {goal.current.short_goal.number}
        {:else}
          <span class="muted">{IepGoalListText.NONE}</span>
        {/if}
      {:else if column.key === "goal"}
        <ClampedText text={goal.current.goal_points.join(" ")} lines={3} />
      {:else if column.key === "status"}
        <GoalStatus label={GOAL_STATUS_LABEL[goal.status]} achieved={goal.status !== IepGoalStatus.ACTIVE} />
      {:else if column.key === "review"}
        <GoalStatus label={IepGoalReviewLabel[goal.review_status]} achieved={goal.review_status === IepGoalReviewStatus.APPROVED} />
      {:else if column.key === "baseline"}
        {#if goal.current.baseline_score}
          <span title={goal.current.baseline_response ?? undefined}>{goal.current.baseline_score}</span>
        {:else}
          <span class="muted">{IepGoalListText.NONE}</span>
        {/if}
      {:else if column.key === "version"}
        {goal.current.version}
      {:else if column.key === "owners"}
        {#if goal.current.owners.length === 0}
          <span class="muted">{IepText.NO_OWNER}</span>
        {:else}
          <ListPopover id="owners-{goal.id}" label={String(goal.current.owners.length)} dialogLabel={IepText.OWNERS} groups={ownersList(goal.current.owners)} />
        {/if}
      {:else if column.key === "actions"}
        {@const items = goalMenuItems(goal, design.can_manage, state)}
        {#if items.length > 0}
          <ActionsMenu id="iep-goal-actions-{goal.id}" label="{IepGoalListText.ROW_ACTIONS}: {goal.current.goal_points[0]}" {items} />
        {/if}
      {:else}
        <ClampedText text={goal.current.strategy_points.join(" ")} lines={3} />
      {/if}
    {/snippet}
  </Table>
</section>
<IepReopenDialog {state} />
<IepGoalRevisionDialog {state} />
<IepHistoryDialog {state} />

<style lang="scss">
  .goals {
    display: flex;
    flex-direction: column;
    gap: var(--space-4);
    min-width: 0;
  }

  h2 {
    margin: 0;
    font-size: var(--text-md);
  }

  .muted {
    color: var(--color-text-muted);
  }
</style>
