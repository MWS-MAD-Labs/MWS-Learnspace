<script lang="ts">
  import { goto } from "$app/navigation";
  import { page } from "$app/state";
    import { onMount } from "svelte";
  import { Button, EmptyState, ErrorState, InlineLoader, SegmentBar, Select } from "#lib/components/ui/index.ts";
  import { LoadStatus } from "#lib/constants/academic.ts";
  import { IepPlanBoardText } from "#lib/constants/copy.ts";
  import { ButtonSize, ButtonVariant } from "#lib/constants/ui.ts";
  import { schoolYear } from "#lib/stores/school-year.svelte.ts";
  import { session } from "#lib/stores/session.svelte.ts";
  import { IepPlanBoardState } from "#lib/stores/iep-plan-board.svelte.ts";
  import { canDecidePlans, canSubmitAll, previousWeekHold, canApproveAll, canWritePlans, hasEditableRow, monthOptions, planGoalsRoute, planQuery, planStepRoute, weekSegments } from "#lib/utils/iep-plan-board.ts";
  import IepRevisionDialog from "./IepRevisionDialog.svelte";
  import IepPlanBoardSaved from "./IepPlanBoardSaved.svelte";
  import IepWeekNarrative from "./IepWeekNarrative.svelte";
  import IepWeekScoring from "./IepWeekScoring.svelte";
  import IepWeekSend from "./IepWeekSend.svelte";

  // The plan of a month for all the students of the SE teacher, to read: the goals written for the week and where each plan stands. The goals are written,
  // and the scores, the words and the results of the week are done, on a page of their own for each step.
  const board = new IepPlanBoardState();
  const months = $derived(monthOptions(undefined, schoolYear.months, board.month));
  const permissions = $derived(session.user?.permissions ?? []);
  const writes = $derived(canWritePlans(permissions));
  const decides = $derived(canDecidePlans(permissions));
  // The scores, the words and the results of the week are done below the goals, once the plans are approved.
  onMount(() => {
    void schoolYear.load();
    const { month, week } = planQuery(page.url.searchParams);
    board.start(month, week);
    void board.load();
  });
</script>

<section class="board">
  <div class="bar">
    <Select id="iep-plan-month" label={IepPlanBoardText.MONTH} hideLabel options={months} value={board.month} onchange={(value) => void board.setMonth(value)} />
  </div>
  {#if board.week && board.weeks.length > 0}
    <SegmentBar label={IepPlanBoardText.WEEK} segments={weekSegments(board.weeks, board.progress).map((segment) => ({ key: segment.week, label: segment.label, status: segment.status, tone: segment.tone }))} selected={board.week} onselect={(value) => void board.setWeek(value)} />
  {/if}

  {#if board.status === LoadStatus.LOADING && board.rows.length === 0}
    <InlineLoader label={IepPlanBoardText.LOADING} />
  {:else if board.status !== LoadStatus.OK && board.status !== LoadStatus.LOADING}
    <ErrorState title={IepPlanBoardText.FAILED} onretry={() => void board.load()} />
  {:else if board.rows.length === 0}
    <EmptyState title={IepPlanBoardText.NO_PLANS} />
  {:else}
    <div class="groups">
      <div class="intro">
        <div class="intro-head">
          <h2>{IepPlanBoardText.GROUPS_TITLE}</h2>
          <div class="bulk">
            {#if writes && hasEditableRow(board.rows)}<Button label={IepPlanBoardText.ADD_GOALS} variant={ButtonVariant.LINK} size={ButtonSize.COMPACT} onclick={() => void goto(planGoalsRoute(board.month, board.week))} />{/if}
            {#if writes}<Button label={IepPlanBoardText.SUBMIT_ALL} variant={ButtonVariant.LINK} size={ButtonSize.COMPACT} disabled={!canSubmitAll(board.rows, permissions) || board.acting !== null} onclick={() => void board.bulk("submit")} />{/if}
            {#if decides}<Button label={IepPlanBoardText.APPROVE_ALL} variant={ButtonVariant.LINK} size={ButtonSize.COMPACT} disabled={!canApproveAll(board.rows, permissions) || board.acting !== null} onclick={() => void board.bulk("approve")} />{/if}
          </div>
        </div>
      </div>
      {#if writes}
        {@const hold = previousWeekHold(board.rows, board.weeks, permissions)}
        {#if hold}<p class="hold" role="status">{IepPlanBoardText.SCORES_FIRST_LINE} {hold.label} {IepPlanBoardText.SCORES_FIRST_END} <a href={planStepRoute("scores", board.month, hold.week)}>{IepPlanBoardText.OPEN_SCORES}</a></p>{/if}
      {/if}
      <IepPlanBoardSaved {board} {writes} {decides} {permissions} />
      {#if board.refusal}<p class="problem" role="alert">{board.refusal}</p>{/if}
    </div>
    {#if writes && board.week}<IepWeekScoring week={board.week} href={planStepRoute("scores", board.month, board.week)} /><IepWeekNarrative week={board.week} href={planStepRoute("outcome", board.month, board.week)} /><IepWeekSend week={board.week} />{:else if decides && board.week}<IepWeekSend week={board.week} review />{/if}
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

  .hold {
    margin: 0;
    color: var(--color-text-muted);
    font-size: var(--text-sm);
  }

  .bulk {
    display: flex;
    align-items: center;
    justify-content: flex-end;
    gap: var(--space-2);
  }

  .intro {
    padding-top: var(--space-4);
    border-top: 1px solid var(--color-border-subtle);
  }

  .intro-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-3);
  }

  h2 {
    margin: 0;
    font-family: var(--font-heading);
    font-size: var(--text-lg);
  }

  .problem {
    margin: 0;
    color: var(--color-danger);
    font-size: var(--text-sm);
  }
</style>
