<script lang="ts">
  import type { Snippet } from "svelte";
  import ReviewTrail from "#lib/components/review/ReviewTrail.svelte";
  import { ListPopover, StepList } from "#lib/components/ui/index.ts";
  import { ClassNarrativeText, NarrativeReaderText, NarrativeStatus } from "#lib/constants/class-narrative.ts";
  import type { ClassNarrativeState } from "#lib/stores/class-narrative.svelte.ts";
  import { narrativeSteps, narrativeTrail, narrativeWaiting } from "#lib/utils/class-narrative.ts";

  // The one review panel of a narrative, the same for who writes and who reviews: how many required sections are done, which still wait and on whom,
  // what happens next, and the trail. `children` adds what only the page knows, such as the targeted revisions.
  // `beside`: the panel stands next to the sheet, as tall as it, and scrolls.
  let { state, beside = false, children }: { state: ClassNarrativeState; beside?: boolean; children?: Snippet } = $props();

  const waiting = $derived(narrativeWaiting(state.progress.pending ?? []));
  const writable = $derived(state.narrative?.status === null || state.narrative?.status === NarrativeStatus.DRAFT || state.narrative?.status === NarrativeStatus.REVISION_REQUESTED);
</script>

{#if state.narrative}
  <aside class="review" class:beside aria-label={NarrativeReaderText.REVIEW}>
    <div class="status">
      <p class="progress">{state.progress.done} of {state.progress.total} {ClassNarrativeText.REQUIRED_PROGRESS}</p>
      {#if waiting}
        <div class="waiting">
          {#if waiting.direct}
            <span>{waiting.direct}</span>
          {:else}
            <span>{ClassNarrativeText.WAITING_FOR_SECTION}</span>
            <ListPopover id="narrative-review-waiting" label="{waiting.count} {ClassNarrativeText.SECTIONS_WAITING}" dialogLabel={ClassNarrativeText.WAITING_SECTIONS} groups={[{ items: waiting.items }]} />
          {/if}
        </div>
      {/if}
      {#if writable}<p class="note">{ClassNarrativeText.AUTO_SEND}</p>{/if}
    </div>
    <section aria-labelledby="narrative-next">
      <h3 id="narrative-next">{ClassNarrativeText.NEXT_TITLE}</h3>
      <StepList steps={narrativeSteps(state.narrative, state.reviews)} label={ClassNarrativeText.NEXT_CAPTION} />
    </section>
    <section aria-labelledby="narrative-trail">
      <h3 id="narrative-trail">{ClassNarrativeText.TRAIL}</h3>
      <ReviewTrail steps={narrativeTrail(state.reviews, state.narrative.review.phases.length)} empty={ClassNarrativeText.TRAIL_NONE} fill={beside} />
    </section>
    {@render children?.()}
  </aside>
{/if}

<style lang="scss">
  .review {
    display: flex;
    flex-direction: column;
    gap: var(--space-5);
    padding: var(--space-5);
    border: 1px solid var(--color-border-subtle);
    border-radius: var(--radius-md);
    background: var(--color-surface-card);

    > section {
      padding-top: var(--space-4);
      border-top: 1px solid var(--color-border-subtle);
    }

    &.beside {
      @include side-fits-main;
    }
  }

  .status {
    display: flex;
    flex-direction: column;
    gap: var(--space-2);
  }

  .progress {
    margin: 0;
    font-size: var(--text-sm);
    font-variant-numeric: tabular-nums;
    font-weight: 600;
  }

  .waiting {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--space-1);
    color: var(--color-text-muted);
    font-size: var(--text-sm);
  }

  .note {
    margin: 0;
    color: var(--color-text-muted);
    font-size: var(--text-xs);
    line-height: 1.5;
  }

  h3 {
    margin: 0 0 var(--space-3);
    font-family: var(--font-body);
    font-size: var(--text-sm);
    font-weight: 600;
  }
</style>
