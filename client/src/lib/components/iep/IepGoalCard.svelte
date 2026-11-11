<script lang="ts">
  import { History, MessageSquarePlus, Pencil, RotateCcw, Trash2 } from "@lucide/svelte";
  import { Badge, IconButton, PointList } from "#lib/components/ui/index.ts";
  import { IepGoalListText, IepNoteText, IepText } from "#lib/constants/copy.ts";
  import { IepGoalStatus } from "#lib/constants/iep.ts";
  import type { IepDesignState } from "#lib/stores/iep-design.svelte.ts";
  import { schoolToday } from "#lib/stores/attendance-day.svelte.ts";
  import { ENDED_TONE, GOAL_STATUS_LABEL, GOAL_STATUS_TONE, goalCardTone, goalEnded, goalPeriodLabel } from "#lib/utils/iep.ts";
  import type { IepGoal, IepNote } from "#lib/validation/iep.ts";
  import IepNoteList from "./IepNoteList.svelte";
  import { ButtonVariant, IconButtonSize } from "#lib/constants/ui.ts";

  let { goal, state, canWrite, canManage, notes = [] }: { goal: IepGoal; state: IepDesignState; canWrite: boolean; canManage: boolean; notes?: readonly IepNote[] } = $props();

  const current = $derived(goal.current);
  const active = $derived(goal.status === IepGoalStatus.ACTIVE);
  const ended = $derived(goalEnded(goal, schoolToday()));
</script>

<article class="goal {goalCardTone(goal.status, ended)}" aria-labelledby="goal-{goal.id}">
  <header class="head">
    <div class="title">
      <h3 id="goal-{goal.id}">{current.goal_points[0]}</h3>
      <PointList points={current.goal_points.slice(1)} />
    </div>
    <div class="aside">
      <div class="meta">
        <Badge label={GOAL_STATUS_LABEL[goal.status]} tone={GOAL_STATUS_TONE[goal.status]} />
        {#if ended}<Badge label={IepGoalListText.ENDED} tone={ENDED_TONE} />{/if}
        <span class="muted">{IepText.VERSION} {current.version}</span>
      </div>
      <div class="icons">
        {#if canWrite && active}
          <IconButton label={IepText.NEW_VERSION} icon={Pencil} variant={ButtonVariant.GHOST} size={IconButtonSize.COMPACT} onclick={() => state.openRevise(goal)} />
        {/if}
        {#if canManage}
          <IconButton label={IepNoteText.ADD} icon={MessageSquarePlus} variant={ButtonVariant.GHOST} size={IconButtonSize.COMPACT} onclick={() => state.openNote(goal.id)} />
        {/if}
        {#if canManage && !active}
          <IconButton label={IepText.REOPEN} icon={RotateCcw} variant={ButtonVariant.GHOST} size={IconButtonSize.COMPACT} onclick={() => state.openReopen(goal)} />
        {/if}
        {#if goal.can_delete}
          <IconButton label={IepGoalListText.DELETE} icon={Trash2} variant={ButtonVariant.GHOST} size={IconButtonSize.COMPACT} disabled={state.saving} onclick={() => state.deleteGoal(goal)} />
        {/if}
        {#if goal.history.length > 0}
          <IconButton label={IepText.HISTORY} icon={History} variant={ButtonVariant.GHOST} size={IconButtonSize.COMPACT} onclick={() => state.openHistory(goal)} />
        {/if}
      </div>
    </div>
  </header>
  <dl>
    <div>
      <dt>{IepText.STRATEGY}</dt>
      <dd><PointList points={current.strategy_points} /></dd>
    </div>
    <div>
      <dt>{IepText.CRITERIA}</dt>
      <dd><PointList points={current.criteria_points} /></dd>
    </div>
    <div>
      <dt>{IepText.EFFECTIVE}</dt>
      <dd>{goalPeriodLabel(goal)}</dd>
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
    padding: var(--space-4);
    border: 1px solid var(--color-border-subtle);
    border-radius: var(--radius-md);
    border-inline-start: 3px solid var(--goal-accent, var(--color-border));
    background: var(--color-surface-card);
  }

  .info {
    --goal-accent: var(--color-info);
  }

  .accent {
    --goal-accent: var(--color-secondary);
  }

  .danger {
    --goal-accent: var(--color-danger);
  }

  .head {
    display: flex;
    flex-wrap: wrap;
    align-items: flex-start;
    justify-content: space-between;
    gap: var(--space-3);
  }

  .title {
    display: flex;
    flex: 1 1 18rem;
    flex-direction: column;
    gap: var(--space-2);
    min-width: 0;
  }

  h3 {
    margin: 0;
    font-size: var(--text-md);
    overflow-wrap: anywhere;
  }

  .meta {
    display: flex;
    align-items: center;
    gap: var(--space-2);
    min-height: 1.75rem;
  }

  .aside {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: flex-end;
    gap: var(--space-2);
  }

  .icons {
    display: flex;
    flex: none;
    gap: var(--space-1);
  }

  dl {
    @include iep-detail-list;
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
