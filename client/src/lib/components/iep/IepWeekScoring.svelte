<script lang="ts">
  import { untrack } from "svelte";
  import { Button, EmptyState, ErrorState, InlineLoader, MultiSelect } from "#lib/components/ui/index.ts";
  import { LoadStatus } from "#lib/constants/academic.ts";
  import { IepScoringText } from "#lib/constants/copy.ts";
  import { IepScoringState } from "#lib/stores/iep-scoring.svelte.ts";
  import { SCORE_BUCKETS, offeredIn, studentsIn } from "#lib/utils/iep-scoring.ts";

  // The goals of the week, each with a box for every score: the students are put in the box of the score they earned.
  let { week }: { week: string } = $props();
  const scoring = new IepScoringState();
  $effect(() => {
    const current = week;
    untrack(() => void scoring.load(current));
  });
</script>

<section class="scoring" aria-label={IepScoringText.TITLE}>
  <div class="intro">
    <h2>{IepScoringText.TITLE}</h2>
    <p>{IepScoringText.HINT}</p>
  </div>
  {#if scoring.status === LoadStatus.LOADING}
    <InlineLoader label={IepScoringText.LOADING} />
  {:else if scoring.status !== LoadStatus.OK}
    <ErrorState title={IepScoringText.FAILED} onretry={() => void scoring.load(week)} />
  {:else if scoring.groups.length === 0}
    <EmptyState title={IepScoringText.NONE} />
  {:else}
    {#each scoring.groups as group (group.key)}
      <article class="goal">
        <h3>{group.goal_text}</h3>
        <div class="buckets">
          {#each SCORE_BUCKETS as score (score)}
            <MultiSelect
              id="score-{group.items[0]!.goal_id}-{score}"
              label="{IepScoringText.SCORE} {score}"
              placeholder={IepScoringText.PICK}
              manyLabel={IepScoringText.STUDENTS}
              options={offeredIn(group)}
              values={studentsIn(group, scoring.draft, score)}
              onchange={(values) => scoring.setBucket(group, score, values)}
            />
          {/each}
        </div>
      </article>
    {/each}
    {#if scoring.refusal}<p class="problem" role="alert">{scoring.refusal}</p>{/if}
    {#if scoring.saved}<p class="saved" role="status">{IepScoringText.SAVED}</p>{/if}
    <div class="save"><Button label={IepScoringText.SAVE} disabled={!scoring.canSave} loading={scoring.saving} onclick={() => void scoring.save()} /></div>
  {/if}
</section>

<style lang="scss">
  .scoring {
    display: flex;
    flex-direction: column;
    gap: var(--space-4);
    padding-top: var(--space-4);
    border-top: 1px solid var(--color-border-subtle);
  }

  .intro {
    h2 {
      margin: 0 0 var(--space-1);
      font-family: var(--font-heading);
      font-size: var(--text-lg);
    }

    p {
      margin: 0;
      color: var(--color-text-muted);
      font-size: var(--text-sm);
    }
  }

  .goal {
    padding: var(--space-4);
    border: 1px solid var(--color-border-subtle);
    border-radius: var(--radius-md);
    background: var(--color-surface-card);

    h3 {
      margin: 0 0 var(--space-3);
      font-size: var(--text-base);
    }
  }

  .buckets {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(11rem, 1fr));
    gap: var(--space-3);
  }

  .problem {
    margin: 0;
    color: var(--color-danger);
    font-size: var(--text-sm);
  }

  .saved {
    margin: 0;
    color: var(--color-text-muted);
    font-size: var(--text-sm);
  }

  .save {
    display: flex;
    justify-content: flex-end;
  }
</style>
