<script lang="ts">
  import { IepClosingText, IepGoalStatusLabel } from "#lib/constants/copy.ts";
  import { scoreName } from "#lib/utils/iep-evidence.ts";
  import type { RunningGoal } from "#lib/utils/iep-running.ts";
  import { goalTagLabel } from "#lib/utils/iep.ts";
  import GoalTag from "./GoalTag.svelte";

  // The goals of a summary in plain rows, as the IEP of the semester is read: a goal with its number and sentence, and under it where it stands and
  // how it is going.
  let { goals }: { goals: readonly RunningGoal[] } = $props();
</script>

<div class="goals">
  {#each goals as goal (goal.id)}
    {@const latest = goal.scores.at(-1)}
    <article class="goal" aria-label={goalTagLabel(goal.number)}>
      <div class="words"><GoalTag number={goal.number} /><p class="sentence">{goal.title}</p></div>
      <dl class="read">
        {#if latest}<div><dt>{IepClosingText.SCORE}</dt><dd>{latest.score}/5 {scoreName(latest.score)}{goal.achieved ? ` · ${IepGoalStatusLabel.ACHIEVED}` : ""}</dd></div>{/if}
        {#if goal.progress}<div><dt>{IepClosingText.PROGRESS}</dt><dd>{goal.progress}</dd></div>{/if}
      </dl>
    </article>
  {/each}
</div>

<style lang="scss">
  .goals {
    display: flex;
    flex-direction: column;
    gap: var(--space-3);
  }

  .goal {
    display: flex;
    flex-direction: column;
    gap: var(--space-2);

    & + & {
      padding-top: var(--space-3);
      border-top: 1px solid var(--color-border-subtle);
    }
  }

  .words {
    display: flex;
    align-items: baseline;
    gap: var(--space-3);
  }

  .sentence {
    @include goal-sentence(var(--text-sm));
    min-width: 0;
    overflow-wrap: anywhere;
  }
</style>
