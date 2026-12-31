<script lang="ts" generics="T extends string">
  import { BadgeTone } from "#lib/constants/ui.ts";
  import Badge from "./Badge.svelte";

  // A 240px card of items in labelled groups, such as the grades of each unit, each with a count or a warning at its right.
  // The chosen one has a tint and a burgundy rule on the left, like a ListDetail item.
  type Item = { value: T; label: string; count?: number; badge?: string };
  type Group = { label?: string; items: readonly Item[] };
  type Props = { label: string; groups: readonly Group[]; selected: T; onselect: (value: T) => void };

  let { label, groups, selected, onselect }: Props = $props();
</script>

<nav class="nav-list" aria-label={label}>
  <ul>
    {#each groups as group, index (group.label ?? index)}
      {#if group.label}<li class="group">{group.label}</li>{/if}
      {#each group.items as item (item.value)}
        <li>
          <button type="button" class="item" class:selected={item.value === selected} aria-current={item.value === selected ? "true" : undefined} onclick={() => onselect(item.value)}>
            <span class="name">{item.label}</span>
            {#if item.badge}<Badge label={item.badge} tone={BadgeTone.WARNING} />{/if}
            {#if item.count !== undefined}<span class="count">{item.count}</span>{/if}
          </button>
        </li>
      {/each}
    {/each}
  </ul>
</nav>

<style lang="scss">
  .nav-list {
    flex: none;
    align-self: flex-start;
    width: 15rem;
    border: 1px solid var(--color-border-subtle);
    border-radius: var(--radius-md);
    background: var(--color-surface-card);

    @include below-desktop {
      width: 100%;
    }
  }

  ul {
    margin: 0;
    padding: 0 0 var(--space-2);
    list-style: none;
  }

  .group {
    padding: var(--space-4) var(--space-4) var(--space-1);
    color: var(--color-text-muted);
    font-size: var(--text-xs);
  }

  .item {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-2);
    width: 100%;
    height: 2.25rem;
    padding: 0 var(--space-4) 0 calc(var(--space-4) - 2px);
    border: 0;
    border-left: 2px solid transparent;
    background: none;
    color: var(--color-text);
    font: inherit;
    font-size: var(--text-sm);
    text-align: left;
    cursor: pointer;

    &:hover {
      background: var(--color-surface-sunken);
    }

    &:focus-visible {
      @include focus-ring;
    }

    &.selected {
      border-left-color: var(--color-primary);
      background: var(--color-surface-sunken);
      font-weight: 600;
    }
  }

  .name {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .count {
    color: var(--color-text-muted);
    font-variant-numeric: tabular-nums;
    font-weight: 400;
  }
</style>
