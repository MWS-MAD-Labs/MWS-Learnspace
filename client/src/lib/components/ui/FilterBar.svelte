<script lang="ts">
  import type { Snippet } from "svelte";

  // The filters of a list: search first, then the selects, and at the far right a count or an action.
  // With `onsubmit` the bar is a form, so Enter in the search applies it.
  type Props = { label: string; children: Snippet; end?: Snippet; onsubmit?: () => void };

  let { label, children, end, onsubmit }: Props = $props();
</script>

{#snippet inside()}
  {@render children()}
  {#if end}<div class="end">{@render end()}</div>{/if}
{/snippet}

{#if onsubmit}
  <form
    class="filter-bar"
    aria-label={label}
    onsubmit={(event) => {
      event.preventDefault();
      onsubmit();
    }}
  >
    {@render inside()}
  </form>
{:else}
  <div class="filter-bar" role="group" aria-label={label}>{@render inside()}</div>
{/if}

<style lang="scss">
  .filter-bar {
    display: flex;
    flex-wrap: wrap;
    align-items: flex-end;
    gap: var(--space-3);

    :global(.search) {
      flex: 1 1 17.5rem;
      max-width: 22.5rem;
    }

    :global(.field) {
      min-width: 8.75rem;
    }

    // A select in the bar is as wide as the mockup, 140px, and grows only for a longer value.
    :global(.field .trigger) {
      min-width: 8.75rem;
    }
  }

  .end {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--space-2);
    min-height: var(--control-height);
    margin-left: auto;
    color: var(--color-text-muted);
    font-size: var(--text-sm);
    font-variant-numeric: tabular-nums;

    // A Reset that is not shown leaves nothing, so the bar keeps one row.
    &:empty {
      display: none;
    }
  }
</style>
