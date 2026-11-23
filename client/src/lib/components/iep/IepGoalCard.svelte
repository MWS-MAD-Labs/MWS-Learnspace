<script lang="ts">
    import { ActionsMenu, Badge, PointList } from "#lib/components/ui/index.ts";
  import { IepGoalListText, IepNoteText, IepText } from "#lib/constants/copy.ts";
  import type { ActionMenuItem } from "#lib/components/ui/ActionsMenu.svelte";
  import { IepGoalStatus } from "#lib/constants/iep.ts";
  import type { IepDesignState } from "#lib/stores/iep-design.svelte.ts";
  import { GOAL_STATUS_LABEL, GOAL_STATUS_TONE, goalCardTone } from "#lib/utils/iep.ts";
  import type { IepGoal, IepNote } from "#lib/validation/iep.ts";
  import ClampedText from "./ClampedText.svelte";
  import GoalTag from "./GoalTag.svelte";
  import IepNoteList from "./IepNoteList.svelte";

  let { goal, state, canWrite, canManage, notes = [] }: { goal: IepGoal; state: IepDesignState; canWrite: boolean; canManage: boolean; notes?: readonly IepNote[] } = $props();

  const current = $derived(goal.current);
  const active = $derived(goal.status === IepGoalStatus.ACTIVE);
  const items = $derived<ActionMenuItem[]>([
    ...(canWrite && active ? [{ label: IepText.NEW_VERSION, action: () => state.openRevise(goal) }] : []),
    ...(canManage ? [{ label: IepNoteText.ADD, action: () => state.openNote(goal.id) }] : []),
    ...(canManage && !active ? [{ label: IepText.REOPEN, action: () => state.openReopen(goal) }] : []),
    ...(goal.can_delete ? [{ label: IepGoalListText.DELETE, disabled: state.saving, action: () => state.deleteGoal(goal) }] : []),
    ...(goal.history.length > 0 ? [{ label: IepText.HISTORY, action: () => state.openHistory(goal) }] : []),
  ]);
</script>

<article class="goal {goalCardTone(goal.status)}" aria-labelledby="goal-{goal.id}">
  <header class="head">
    <div class="meta">
      <GoalTag number={goal.number} />
      <Badge label={GOAL_STATUS_LABEL[goal.status]} tone={GOAL_STATUS_TONE[goal.status]} />
      <span class="muted">{IepText.VERSION} {current.version}</span>
    </div>
    {#if items.length > 0}
      <ActionsMenu id="iep-goal-actions-{goal.id}" label="{IepGoalListText.ROW_ACTIONS}: {current.goal_points[0]}" {items} />
    {/if}
  </header>
  <div class="words">
    <h3 id="goal-{goal.id}">{current.goal_points[0]}</h3>
    <PointList points={current.goal_points.slice(1)} />
  </div>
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
    <div>
      <dt>{IepText.OWNERS}</dt>
      <dd>
        {#if current.owners.length === 0}
          <span class="muted">{IepText.NO_OWNER}</span>
        {:else}
          <ul class="owners">
            {#each current.owners as owner (owner.person_id)}
              <li>{owner.name}</li>
            {/each}
          </ul>
        {/if}
      </dd>
    </div>
  </dl>
  <IepNoteList {notes} {state} {canWrite} {canManage} />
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
    max-width: 70ch;
    margin: 0;
    color: var(--color-text);
    font-size: var(--text-md);
    font-weight: 600;
    line-height: 1.5;
    overflow-wrap: anywhere;
  }

  .words :global(ul) {
    max-width: 70ch;
    color: var(--color-text);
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
