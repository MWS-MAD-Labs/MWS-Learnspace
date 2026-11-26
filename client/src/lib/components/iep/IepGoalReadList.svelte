<script lang="ts" generics="G extends MonthGoalRow">
  import { IepMonthSectionText, IepReportText } from "#lib/constants/copy.ts";
  import { scoreName } from "#lib/utils/iep-evidence.ts";
  import type { MonthGoalRow } from "#lib/utils/iep-month.ts";
  import { goalTagLabel } from "#lib/utils/iep.ts";
  import { firstPoint, restPoints, splitPoints } from "#lib/utils/points.ts";
  import { PointList } from "#lib/components/ui/index.ts";

  // The goals told as a document: each with its number and sentence, and under it rows of a label and its words as the IEP of the semester is read:
  // its score in each week or month it was written in and where it stands, how it was done, and how it went in the first week and the latest.
  // `columns` and `scoreOf` give the scores a period of weeks or months; `details` adds what was done and how it went.
  type ScoreColumn = { key: string; label: string; title: string };
  let { goals, columns = [], scoreOf, scoresLabel = "", final = "", details = false }: { goals: readonly G[]; columns?: readonly ScoreColumn[]; scoreOf?: (goal: G) => Record<string, number>; scoresLabel?: string; final?: string; details?: boolean } = $props();
</script>

<div class="goals">
  {#each goals as goal (goal.id)}
    {@const scores = scoreOf?.(goal) ?? {}}
    <article class="goal" aria-label={goalTagLabel(goal.number)}>
      <p class="kicker"><span class="tag">{goal.number}</span></p>
      <div class="words">
        <p class="sentence">{firstPoint(goal.text)}</p>
        <PointList points={restPoints(goal.text)} />
        {#if goal.achieved}<span class="done">{IepReportText.ACHIEVED}</span>{/if}
      </div>
      {#if scoreOf || details}
        <dl class="read">
          {#if scoreOf}
            <div>
              <dt>{scoresLabel}</dt>
              <dd>
                <span class="scores">
                  {#each columns as column (column.key)}
                    <span class="score" title={column.title}><span class="when">{column.label}</span> {scores[column.key] ?? IepMonthSectionText.NO_SCORE}</span>
                  {/each}
                </span>
              </dd>
            </div>
            <div><dt>{final}</dt><dd>{goal.latest.score}/5 {scoreName(goal.latest.score)}</dd></div>
          {/if}
          {#if details}
            <div><dt>{IepMonthSectionText.STRATEGY}</dt><dd><PointList points={splitPoints(goal.latest.strategy_support)} /></dd></div>
            <div><dt>{IepMonthSectionText.FIRST_WEEK}</dt><dd>{goal.first.response_outcome}</dd></div>
            <div><dt>{IepMonthSectionText.LATEST_WEEK}</dt><dd>{goal.latest.response_outcome}</dd></div>
          {/if}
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
    margin: 0;
  }

  .tag {
    color: var(--color-primary);
    font-weight: 700;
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

  .done {
    color: var(--color-success);
    font-size: var(--text-xs);
    font-weight: 600;
  }

  .read {
    grid-column: 2;
    margin-top: var(--space-2);

    @include mobile {
      grid-column: 1;
    }
  }

  .scores {
    display: flex;
    flex-wrap: wrap;
    gap: var(--space-1) var(--space-3);
  }

  .score + .score::before {
    content: "";
    display: inline-block;
    width: 3px;
    height: 3px;
    margin-inline-end: var(--space-3);
    vertical-align: middle;
    background: var(--color-border-strong);
    border-radius: 50%;
  }

  .when {
    color: var(--color-text-muted);
  }
</style>
