<script lang="ts">
  import { Badge } from "#lib/components/ui/index.ts";
  import { IepProgressText } from "#lib/constants/copy.ts";
  import { BadgeTone } from "#lib/constants/ui.ts";
  import { goalScoreRows } from "#lib/utils/iep-progress.ts";
  import type { IepProgress } from "#lib/validation/iep.ts";
  import GoalScore from "./GoalScore.svelte";
  import GoalTag from "./GoalTag.svelte";

  // The goals of the plan at a glance: which goal, how it scored in the week, and whether it is reached. A plan is one week, so
  // there is nothing to draw over time; the weeks side by side are in the reports.
  let { goals }: { goals: IepProgress["goals"] } = $props();

  const rows = $derived(goalScoreRows(goals));
</script>

<section class="goals" aria-labelledby="overview-goals">
  <h2 id="overview-goals">{IepProgressText.GOALS_TITLE}</h2>
  {#if rows.length === 0}
    <p class="muted">{IepProgressText.NO_GOALS}</p>
  {:else}
    <ul>
      {#each rows as row (row.id)}
        <li>
          <GoalTag number={row.number} />
          <span class="text" title={row.text}>{row.text}</span>
          <span class="score">
            {#if row.score === null}
              <span class="muted">{IepProgressText.NOT_WRITTEN}</span>
            {:else}
              <GoalScore value={row.score} />
            {/if}
            {#if row.achieved}<Badge label={IepProgressText.ACHIEVED} tone={BadgeTone.SUCCESS} />{/if}
          </span>
        </li>
      {/each}
    </ul>
  {/if}
</section>

<style lang="scss">
  .goals {
    display: flex;
    flex-direction: column;
    gap: var(--space-3);
    padding: var(--space-4);
    border: 1px solid var(--color-border-subtle);
    border-radius: var(--radius-md);
    background: var(--color-surface-card);
  }

  h2 {
    margin: 0;
    font-size: var(--text-md);
    font-weight: 600;
  }

  ul {
    display: flex;
    flex-direction: column;
    margin: 0;
    padding: 0;
    list-style: none;
  }

  li {
    display: grid;
    grid-template-columns: auto minmax(0, 1fr) auto;
    align-items: center;
    gap: var(--space-3);
    padding: var(--space-3) 0;
    border-top: 1px solid var(--color-border-subtle);
    font-size: var(--text-sm);

    &:first-child {
      border-top: 0;
    }
  }

  .text {
    @include goal-sentence(var(--text-sm));
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .score {
    display: inline-flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: flex-end;
    gap: var(--space-2);
  }

  .muted {
    margin: 0;
    color: var(--color-text-muted);
    font-size: var(--text-sm);
  }
</style>
