<script lang="ts">
  import { Plus, RotateCcw } from "@lucide/svelte";
  import { onMount } from "svelte";
  import { Badge, Button, EmptyState, ErrorState, IconButton, InlineLoader, ListPopover, SegmentedControl, Select, Table } from "#lib/components/ui/index.ts";
  import { LoadStatus } from "#lib/constants/academic.ts";
  import { IepPlanBoardText } from "#lib/constants/copy.ts";
  import { iepStudentRoute } from "#lib/constants/routes.ts";
  import { IepBoardMode } from "#lib/constants/iep.ts";
  import { BadgeTone, ButtonSize, ButtonVariant, IconButtonSize, type TableColumn } from "#lib/constants/ui.ts";
  import { session } from "#lib/stores/session.svelte.ts";
  import { IepPlanBoardState } from "#lib/stores/iep-plan-board.svelte.ts";
  import { WEEK_STATUS_LABEL, WEEK_STATUS_TONE, canAddGroup, canDecideRow, canDecidePlans, canSubmitAll, canApproveAll, canWritePlans, monthOptions, revisionListGroups, weekOptions } from "#lib/utils/iep-plan-board.ts";
  import IepRevisionDialog from "./IepRevisionDialog.svelte";
  import IepPlanBoardGroup from "./IepPlanBoardGroup.svelte";
  import IepPlanBoardSaved from "./IepPlanBoardSaved.svelte";
  import IepWeekNarrative from "./IepWeekNarrative.svelte";
  import IepWeekSend from "./IepWeekSend.svelte";
  import IepWeekScoring from "./IepWeekScoring.svelte";

  // The plan of a month for all the students of the SE teacher: the goals written once for groups of them.
  const board = new IepPlanBoardState();
  const months = monthOptions();
  const permissions = $derived(session.user?.permissions ?? []);
  const writes = $derived(canWritePlans(permissions));
  const decides = $derived(canDecidePlans(permissions));
  const columns: readonly TableColumn[] = [
    { key: "student", label: IepPlanBoardText.STUDENT },
    { key: "goals", label: IepPlanBoardText.GOALS },
    { key: "status", label: IepPlanBoardText.STATUS },
    { key: "revision", label: IepPlanBoardText.REVISION_COLUMN },
    { key: "actions", label: "" },
  ];
  const modes = [
    { value: IepBoardMode.EVERYONE, label: IepPlanBoardText.MODE_EVERYONE },
    { value: IepBoardMode.GROUPS, label: IepPlanBoardText.MODE_GROUPS },
  ];
  // Only the form of the side chosen is shown; what is written on the other side is kept.
  const shown = $derived(board.groups.filter((group) => group.is_rest === (board.mode === IepBoardMode.EVERYONE)));
  onMount(() => void board.load());
</script>

<section class="board">
  <div class="bar">
    <Select id="iep-plan-month" label={IepPlanBoardText.MONTH} hideLabel options={months} value={board.month} onchange={(value) => void board.setMonth(value)} />
    {#if board.week && board.weeks.length > 0}
      <Select id="iep-plan-week" label={IepPlanBoardText.WEEK} hideLabel options={weekOptions(board.weeks)} value={board.week} onchange={(value) => void board.setWeek(value)} />
    {/if}
  </div>

  {#if board.status === LoadStatus.LOADING && board.rows.length === 0}
    <InlineLoader label={IepPlanBoardText.LOADING} />
  {:else if board.status !== LoadStatus.OK && board.status !== LoadStatus.LOADING}
    <ErrorState title={IepPlanBoardText.FAILED} onretry={() => void board.load()} />
  {:else if board.rows.length === 0}
    <EmptyState title={IepPlanBoardText.NO_PLANS} />
  {:else}
    <div class="groups">
      <div class="intro">
        <div class="intro-head"><h2>{IepPlanBoardText.WEEKS_TITLE}</h2></div>
        <p>{decides && !writes ? IepPlanBoardText.WEEKS_HINT_MANAGER : IepPlanBoardText.WEEKS_HINT_WRITER}</p>
      </div>
      <div class="bulk">
        {#if writes}<Button label={IepPlanBoardText.SUBMIT_ALL} size={ButtonSize.COMPACT} disabled={!canSubmitAll(board.rows, permissions) || board.acting !== null} loading={board.acting === "submit"} onclick={() => void board.bulk("submit")} />{/if}
        {#if decides}<Button label={IepPlanBoardText.APPROVE_ALL} size={ButtonSize.COMPACT} disabled={!canApproveAll(board.rows, permissions) || board.acting !== null} loading={board.acting === "approve"} onclick={() => void board.bulk("approve")} />{/if}
      </div>
      <Table {columns} rows={board.rows} rowKey={(row) => row.plan_id} caption={IepPlanBoardText.WEEKS_CAPTION}>
        {#snippet cell(row, column)}
          {#if column.key === "student"}
            <a class="name" href={iepStudentRoute(row.student.id)}>{row.student.full_name}</a>
          {:else if column.key === "goals"}
            {row.active_goal_count}
          {:else if column.key === "status"}
            <Badge label={WEEK_STATUS_LABEL[row.week_status]} tone={WEEK_STATUS_TONE[row.week_status]} />
          {:else if column.key === "revision"}
            {#if row.revision_notes.length > 0}
              <ListPopover id="revision-{row.plan_id}" label={String(row.revision_notes.length)} dialogLabel="{IepPlanBoardText.REVISION_LIST} {row.student.full_name}" groups={revisionListGroups(row.revision_notes)} />
            {/if}
          {:else}
            <span class="row-actions">
              {#if canDecideRow(row, permissions)}
                <Button label={IepPlanBoardText.APPROVE} size={ButtonSize.COMPACT} loading={board.acting === row.plan_id} onclick={() => void board.approve(row)} />
                <Button label={IepPlanBoardText.REQUEST_REVISION} size={ButtonSize.COMPACT} disabled={board.acting === row.plan_id} onclick={() => board.openRevision(row)} />
              {/if}
            </span>
          {/if}
        {/snippet}
      </Table>
      {#if board.refusal && !writes}<p class="problem" role="alert">{board.refusal}</p>{/if}
    </div>
    {#if writes}
    <div class="groups">
      <div class="intro">
        <div class="intro-head">
          <h2>{IepPlanBoardText.GROUPS_TITLE}</h2>
        </div>
        <p>{IepPlanBoardText.GROUPS_HINT}</p>
      </div>
      <IepPlanBoardSaved {board} />
      <div class="controls">
        <SegmentedControl id="iep-board-mode" legend={IepPlanBoardText.MODE_LEGEND} options={modes} value={board.mode} onchange={(value) => board.setMode(value)} />
        <div class="tools">
          {#if board.hasEntries}<IconButton label={IepPlanBoardText.RESET} icon={RotateCcw} variant={ButtonVariant.GHOST} size={IconButtonSize.COMPACT} disabled={board.working} onclick={() => void board.reset()} />{/if}
          {#if board.mode === IepBoardMode.GROUPS && canAddGroup(board.groups)}
            <IconButton label={IepPlanBoardText.ADD_GROUP} icon={Plus} variant={ButtonVariant.GHOST} size={IconButtonSize.COMPACT} onclick={() => board.addGroup()} />
          {/if}
        </div>
      </div>
      {#each shown as group, index (group.key)}
        <IepPlanBoardGroup {board} {group} title={group.is_rest ? IepPlanBoardText.REST_NAME : `${IepPlanBoardText.GROUP_NAME} ${index + 1}`} />
      {/each}
      <div class="apply">
        <Button label={IepPlanBoardText.APPLY} disabled={!board.canApply} loading={board.working} onclick={() => void board.apply()} />
      </div>
      {#if board.refusal}<p class="problem" role="alert">{board.refusal}</p>{/if}
      {#if !board.canApply && !board.working}
        <!-- One reason at a time, the first that stands in the way. -->
        {#if board.blockers[0]}<p class="blocker" role="status">{board.blockers[0]}</p>{/if}
      {/if}
      {#if board.outcome}
        <div class="outcome" role="status">
          <p>{board.outcome.applied}</p>
          {#if board.outcome.skipped.length > 0}
            <h3>{IepPlanBoardText.SKIPPED_TITLE} <Badge label={String(board.outcome.skipped.length)} tone={BadgeTone.WARNING} /></h3>
            <ul>{#each board.outcome.skipped as line (line)}<li>{line}</li>{/each}</ul>
          {/if}
        </div>
      {/if}
    </div>
    {/if}
    {#if writes && board.week}<IepWeekScoring week={board.week} /><IepWeekNarrative week={board.week} /><IepWeekSend week={board.week} />{/if}
  {/if}
  {#if decides}<IepRevisionDialog {board} />{/if}
</section>

<style lang="scss">
  .board,
  .groups {
    display: flex;
    flex-direction: column;
    gap: var(--space-4);
  }

  .bar {
    display: flex;
    flex-wrap: wrap;
    gap: var(--space-3);

    :global(> *) {
      min-width: 12rem;
    }
  }

  .name {
    color: var(--color-primary);
    font-weight: 600;
    text-decoration: none;

    &:hover,
    &:focus-visible {
      text-decoration: underline;
      text-underline-offset: 2px;
    }
  }

  .bulk {
    display: flex;
    justify-content: flex-end;
    gap: var(--space-2);
  }

  .row-actions {
    display: inline-flex;
    flex-wrap: wrap;
    gap: var(--space-2);
  }

  .intro {
    padding-top: var(--space-4);
    border-top: 1px solid var(--color-border-subtle);

    .intro-head {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: var(--space-3);
      margin-bottom: var(--space-1);
    }

    h2 {
      margin: 0;
      font-family: var(--font-heading);
      font-size: var(--text-lg);
    }

    p {
      margin: 0;
      color: var(--color-text-muted);
      font-size: var(--text-sm);
    }
  }

  .blocker {
    margin: 0;
    text-align: right;
    color: var(--color-text-muted);
    font-size: var(--text-sm);
  }

  .problem {
    margin: 0;
    color: var(--color-danger);
    font-size: var(--text-sm);
  }

  .controls {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-3);
  }

  .tools {
    display: flex;
    align-items: center;
    gap: var(--space-2);
  }

  .apply {
    display: flex;
    justify-content: flex-end;
    gap: var(--space-2);
  }

  .outcome {
    padding: var(--space-4);
    border: 1px solid var(--color-border-subtle);
    border-radius: var(--radius-md);
    background: var(--color-surface-card);

    p,
    h3 {
      margin: 0 0 var(--space-2);
    }

    h3 {
      font-size: var(--text-sm);
    }

    ul {
      margin: 0;
      padding-left: var(--space-5);
      font-size: var(--text-sm);
    }
  }
</style>
