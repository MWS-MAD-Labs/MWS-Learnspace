<script lang="ts">
  import type { Snippet } from "svelte";
  import { X } from "@lucide/svelte";
  import IconButton from "./IconButton.svelte";
  import { ButtonLabel } from "#lib/constants/copy.ts";
  import { ButtonVariant, IconButtonSize } from "#lib/constants/ui.ts";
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
    <div class="head">
      <h2 id="{id}-title" class="title">{title}</h2>
      <IconButton label={ButtonLabel.CLOSE} icon={X} variant={ButtonVariant.GHOST} size={IconButtonSize.COMPACT} onclick={onclose} />
    </div>
    <div class="body">{@render children()}</div>
    {#if footer}
      <div class="actions">{@render footer()}</div>
    {/if}
  {/if}
</dialog>

<style lang="scss">
  // The global reset takes away the margin that centers a dialog, so it is given back here.
  .dialog {
    width: min(30rem, calc(100vw - 2 * var(--space-4)));
    max-height: calc(100vh - 2 * var(--space-4));
    margin: auto;
    padding: 0;
    border: 0;
    border-radius: var(--radius-lg);
    background: var(--color-surface-card);
    box-shadow: var(--shadow-dialog);
    color: var(--color-text);
    overflow-y: auto;

    &.wide {
      width: min(52rem, calc(100vw - 2 * var(--space-4)));
    }

    &::backdrop {
      background: var(--color-backdrop);
    }
  }

  .head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-3);
    padding: var(--space-5) var(--space-6) 0;

    // Close is quiet, as in the mockup: muted until hovered.
    :global(button:not(:hover):not(:focus-visible)) {
      color: var(--color-text-muted);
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
    padding: var(--space-5) var(--space-6);
  }

  .actions {
    display: flex;
    flex-wrap: wrap;
    justify-content: flex-end;
    gap: var(--space-2);
    padding: var(--space-4) var(--space-6);
    border-top: 1px solid var(--color-border-subtle);
  }
</style>
