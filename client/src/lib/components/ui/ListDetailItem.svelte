<script lang="ts">
  import type { Snippet } from "svelte";

  // One item of a ListDetail list: a meta line, then the text clamped to two lines. The chosen one has a tint and a burgundy rule on the left.
  type Props = { selected: boolean; meta?: string; onselect: () => void; children: Snippet };

  let { selected, meta, onselect, children }: Props = $props();
</script>

<li>
  <button type="button" class="item" class:selected aria-current={selected ? "true" : undefined} onclick={onselect}>
    {#if meta}<span class="meta">{meta}</span>{/if}
    <span class="text">{@render children()}</span>
  </button>
</li>

<style lang="scss">
  .item {
    display: flex;
    flex-direction: column;
    gap: var(--space-1);
    width: 100%;
    padding: var(--space-2) var(--space-3);
    border: 0;
    border-left: 2px solid transparent;
    border-radius: var(--radius-md);
    background: none;
    color: var(--color-text);
    font: inherit;
    font-size: var(--text-sm);
    text-align: left;
    cursor: pointer;
    @include transition(background-color);

    &:hover {
      background: var(--color-surface-page);
    }

    &.selected {
      border-left-color: var(--color-primary);
      background: var(--color-surface-sunken);
    }

    &:focus-visible {
      @include focus-ring;
    }
  }

  .meta {
    color: var(--color-text-muted);
    font-size: var(--text-xs);
  }

  .text {
    display: -webkit-box;
    overflow: hidden;
    -webkit-box-orient: vertical;
    -webkit-line-clamp: 2;
    line-clamp: 2;
  }
</style>
