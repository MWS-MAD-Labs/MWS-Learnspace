<script lang="ts">
  import type { Snippet } from "svelte";
  import { PanelHeading } from "#lib/constants/ui.ts";

  // A white card on the page for one thing to read: a title, a quiet count or note at the right, and the content.
  // aside: something richer than meta at the right of the title, such as a legend.
  type Props = { title: string; heading?: PanelHeading; meta?: string; wide?: boolean; aside?: Snippet; children: Snippet };

  let { title, heading = PanelHeading.PART, meta, wide = false, aside, children }: Props = $props();

  const headingId = $props.id();
</script>

<section class="panel" class:wide aria-labelledby={headingId}>
  <div class="head">
    {#if heading === PanelHeading.SECTION}
      <h2 id={headingId} class="section-title">{title}</h2>
    {:else}
      <h3 id={headingId} class="part-title">{title}</h3>
    {/if}
    {#if aside}{@render aside()}{:else if meta}<span class="meta">{meta}</span>{/if}
  </div>
  {@render children()}
</section>

<style lang="scss">
  .panel {
    display: flex;
    flex-direction: column;
    gap: var(--space-4);
    min-width: 0;
    padding: var(--space-5);
    border: 1px solid var(--color-border-subtle);
    border-radius: var(--radius-md);
    background: var(--color-surface-card);
    font-size: var(--text-sm);

    &.wide {
      grid-column: span 2;

      @include mobile {
        grid-column: auto;
      }
    }
  }

  .head {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    justify-content: space-between;
    gap: var(--space-3);
  }

  .section-title {
    font-size: var(--text-lg);
  }

  .part-title {
    font-family: var(--font-body);
    font-size: var(--text-sm);
    font-weight: 600;
  }

  .meta {
    color: var(--color-text-muted);
    font-size: var(--text-xs);
    font-variant-numeric: tabular-nums;
  }
</style>
