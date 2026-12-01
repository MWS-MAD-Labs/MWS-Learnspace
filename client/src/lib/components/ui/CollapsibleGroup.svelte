<script lang="ts">
  import { ChevronDown, ChevronRight } from "@lucide/svelte";
  import type { Snippet } from "svelte";

  // A titled group that folds: the title is a button that says how many are inside, and what is inside is shown only while it is open.
  let { id, title, count, open, ontoggle, children }: { id: string; title: string; count: number; open: boolean; ontoggle: (open: boolean) => void; children: Snippet } = $props();
  const Icon = $derived(open ? ChevronDown : ChevronRight);
</script>

<section class="group">
  <h3>
    <button type="button" class="toggle" aria-expanded={open} aria-controls="{id}-body" onclick={() => ontoggle(!open)}>
      <Icon size={18} aria-hidden="true" />
      <span>{title}</span>
      <span class="count">({count})</span>
    </button>
  </h3>
  {#if open}<div id="{id}-body">{@render children()}</div>{/if}
</section>

<style lang="scss">
  h3 {
    margin: var(--space-4) 0 var(--space-2);
    border-bottom: 2px solid var(--color-primary);
    font-size: var(--text-md);
  }

  .toggle {
    display: flex;
    gap: var(--space-2);
    align-items: center;
    width: 100%;
    padding: var(--space-1) 0;
    border: 0;
    background: transparent;
    color: var(--color-primary);
    font: inherit;
    font-weight: 700;
    text-align: left;
    cursor: pointer;
  }

  .count {
    color: var(--color-text-muted);
    font-size: var(--text-sm);
    font-weight: 500;
  }
</style>
