<script lang="ts">
  import { ChevronLeft } from "@lucide/svelte";
  import type { Snippet } from "svelte";

  // `back.text` is where the link leads, in a word or two ("Classes"); `back.label` says it in full for the tooltip and screen readers.
  export type PageBack = { href: string; text: string; label: string };

  type Props = {
    title: string;
    back?: PageBack;
    // A small line above the title, such as the unit and grade of a class.
    eyebrow?: string;
    // Facts about what the page shows, at the right of the title.
    meta?: string;
    actions?: Snippet;
  };

  let { title, back, eyebrow, meta, actions }: Props = $props();
</script>

<!-- Back sits at the right end of the row of the title, on the line of the title. -->
<header class="page-header">
  <div class="row">
    <div class="heading">
      {#if eyebrow}<p class="eyebrow">{eyebrow}</p>{/if}
      <h1>{title}</h1>
      <span class="rule" aria-hidden="true"></span>
    </div>
    {#if meta || actions || back}
      <div class="end">
        {#if meta}<p class="meta">{meta}</p>{/if}
        {#if actions}<div class="actions">{@render actions()}</div>{/if}
        {#if back}
          <a href={back.href} class="back" aria-label={back.label} title={back.label}>
            <ChevronLeft size={16} strokeWidth={1.5} aria-hidden="true" />{back.text}
          </a>
        {/if}
      </div>
    {/if}
  </div>
</header>

<style lang="scss">
  .page-header {
    display: flex;
    flex-direction: column;
    gap: var(--space-2);
  }

  .back {
    display: inline-flex;
    align-items: center;
    // Level with the title, above the short rule under it.
    margin-bottom: calc(3px + var(--space-2));
    gap: 0.375rem;
    color: var(--color-text-muted);
    font-size: var(--text-sm);
    text-decoration: none;
    @include transition(color);

    &:hover {
      color: var(--color-text);
    }

    &:focus-visible {
      @include focus-ring;
    }
  }

  .row {
    display: flex;
    flex-wrap: wrap;
    align-items: flex-end;
    justify-content: space-between;
    gap: var(--space-4);
  }

  .heading {
    display: flex;
    flex-direction: column;
    gap: var(--space-2);
    min-width: 0;
  }

  .eyebrow {
    color: var(--color-text-muted);
    font-size: var(--text-xs);
  }

  h1 {
    font-size: var(--text-2xl);
    line-height: 1.25;
  }

  .rule {
    width: 2rem;
    height: 3px;
    border-radius: 2px;
    background: var(--color-secondary);
  }

  .end {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--space-4);
  }

  .meta {
    color: var(--color-text-muted);
    font-size: var(--text-sm);
    font-variant-numeric: tabular-nums;
  }

  .actions {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--space-2);
  }
</style>
