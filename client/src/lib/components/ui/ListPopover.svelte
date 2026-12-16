<script lang="ts">
  import { onMount } from "svelte";
  import { KeyboardKey } from "#lib/constants/ui.ts";
  import { listPopovers } from "#lib/stores/list-popover.svelte.ts";
  import { floating } from "#lib/utils/floating.ts";

  export type ListItem = { label: string; hint?: string };
  export type ListGroup = { title?: string; items: readonly ListItem[] };

  // A cell that holds several values shows one count, which opens a readable list: each item a bold line with a
  // quiet line of explanation under it, optionally grouped. The pattern of Application Access in Central.
  let { id, label, dialogLabel, groups }: { id: string; label: string; dialogLabel: string; groups: readonly ListGroup[] } = $props();

  let trigger = $state<HTMLButtonElement>();
  let panel = $state<HTMLDivElement>();
  const open = $derived(listPopovers.openId === id);

  const close = (restoreFocus = false) => {
    if (listPopovers.openId === id) listPopovers.openId = null;
    if (restoreFocus) queueMicrotask(() => trigger?.focus());
  };

  onMount(() => {
    // The id is kept from the start: on teardown the props may come from a parent whose data is already gone.
    const mine = id;
    const outside = (event: MouseEvent) => {
      const path = event.composedPath();
      if (open && !path.includes(panel as EventTarget) && !path.includes(trigger as EventTarget)) close();
    };
    const escape = (event: KeyboardEvent) => {
      if (open && event.key === KeyboardKey.ESCAPE) close(true);
    };
    document.addEventListener("mousedown", outside);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("mousedown", outside);
      document.removeEventListener("keydown", escape);
      if (listPopovers.openId === mine) listPopovers.openId = null;
    };
  });
</script>

<button
  bind:this={trigger}
  type="button"
  class="trigger"
  aria-haspopup="dialog"
  aria-expanded={open}
  aria-controls={open ? id : undefined}
  onclick={() => (listPopovers.openId = open ? null : id)}
>
  {label}
</button>
{#if open}
  <div {id} bind:this={panel} class="panel" role="dialog" aria-label={dialogLabel} use:floating={{ trigger: () => trigger }}>
    {#each groups as group, groupIndex (groupIndex)}
      <section>
        {#if group.title}
          <p class="group">{group.title} <span class="count">{group.items.length}</span></p>
        {/if}
        <ul>
          {#each group.items as item, itemIndex (itemIndex)}
            <li>
              <span class="item">{item.label}</span>
              {#if item.hint}<span class="hint">{item.hint}</span>{/if}
            </li>
          {/each}
        </ul>
      </section>
    {/each}
  </div>
{/if}

<style lang="scss">
  .trigger {
    padding: 0;
    border: 0;
    background: none;
    color: var(--color-primary);
    font: inherit;
    font-weight: 600;
    text-align: left;
    white-space: nowrap;
    cursor: pointer;

    &:hover {
      text-decoration: underline;
    }
  }

  .panel {
    z-index: 30;
    display: flex;
    flex-direction: column;
    gap: var(--space-3);
    width: 20rem;
    overflow-y: auto;
    padding: var(--space-4);
    border: 1px solid var(--color-border-subtle);
    border-radius: var(--radius-lg);
    background: var(--color-surface-card);
    box-shadow: var(--shadow-md);
    text-align: left;
  }

  ul {
    display: flex;
    flex-direction: column;
    gap: var(--space-2);
    margin: 0;
    padding: 0;
    list-style: none;
  }

  li {
    display: flex;
    flex-direction: column;
    overflow-wrap: anywhere;
  }

  .group {
    margin: 0 0 var(--space-2);
    color: var(--color-text-muted);
    font-size: var(--text-xs);
    font-weight: 700;
  }

  .count {
    font-weight: 400;
  }

  .item {
    color: var(--color-primary);
    font-size: var(--text-sm);
    font-weight: 600;
  }

  .hint {
    color: var(--color-text-muted);
    font-size: var(--text-xs);
    line-height: 1.3;
  }
</style>
