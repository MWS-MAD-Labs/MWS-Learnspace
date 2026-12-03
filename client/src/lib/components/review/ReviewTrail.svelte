<script lang="ts">
  // The steps a report went through, newest first, as lines to read: what was decided, by whom and when, and the reason when there is one. The
  // same lines for every report that is reviewed; the words are the caller's.
  type Step = { key: string; what: string; who: string; when: string; comment?: string };
  let { steps, empty }: { steps: readonly Step[]; empty: string } = $props();
</script>

{#if steps.length === 0}
  <p class="muted">{empty}</p>
{:else}
  <dl class="trail">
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
