<script lang="ts" generics="T extends string">
  import AttentionDot from "./AttentionDot.svelte";

  type Tab = { value: T; label: string; count?: number; dot?: boolean };

  // Sub tabs that switch what a page shows without leaving it, each with how many it holds.
  let { id, label, tabs, value, onchange }: { id: string; label: string; tabs: readonly Tab[]; value: T; onchange: (value: T) => void } = $props();
</script>

<div class="tabs" role="tablist" aria-label={label}>
  {#each tabs as tab (tab.value)}
    <button type="button" role="tab" id="{id}-{tab.value}" class="tab" aria-selected={tab.value === value} tabindex={tab.value === value ? 0 : -1} onclick={() => onchange(tab.value)}>
      {tab.label}
      {#if tab.count !== undefined}<span class="count">{tab.count}</span>{/if}
      {#if tab.dot}<AttentionDot />{/if}
    </button>
  {/each}
</div>

<style lang="scss">
  .tabs {
    display: flex;
    gap: var(--space-6);
    max-width: 100%;
    overflow-x: auto;
    border-bottom: 1px solid var(--color-border-subtle);
    scrollbar-width: none;

    &::-webkit-scrollbar {
      display: none;
    }
  }

  .tab {
    position: relative;
    display: inline-flex;
    align-items: center;
    gap: var(--space-2);
    min-height: 2.5rem;
    padding: 0 var(--space-1);
    border: 0;
    background: none;
    color: var(--color-text-muted);
    font: inherit;
    font-size: var(--text-sm);
    font-weight: 600;
    white-space: nowrap;
    cursor: pointer;
    @include transition(color);

    &:hover {
      color: var(--color-text);
    }

    &:focus-visible {
      @include focus-ring;
    }

    &[aria-selected="true"] {
      color: var(--color-primary);

      &::after {
        position: absolute;
        right: 0;
        bottom: -1px;
        left: 0;
        height: 2px;
        background: var(--color-secondary);
        content: "";
      }
    }
  }

  .count {
    color: var(--color-text-muted);
    font-size: var(--text-xs);
    font-weight: 400;
  }
</style>
