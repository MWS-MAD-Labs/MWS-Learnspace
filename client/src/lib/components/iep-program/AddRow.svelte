<script lang="ts">
  import { Plus } from "@lucide/svelte";

  // The row at the end of a list that adds one more: as wide as the list, dashed, so it reads as the next empty row.
  let { label, disabled = false, onclick }: { label: string; disabled?: boolean; onclick: () => void } = $props();
</script>

<button type="button" class="add" {disabled} {onclick}>
  <Plus size={16} aria-hidden="true" />
  <span>{label}</span>
</button>

<style lang="scss">
  .add {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: var(--space-2);
    width: 100%;
    padding: var(--space-3);
    border: 1px dashed var(--color-border-strong, var(--color-border-subtle));
    border-radius: var(--radius-md);
    background: transparent;
    color: var(--color-primary);
    font: inherit;
    font-size: var(--text-sm);
    font-weight: 600;
    cursor: pointer;

    &:hover:not(:disabled) {
      background: var(--color-primary-soft);
    }

    &:focus-visible {
      outline: 2px solid var(--color-primary);
      outline-offset: 2px;
    }

    &:disabled {
      color: var(--color-text-muted);
      cursor: not-allowed;
    }
  }
</style>
