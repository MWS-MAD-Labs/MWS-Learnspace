<script lang="ts">
  import { goto } from "$app/navigation";
    import { ActionsMenu, PointList } from "#lib/components/ui/index.ts";
  import { IepGoalListText, IepGoalPageText, IepNoteText, IepText } from "#lib/constants/copy.ts";
  import type { ActionMenuItem } from "#lib/components/ui/ActionsMenu.svelte";
  import { IepGoalStatus } from "#lib/constants/iep.ts";
  import type { IepDesignState } from "#lib/stores/iep-design.svelte.ts";
  import { GOAL_STATUS_LABEL, goalCardTone } from "#lib/utils/iep.ts";
  import type { IepGoal, IepNote } from "#lib/validation/iep.ts";
  import ClampedText from "./ClampedText.svelte";
  import GoalStatus from "./GoalStatus.svelte";
  import GoalTag from "./GoalTag.svelte";
  import IepNoteList from "./IepNoteList.svelte";

  let { goal, state: plan, canWrite, canManage, notes = [] }: { goal: IepGoal; state: IepDesignState; canWrite: boolean; canManage: boolean; notes?: readonly IepNote[] } = $props();

  // A card is closed to its goal and who is responsible; the rest of the words and the strategy open on a click.
  let details = $state(false);
  const current = $derived(goal.current);
  const active = $derived(goal.status === IepGoalStatus.ACTIVE);
  const items = $derived<ActionMenuItem[]>([
    ...(canWrite && active ? [{ label: IepText.NEW_VERSION, action: () => goto(plan.goalAddress(goal.id)) }] : []),
    ...(canManage ? [{ label: IepNoteText.ADD, action: () => plan.openNote(goal.id) }] : []),
    ...(canManage && !active ? [{ label: IepText.REOPEN, action: () => plan.openReopen(goal) }] : []),
    ...(goal.can_delete ? [{ label: IepGoalListText.DELETE, disabled: plan.saving, action: () => plan.deleteGoal(goal) }] : []),
    ...(goal.history.length > 0 ? [{ label: IepText.HISTORY, action: () => plan.openHistory(goal) }] : []),
  ]);
</script>

<article class="goal {goalCardTone(goal.status)}" aria-labelledby="goal-{goal.id}">
  <header class="head">
    <div class="meta">
      <GoalTag number={goal.number} />
      <GoalStatus label={GOAL_STATUS_LABEL[goal.status]} achieved={!active} />
      <span class="muted">{IepText.VERSION} {current.version}</span>
      {#if current.short_goal?.number}<span class="from" title={IepGoalPageText.FOLLOWING}>{IepGoalPageText.IEP_TAG} {current.short_goal.number}</span>{/if}
    </div>
    {#if items.length > 0}
      <ActionsMenu id="iep-goal-actions-{goal.id}" label="{IepGoalListText.ROW_ACTIONS}: {current.goal_points[0]}" {items} />
    {/if}
  </header>
  <div class="words">
    <h3 id="goal-{goal.id}" class:cut={!details} title={details ? undefined : current.goal_points[0]}>{current.goal_points[0]}</h3>
    {#if details}<PointList points={current.goal_points.slice(1)} />{/if}
  </div>
  <div class="owners-line">
      <span class="label">{IepText.OWNERS}</span>
    {#if current.owners.length === 0}
        <span class="muted">{IepText.NO_OWNER}</span>
      {:else}
        <ul class="owners">
          {#each current.owners as owner (owner.person_id)}
            <li>{owner.name}</li>
          {/each}
        </ul>
      {/if}
  </div>
  {#if details}
    <dl>
      <div>
        <dt>{IepText.STRATEGY}</dt>
        <dd>
          <!-- One long point is cut with a way to read the rest; a few points stay a list. -->
          {#if current.strategy_points.length === 1}
            <ClampedText text={current.strategy_points[0]!} lines={2} />
          {:else}
            <PointList points={current.strategy_points} />
          {/if}
        </dd>
      </div>
    </dl>
  {/if}
  <button type="button" class="toggle" aria-expanded={details} onclick={() => (details = !details)}>{details ? IepGoalListText.HIDE_DETAILS : IepGoalListText.SHOW_DETAILS}</button>
  <IepNoteList {notes} state={plan} {canWrite} {canManage} />
</article>

<style lang="scss">
  .goal {
    display: flex;
    flex-direction: column;
    gap: var(--space-3);
    font-size: var(--text-sm);

  }

  .head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-3);
  }

  .meta {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--space-2);
    min-height: 1.75rem;
  }

  // The goal is what the card is about: its words come first and largest, the rest is detail under it.
  .words {
    display: flex;
    flex-direction: column;
    gap: var(--space-2);
    min-width: 0;
    padding: var(--space-3) var(--space-4);
    border-inline-start: 4px solid var(--color-primary);
    border-radius: var(--radius-md);
    background: var(--color-primary-soft);
  }

  h3 {
    @include goal-sentence;
  }

  h3.cut {
    display: -webkit-box;
    -webkit-box-orient: vertical;
    -webkit-line-clamp: 2;
    line-clamp: 2;
    overflow: hidden;
  }

  .from {
    padding: 0 var(--space-2);
    border: 1px solid var(--color-primary);
    border-radius: var(--radius-sm);
    color: var(--color-primary);
    font-size: var(--text-xs);
    font-weight: 600;
    line-height: 1.375rem;
  }

  .owners-line {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--space-2);
    margin: 0;
  }

  .label {
    color: var(--color-text-muted);
    font-size: var(--text-sm);
    font-weight: 600;
  }

  .toggle {
    align-self: flex-start;
    padding: 0;
    border: 0;
    background: none;
    color: var(--color-primary);
    font: inherit;
    font-size: var(--text-sm);
    font-weight: 600;
    text-decoration: underline;
    cursor: pointer;
  }

  .words :global(ul) {
    max-width: none;
    color: var(--color-primary);
    font-size: var(--text-sm);
    font-weight: 500;
    line-height: 1.5;
  }

  dl {
    @include iep-detail-list(7rem);

    dd {
      color: var(--color-text);
      font-size: var(--text-sm);
    }
  }

  .muted {
    color: var(--color-text-muted);
    font-size: var(--text-sm);
  }

  .owners {
    display: flex;
    flex-wrap: wrap;
    gap: var(--space-2);
    margin: 0;
    padding: 0;
    list-style: none;
  }

</style>
