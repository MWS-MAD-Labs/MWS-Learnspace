<script lang="ts">
  // The steps a report went through, newest first, as lines to read: what was decided, by whom and when, and the reason when there is one. The
  // same lines for every report that is reviewed; the words are the caller's.
  // `points`: a request with several points lists each with its own words, and the answer to it when there is one.
  type Point = { label: string; text: string; reply?: { label: string; text: string }; answer?: string };
  type Step = { key: string; what: string; who: string; when: string; comment?: string; points?: readonly Point[] };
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
          {#if step.points && step.points.length > 0}
            <ul class="points">
              {#each step.points as point, index (index)}
                <li>
                  <span class="point-label">{point.label}</span>
                  <span class="comment">{point.text}</span>
                  {#if point.reply}<span class="reply"><span class="point-label">{point.reply.label}</span><span class="comment">{point.reply.text}</span></span>{/if}
                  {#if point.answer}<span class="point-label">{point.answer}</span>{/if}
                </li>
              {/each}
            </ul>
          {/if}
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

  .points {
    display: flex;
    flex-direction: column;
    gap: var(--space-2);
    margin: 0;
    padding: 0;
    list-style: none;

    li {
      display: flex;
      flex-direction: column;
      gap: 2px;
      padding-left: var(--space-2);
      border-left: 2px solid var(--color-border-subtle);
    }
  }

  .point-label {
    color: var(--color-text-muted);
    font-size: var(--text-xs);
    font-weight: 600;
  }

  .reply {
    display: flex;
    flex-direction: column;
    gap: 2px;
    margin-top: var(--space-1);
    padding-left: var(--space-2);
    border-left: 2px solid var(--color-info);
  }
</style>
