<script lang="ts">
  import type { Snippet } from "svelte";
  import { Card, EmptyState } from "#lib/components/ui/index.ts";
  import { ClassNarrativeText } from "#lib/constants/class-narrative.ts";
  import type { FocusBlock } from "#lib/utils/learning-focus.ts";

  // The learning focus as the report will read it, for those who check the narrative: the general paragraph, then each subject, with where each comes from.
  let { blocks, nav }: { blocks: readonly FocusBlock[]; nav?: Snippet } = $props();
</script>

<Card>
  <section class="preview" aria-labelledby="narrative-preview">
    <h2 id="narrative-preview">{ClassNarrativeText.PREVIEW_TITLE}</h2>
    {#if blocks.length === 0}
      <EmptyState title={ClassNarrativeText.PREVIEW_EMPTY} />
    {:else}
      <div class="text">
        {#each blocks as block, index (index)}
          <div class="block">
            <span class="from">{block.label ?? ClassNarrativeText.FOCUS_GENERAL}</span>
            <p>{block.text}</p>
          </div>
        {/each}
      </div>
    {/if}
    {#if nav}<div class="foot">{@render nav()}</div>{/if}
  </section>
</Card>

<style lang="scss">
  .preview {
    display: flex;
    flex-direction: column;
    gap: var(--space-6);
  }

  h2 {
    margin: 0;
    font-size: var(--text-lg);
    font-weight: 600;
  }

  .text {
    display: flex;
    flex-direction: column;
    gap: var(--space-5);
    max-width: 48rem;
  }

  .block {
    display: flex;
    flex-direction: column;
    gap: var(--space-1);
  }

  .from {
    color: var(--color-text-muted);
    font-size: var(--text-xs);
  }

  p {
    margin: 0;
    line-height: 1.6;
    text-align: justify;
    white-space: pre-line;
  }

  .foot {
    display: flex;
    gap: var(--space-2);
    padding-top: var(--space-3);
    border-top: 1px solid var(--color-border-subtle);
  }
</style>
