<script lang="ts">
  import { Button, Dialog, InlineLoader, PointList } from "#lib/components/ui/index.ts";
  import { IepListText, IepText } from "#lib/constants/copy.ts";
  import { IepGoalStatus } from "#lib/constants/iep.ts";
  import { ButtonVariant } from "#lib/constants/ui.ts";
  import type { IepListState } from "#lib/stores/iep-list.svelte.ts";
  import { firstPoint, restPoints } from "#lib/utils/points.ts";

  let { list }: { list: IepListState } = $props();

  const review = $derived(list.reviewing);
  const design = $derived(review?.design ?? null);
  const goals = $derived((design?.goals ?? []).filter((goal) => goal.status === IepGoalStatus.ACTIVE));
</script>

<Dialog id="iep-ready-review" title={IepListText.MARK_READY_TITLE} open={review !== null} onclose={() => list.closeReview()}>
  {#if review}
    <div class="body">
      <p class="student">{review.item.student.full_name}</p>
      {#if review.failed}
        <p class="note" role="alert">{IepListText.REVIEW_FAILED}</p>
      {:else if !design}
        <InlineLoader label={IepText.LOADING} />
      {:else}
        <h3>{IepListText.REVIEW_GOALS}</h3>
        {#if goals.length === 0}
          <p class="note" role="status">{IepListText.REVIEW_NO_GOAL}</p>
        {/if}
        <ol class="goals">
          {#each goals as goal (goal.id)}
            <li>
              <p class="goal">{firstPoint(goal.current.goal_points.join("\n"))}</p>
              <PointList points={restPoints(goal.current.goal_points.join("\n"))} />
              <dl>
                <div>
                  <dt>{IepText.STRATEGY}</dt>
                  <dd><PointList points={goal.current.strategy_points} /></dd>
                </div>
              </dl>
            </li>
          {/each}
        </ol>
        {#if design.open_note_count > 0}
          <p class="note" role="status">{IepListText.REVIEW_OPEN_NOTES}</p>
        {/if}
        <p class="hint">{IepListText.MARK_READY_MESSAGE}</p>
      {/if}
    </div>
  {/if}
  {#snippet footer()}
    <Button label={IepListText.REVIEW_CANCEL} variant={ButtonVariant.GHOST} onclick={() => list.closeReview()} />
    <Button label={IepText.MARK_READY} loading={list.marking !== null} disabled={!list.canMarkReady} onclick={() => list.markReady()} />
  {/snippet}
</Dialog>

<style lang="scss">
  .body {
    display: flex;
    flex-direction: column;
    gap: var(--space-3);
    font-size: var(--text-sm);
  }

  .student {
    margin: 0;
    color: var(--color-primary);
    font-weight: 700;
  }

  h3 {
    margin: 0;
    font-size: var(--text-sm);
    font-weight: 700;
  }

  .goals {
    display: flex;
    flex-direction: column;
    gap: var(--space-4);
    margin: 0;
    padding-inline-start: var(--space-5, var(--space-4));
  }

  .goal {
    margin: 0 0 var(--space-1);
    color: var(--color-primary);
    font-weight: 600;
    overflow-wrap: anywhere;
  }

  dl {
    @include iep-detail-list(7rem);
    margin-top: var(--space-2);

    dd {
      color: var(--color-primary);
    }
  }

  .note {
    margin: 0;
    padding: var(--space-3);
    border-radius: var(--radius-md);
    background: var(--color-primary-soft);
  }

  .hint {
    margin: 0;
    color: var(--color-text-muted);
  }
</style>
