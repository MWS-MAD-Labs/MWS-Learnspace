<script lang="ts">
  import { ButtonVariant } from "#lib/constants/ui.ts";
  import { confirm } from "#lib/stores/confirm.svelte.ts";
  import { isBackdropClick, syncDialog } from "#lib/utils/dialog.ts";
  import Button from "./Button.svelte";

  let dialog = $state<HTMLDialogElement>();

  $effect(() => syncDialog(dialog, confirm.request !== null));
</script>

<dialog
  bind:this={dialog}
  class="dialog"
  aria-labelledby="confirm-title"
  oncancel={() => confirm.answer(false)}
  onclick={(event) => isBackdropClick(event) && confirm.answer(false)}
>
  {#if confirm.request}
    <h2 id="confirm-title" class="title">{confirm.request.title}</h2>
    <p class="message">{confirm.request.message}</p>
    <div class="actions">
      <Button variant={ButtonVariant.OUTLINE} label={confirm.request.cancelLabel} onclick={() => confirm.answer(false)} />
      <Button label={confirm.request.confirmLabel} onclick={() => confirm.answer(true)} />
    </div>
  {/if}
</dialog>

<style lang="scss">
  .dialog {
    width: min(26rem, calc(100vw - 2 * var(--space-4)));
    // The global reset takes away the margin that centers a dialog.
    margin: auto;
    padding: var(--space-6);
    border: 0;
    border-radius: var(--radius-lg);
    background: var(--color-surface-card);
    box-shadow: var(--shadow-dialog);
    color: var(--color-text);

    &::backdrop {
      background: var(--color-backdrop);
    }
  }

  .title {
    font-size: var(--text-lg);
    font-weight: 600;
  }

  .message {
    margin-top: var(--space-2);
    color: var(--color-text-muted);
    font-size: var(--text-sm);
  }

  .actions {
    display: flex;
    justify-content: flex-end;
    gap: var(--space-2);
    margin-top: var(--space-6);
  }
</style>
