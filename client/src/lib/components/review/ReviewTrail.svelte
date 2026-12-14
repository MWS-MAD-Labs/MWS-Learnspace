<script lang="ts">
  // The steps a report went through, newest first, as lines to read: what was decided, by whom and when, and the reason when there is one. The
  // same lines for every report that is reviewed; the words are the caller's.
  type Step = { key: string; what: string; who: string; when: string; comment?: string };
  // `fill`: the trail sits in a panel that scrolls itself, so it keeps its whole length.
  let { steps, empty, fill = false }: { steps: readonly Step[]; empty: string; fill?: boolean } = $props();
</script>

{#if steps.length === 0}
  <p class="muted">{empty}</p>
{:else}
  <dl class="trail" class:fill>
    {#each steps as step (step.key)}
      <div>
        <dt>{step.when}</dt>
        <dd>
          <span>{step.what}</span>
          <span class="muted">{step.who}</span>
          {#if step.comment}<span class="comment">{step.comment}</span>{/if}
        </dd>
      </div>
    {/each}
  </dl>
{/if}

<style lang="scss">
  // The rows of a date and its words, the same wherever the trail stands, in a section of a document or on a card of its own.
  .trail {
    @include iep-detail-list(12rem);
    container-type: inline-size;
    max-height: 24rem;
    overflow-y: auto;
    padding-right: var(--space-2);

    &.fill {
      max-height: none;
      overflow: visible;
      padding-right: 0;
    }
  }

  // In a narrow side panel the words come first and the date under them.
  @container (max-width: 28rem) {
    .trail > div {
      grid-template-columns: minmax(0, 1fr);
      gap: 2px;
    }

    dt {
      order: 1;
      font-size: var(--text-xs);
      font-weight: 400;
      font-variant-numeric: tabular-nums;
    }
  }

  dd {
    display: flex;
    flex-direction: column;
    gap: var(--space-1);
  }

  .muted {
    margin: 0;
    color: var(--color-text-muted);
    font-size: var(--text-sm);
  }

  .comment {
    white-space: pre-line;
  }
</style>
