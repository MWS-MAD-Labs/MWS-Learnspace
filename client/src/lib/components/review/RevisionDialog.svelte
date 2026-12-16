<script lang="ts">
  import { Button, Dialog, Textarea } from "#lib/components/ui/index.ts";
  import { ButtonType, ButtonVariant } from "#lib/constants/ui.ts";

  // The reason a report is sent back: written by the one who reviews, and the first thing the writer reads. The same dialog for every report that is reviewed.
  type Props = {
    id: string;
    title: string;
    commentLabel: string;
    // What happens once it is sent, above the reason.
    message?: string;
    closeLabel: string;
    confirmLabel: string;
    open: boolean;
    comment: string;
    maxLength: number;
    error?: string;
    refusal?: string | null;
    saving: boolean;
    canSubmit: boolean;
    oncomment: (value: string) => void;
    onsubmit: () => void;
    onclose: () => void;
  };

  let { id, title, commentLabel, message, closeLabel, confirmLabel, open, comment, maxLength, error, refusal = null, saving, canSubmit, oncomment, onsubmit, onclose }: Props = $props();
</script>

<Dialog {id} {title} {open} {onclose}>
  <form
    id="{id}-fields"
    class="fields"
    onsubmit={(event) => {
      event.preventDefault();
      onsubmit();
    }}
  >
    {#if message}<p class="message">{message}</p>{/if}
    <Textarea id="{id}-comment" label={commentLabel} maxlength={maxLength} value={comment} {error} oninput={oncomment} />
    {#if refusal}
      <p class="refusal" role="alert">{refusal}</p>
    {/if}
  </form>
  {#snippet footer()}
    <Button label={closeLabel} variant={ButtonVariant.GHOST} onclick={onclose} />
    <Button label={confirmLabel} type={ButtonType.SUBMIT} form="{id}-fields" loading={saving} disabled={!canSubmit} />
  {/snippet}
</Dialog>

<style lang="scss">
  .message { margin: 0; color: var(--color-text-muted); font-size: var(--text-sm); }
  .fields {
    display: flex;
    flex-direction: column;
    gap: var(--space-4);
  }

  .refusal {
    margin: 0;
    color: var(--color-danger);
    font-size: var(--text-sm);
  }
</style>
