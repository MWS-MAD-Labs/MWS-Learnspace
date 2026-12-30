<script lang="ts" generics="T extends string">
  import AttentionDot from "./AttentionDot.svelte";

  type Tab = { value: T; label: string; count?: number; dot?: boolean; panelId?: string; divided?: boolean };

  // Sub tabs that switch what a page shows without leaving it, each with how many it holds. A `divided` tab is of another kind than the ones before it, set apart by a line.
  let { id, label, tabs, value, onchange }: { id: string; label: string; tabs: readonly Tab[]; value: T; onchange: (value: T) => void } = $props();

  // The tab picked is brought into sight in a row wider than the screen.
  let list = $state<HTMLDivElement>();
  $effect(() => {
    const tab = list?.querySelectorAll("button")[tabs.findIndex((item) => item.value === value)];
    if (!list || !tab) return;
    const start = tab.offsetLeft - list.offsetLeft;
    if (start < list.scrollLeft) list.scrollLeft = start;
    else if (start + tab.offsetWidth > list.scrollLeft + list.clientWidth) list.scrollLeft = start + tab.offsetWidth - list.clientWidth;
  });

  function move(event: KeyboardEvent, index: number) {
    let next: number;
    switch (event.key) {
      case "ArrowLeft": next = (index + tabs.length - 1) % tabs.length; break;
      case "ArrowRight": next = (index + 1) % tabs.length; break;
      case "Home": next = 0; break;
      case "End": next = tabs.length - 1; break;
      default: return;
    }

    event.preventDefault();
    const tab = tabs[next]!;
    const tabList = (event.currentTarget as HTMLButtonElement).parentElement;
    tabList?.querySelectorAll("button")[next]?.focus();
    onchange(tab.value);
  }
</script>

<div bind:this={list} class="tabs" role="tablist" aria-label={label}>
  {#each tabs as tab, index (tab.value)}
    <button type="button" role="tab" id="{id}-{tab.value}" class="tab" class:divided={tab.divided} aria-controls={tab.panelId} aria-selected={tab.value === value} tabindex={tab.value === value ? 0 : -1} onclick={() => onchange(tab.value)} onkeydown={(event) => move(event, index)}>
      {tab.label}
      {#if tab.count !== undefined}<span class="count">{tab.count}</span>{/if}
      {#if tab.dot}<AttentionDot />{/if}
    </button>
  {/each}
</div>

<style lang="scss">
  .tabs {
    display: flex;
    gap: var(--space-5);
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
    padding: 0;
    border: 0;
    background: none;
    color: var(--color-text-muted);
    font: inherit;
    font-size: var(--text-sm);
    font-weight: 500;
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
      color: var(--color-text);

      &::after {
        position: absolute;
        right: 0;
        bottom: 0;
        left: 0;
        height: 2px;
        background: var(--color-secondary);
        content: "";
      }
    }
  }

  .divided {
    margin-inline-start: var(--space-5);

    &::before {
      position: absolute;
      inset-block: 25%;
      left: calc(var(--space-5) * -1);
      border-inline-start: 1px solid var(--color-border);
      content: "";
    }
  }

  .count {
    color: var(--color-text-muted);
    font-size: var(--text-xs);
    font-weight: 400;
  }
</style>
