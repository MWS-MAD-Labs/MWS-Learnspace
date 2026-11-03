<script lang="ts">
  import type { Snippet } from "svelte";
  import { isBackdropClick, syncDialog } from "#lib/utils/dialog.ts";

  type Props = {
    id: string;
    title: string;
    open: boolean;
    onclose: () => void;
    children: Snippet;
    footer?: Snippet;
    // For dialogs that hold a table.
    wide?: boolean;
  };

  let { id, title, open, onclose, children, footer, wide = false }: Props = $props();

  let dialog = $state<HTMLDialogElement>();

  $effect(() => syncDialog(dialog, open));
</script>

<dialog
  bind:this={dialog}
  class="dialog"
  class:wide
  aria-labelledby="{id}-title"
  oncancel={(event) => {
    event.preventDefault();
    onclose();
  }}
  onclick={(event) => isBackdropClick(event) && onclose()}
>
  {#if open}
    <h2 id="{id}-title" class="title">{title}</h2>
    <div class="body">{@render children()}</div>
    {#if footer}
      <div class="actions">{@render footer()}</div>
    {/if}
  {/if}
</dialog>

<style lang="scss">
  .dialog {
    width: min(30rem, calc(100vw - 2 * var(--space-4)));
    max-height: calc(100vh - 2 * var(--space-4));
    padding: var(--space-6);
    border: 1px solid var(--color-border-subtle);
    border-radius: var(--radius-lg);
    background: var(--color-surface-card);
    box-shadow: var(--shadow-md);
    color: var(--color-text);
    overflow-y: auto;

    &.wide {
      width: min(52rem, calc(100vw - 2 * var(--space-4)));
    }

    &::backdrop {
      background: var(--color-backdrop);
    }
  }

  .title {
    font-size: var(--text-lg);
    font-weight: 600;
  }

  .body {
    display: flex;
    flex-direction: column;
    gap: var(--space-4);
    margin-top: var(--space-4);
  }

  .actions {
    display: flex;
    justify-content: flex-end;
    gap: var(--space-2);
    margin-top: var(--space-6);
  }
</style>
