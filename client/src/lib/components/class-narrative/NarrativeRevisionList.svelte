<script lang="ts">
  import { Dialog } from "#lib/components/ui/index.ts";
  import { ClassNarrativeText } from "#lib/constants/class-narrative.ts";
  import type { ClassNarrativeState } from "#lib/stores/class-narrative.svelte.ts";
  import { revisionRequestsOf } from "#lib/utils/class-narrative.ts";

  // The points of every revision request, one card each with its own words, grouped by request. Long text is cut short; a click opens it whole.
  // `bare`: inside a tab of its own, without the heading and the rule above.
  let { state: narrativeState, bare = false }: { state: ClassNarrativeState; bare?: boolean } = $props();

  const rounds = $derived(revisionRequestsOf(narrativeState.reviews, narrativeState.narrative?.subjects ?? []));
  type Point = (typeof rounds)[number]["points"][number];
  let opened = $state<Point | null>(null);
</script>

{#if rounds.length > 0}
  <section class="revisions" class:bare aria-labelledby={bare ? undefined : "narrative-revisions"} aria-label={bare ? ClassNarrativeText.TARGETED_REVISIONS : undefined}>
    {#if !bare}<h3 id="narrative-revisions">{ClassNarrativeText.TARGETED_REVISIONS}</h3>{/if}
    <div class="requests">
    {#each rounds as round (round.key)}
      <div class="round">
        <p class="round-title">{ClassNarrativeText.REVISION_NUMBER} {round.round} · <span class="when">{round.when}</span></p>
        {#each round.points as point (point.key)}
          <button type="button" class="point" onclick={() => (opened = point)}>
            <strong>{point.label}</strong>
            {#if point.quote}<q class="quote">{point.quote}</q>{/if}
            <span class="comment">{point.comment}</span>
          </button>
        {/each}
      </div>
    {/each}
    </div>
  </section>
{/if}

<Dialog id="narrative-revision-point" title={opened?.label ?? ""} open={opened !== null} onclose={() => (opened = null)}>
  {#if opened}
    <div class="full">
      {#if opened.quote}
        <div><p class="label">{ClassNarrativeText.REVISION_QUOTE}</p><p class="text">{opened.quote}</p></div>
      {/if}
      <div><p class="label">{ClassNarrativeText.REVISION_COMMENT}</p><p class="text">{opened.comment}</p></div>
    </div>
  {/if}
</Dialog>

<style lang="scss">
  .revisions {
    display: flex;
    flex-direction: column;
    gap: var(--space-3);
    padding-top: var(--space-4);
    border-top: 1px solid var(--color-border-subtle);

    &.bare {
      padding-top: 0;
      border-top: 0;
    }
  }

  h3 {
    margin: 0;
    font-family: var(--font-body);
    font-size: var(--text-sm);
    font-weight: 600;
  }

  .requests {
    display: flex;
    flex-direction: column;
    gap: var(--space-3);
  }

  .round {
    display: flex;
    flex-direction: column;
    gap: var(--space-2);
  }

  .round-title {
    margin: 0;
    font-size: var(--text-xs);
    font-weight: 600;
  }

  .when {
    color: var(--color-text-muted);
    font-weight: 400;
    font-variant-numeric: tabular-nums;
  }

  .point {
    display: flex;
    flex-direction: column;
    gap: var(--space-1);
    width: 100%;
    padding: var(--space-2) var(--space-3);
    border: 1px solid var(--color-border-subtle);
    border-left: 3px solid var(--color-danger);
    border-radius: var(--radius-sm);
    background: var(--color-surface-card);
    color: var(--color-text);
    font: inherit;
    font-size: var(--text-sm);
    text-align: left;
    cursor: pointer;

    &:hover {
      background: var(--color-surface-subtle);
    }

    &:focus-visible {
      @include focus-ring;
    }
  }

  .quote,
  .comment {
    display: -webkit-box;
    overflow: hidden;
    -webkit-box-orient: vertical;
    overflow-wrap: anywhere;
  }

  .quote {
    -webkit-line-clamp: 3;
    line-clamp: 3;
    color: var(--color-danger);
  }

  .comment {
    -webkit-line-clamp: 2;
    line-clamp: 2;
    color: var(--color-text-muted);
  }

  .full {
    display: flex;
    flex-direction: column;
    gap: var(--space-4);
  }

  .label {
    margin: 0 0 var(--space-1);
    color: var(--color-text-muted);
    font-size: var(--text-xs);
    font-weight: 600;
  }

  .text {
    margin: 0;
    font-size: var(--text-sm);
    line-height: 1.7;
    white-space: pre-wrap;
    overflow-wrap: anywhere;
  }
</style>
