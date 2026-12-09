<script lang="ts">
  import ClampedText from "./ClampedText.svelte";
  import GoalTag from "./GoalTag.svelte";
  import { Badge, Button, Checkbox, EmptyState, ErrorState, InlineLoader } from "#lib/components/ui/index.ts";
  import { LoadStatus } from "#lib/constants/academic.ts";
  import { IepWeekGoalsText } from "#lib/constants/copy.ts";
  import { IepWeekGoalSource } from "#lib/constants/iep.ts";
  import { BadgeTone } from "#lib/constants/ui.ts";
  import type { IepWeekGoalsState } from "#lib/stores/iep-week-goals.svelte.ts";
  import { allGoalsAchieved, canPickGoals, pendingText, pickHold } from "#lib/utils/iep-week-goals.ts";

  // The first step of a week: the goals it holds, which stay until they are achieved, and the approved goals the teacher can add to it.
  let { state, planGoalCount, addGoalHref }: { state: IepWeekGoalsState; planGoalCount: number; addGoalHref: string } = $props();

  const week = $derived(state.week);
  const hold = $derived(pickHold(week));
</script>

<section class="card" aria-labelledby="week-goals-title">
  <h2 id="week-goals-title">{IepWeekGoalsText.TITLE}</h2>
  {#if state.status === LoadStatus.OK && week}
    <ul class="list" aria-label={IepWeekGoalsText.LEGEND}>
      {#each week.goals as goal (goal.id)}
        <li class="row">
          <Checkbox id="week-goal-{goal.id}" label="{goal.number}. {goal.goal_points.join(' ')}" checked disabled hideLabel />
          <GoalTag number={goal.number} />
          <div class="text"><ClampedText text={goal.goal_points.join(" ")} lines={2} /></div>
          <span title={goal.source === IepWeekGoalSource.CARRIED ? IepWeekGoalsText.CARRIED_HINT : IepWeekGoalsText.PICKED_HINT}>
            <Badge label={goal.source === IepWeekGoalSource.CARRIED ? IepWeekGoalsText.CARRIED : IepWeekGoalsText.PICKED} tone={BadgeTone.INFO} />
          </span>
        </li>
      {/each}
      {#each week.available as goal (goal.id)}
        <li class="row">
          <Checkbox id="week-goal-{goal.id}" label="{goal.number}. {goal.goal_points.join(' ')}" checked={state.ticked.has(goal.id)} disabled={!canPickGoals(week)} hideLabel onchange={(on) => state.toggle(goal.id, on)} />
          <GoalTag number={goal.number} />
          <div class="text"><ClampedText text={goal.goal_points.join(" ")} lines={2} /></div>
        </li>
      {/each}
    </ul>
    {#if week.goals.length === 0 && week.available.length === 0}
      {#if allGoalsAchieved(week, planGoalCount)}
        <EmptyState title={IepWeekGoalsText.ALL_ACHIEVED}>
          {#snippet action()}
            {#if week.can_write}<a class="add" href={addGoalHref}>{IepWeekGoalsText.ADD_GOAL}</a>{/if}
          {/snippet}
        </EmptyState>
      {:else if week.pending_review === 0}
        <p class="note">{IepWeekGoalsText.NONE_AVAILABLE}</p>
      {/if}
    {/if}
    {#if week.pending_review > 0}<p class="note">{pendingText(week.pending_review)}</p>{/if}
    {#if hold}<p class="note">{hold}</p>{/if}
    {#if state.refusal}<p class="refusal" role="alert">{state.refusal}</p>{/if}
    {#if canPickGoals(week) && week.available.length > 0}
      <div class="footer"><Button label={IepWeekGoalsText.PICK} loading={state.saving} disabled={!state.canSave} onclick={() => state.save()} /></div>
    {/if}
  {:else if state.status === LoadStatus.LOADING}
    <InlineLoader label={IepWeekGoalsText.LOADING} />
  {:else}
    <ErrorState title={IepWeekGoalsText.FAILED} onretry={() => state.load()} />
  {/if}
</section>

<style lang="scss">
  .card {
    display: flex;
    flex-direction: column;
    gap: var(--space-4);
    padding: var(--space-4);
    border: 1px solid var(--color-border-subtle);
    border-radius: var(--radius-md);
    background: var(--color-surface-card);
  }

  h2 {
    margin: 0;
    font-size: var(--text-md);
  }

  .list {
    display: flex;
    flex-direction: column;
    gap: var(--space-2);
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .row {
    display: grid;
    grid-template-columns: auto auto 1fr auto;
    align-items: center;
    gap: var(--space-3);
    min-height: 2.5rem;
  }

  .text {
    min-width: 0;
    font-size: var(--text-sm);
  }

  .note {
    margin: 0;
    color: var(--color-text-muted);
    font-size: var(--text-sm);
  }

  .refusal {
    margin: 0;
    color: var(--color-danger);
    font-size: var(--text-sm);
  }

  .footer {
    display: flex;
    justify-content: flex-end;
  }

  .add {
    color: var(--color-primary);
    font-size: var(--text-sm);
    font-weight: 600;
  }
</style>
