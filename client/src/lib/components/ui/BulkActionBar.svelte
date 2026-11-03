<script lang="ts">
  import type { Snippet } from "svelte";

  let { count, label, actions }: { count: number; label: string; actions: Snippet } = $props();
</script>

<div class="bulk" role="region" aria-live="polite">
  <strong>{count} {label}</strong>
  <div class="actions">{@render actions()}</div>
</div>

<style lang="scss">
  .bulk {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-3);
    padding: var(--space-3) var(--space-4);
    border: 1px solid var(--color-border-subtle);
    border-radius: var(--radius-md);
    background: var(--color-surface-sunken);
    font-size: var(--text-sm);
  }

  .actions {
    display: flex;
    flex-wrap: wrap;
    gap: var(--space-2);
  }
</style>
