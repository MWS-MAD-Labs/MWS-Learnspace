<script lang="ts">
  import type { Snippet } from "svelte";

  // The one bar at the foot of the window for Save, Mark as Done or Approve: what is happening on the left, the actions on the right.
  let { label, children, actions }: { label: string; children?: Snippet; actions: Snippet } = $props();
</script>

<div class="sticky-bar" role="region" aria-label={label}>
  <p class="message">{@render children?.()}</p>
  <div class="actions">{@render actions()}</div>
</div>

<style lang="scss">
  .sticky-bar {
    position: sticky;
    bottom: var(--space-4);
    z-index: 5;
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-2);
    padding: var(--space-3) var(--space-4);
    border: 1px solid var(--color-border-subtle);
    border-radius: var(--radius-md);
    background: var(--color-surface-card);
    box-shadow: var(--shadow-bar);
  }

  .message {
    margin: 0;
    color: var(--color-text-muted);
    font-size: var(--text-sm);
  }

  .actions {
    display: flex;
    flex-wrap: wrap;
    gap: var(--space-2);
    margin-left: auto;
  }
</style>
