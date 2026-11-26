<script lang="ts">
  import { IepMonthSectionText, IepReportText } from "#lib/constants/copy.ts";
  import type { MonthGoalRow } from "#lib/utils/iep-month.ts";
  import { goalTagLabel } from "#lib/utils/iep.ts";
  import { firstPoint, restPoints, splitPoints } from "#lib/utils/points.ts";
  import { PointList } from "#lib/components/ui/index.ts";

  // The goals told as a document: each with its number and sentence and, when asked, how it was done and how it went in the first week and the latest,
  // in rows of a label and its words, as the IEP of the semester is read.
  let { goals, details = true }: { goals: readonly MonthGoalRow[]; details?: boolean } = $props();
</script>

<div class="goals">
  {#each goals as goal (goal.id)}
    <article class="goal" aria-label={goalTagLabel(goal.number)}>
      <p class="kicker"><span class="tag">{goal.number}</span></p>
      <div class="words">
        <p class="sentence">{firstPoint(goal.text)}</p>
        <PointList points={restPoints(goal.text)} />
        {#if goal.achieved}<span class="done">{IepReportText.ACHIEVED}</span>{/if}
      </div>
      {#if details}
        <dl class="read">
          <div><dt>{IepMonthSectionText.STRATEGY}</dt><dd><PointList points={splitPoints(goal.latest.strategy_support)} /></dd></div>
          <div><dt>{IepMonthSectionText.FIRST_WEEK}</dt><dd>{goal.first.response_outcome}</dd></div>
          <div><dt>{IepMonthSectionText.LATEST_WEEK}</dt><dd>{goal.latest.response_outcome}</dd></div>
        </dl>
      {/if}
    </article>
  {/each}
</div>

<style lang="scss">
  .goals {
    display: flex;
    flex-direction: column;
    gap: var(--space-4);
  }

  .goal {
    display: grid;
    grid-template-columns: 2rem minmax(0, 1fr);
    gap: var(--space-1) var(--space-3);

    & + & {
      padding-top: var(--space-4);
      border-top: 1px solid var(--color-border-subtle);
    }

    @include mobile {
      grid-template-columns: minmax(0, 1fr);
    }
  }

  .kicker {
    display: flex;
    flex-direction: column;
    gap: var(--space-1);
    margin: 0;
  }

  .tag {
    color: var(--color-primary);
    font-weight: 700;
  }

  .done {
    color: var(--color-success);
    font-size: var(--text-xs);
    font-weight: 600;
  }

  .words {
    display: flex;
    flex-direction: column;
    gap: var(--space-1);
  }

  .sentence {
    margin: 0;
    overflow-wrap: anywhere;
  }

  .read {
    grid-column: 2;
    display: flex;
    flex-direction: column;
    gap: var(--space-3);
    margin: var(--space-2) 0 0;
    font-size: var(--text-sm);

    @include mobile {
      grid-column: 1;
    }

    > div {
      display: grid;
      grid-template-columns: minmax(8rem, 12rem) minmax(0, 1fr);
      gap: var(--space-4);

      @include mobile {
        grid-template-columns: minmax(0, 1fr);
        gap: var(--space-1);
      }
    }

    dt {
      color: var(--color-text-muted);
      font-weight: 600;
    }

    dd {
      margin: 0;
      overflow-wrap: anywhere;
    }
  }
</style>
