<script lang="ts">
  import type { Snippet } from "svelte";
  import Button from "./Button.svelte";
  import { ButtonType, ButtonVariant } from "#lib/constants/ui.ts";

  // The bar at the foot of the window of a page that is written, so Save is in reach however long the page is.
  type Props = {
    label: string;
    cancelLabel: string;
    saveLabel: string;
    // The id of the form the save button sends.
    form: string;
    saving?: boolean;
    disabled?: boolean;
    oncancel: () => void;
    // When the bar saves for several forms at once, this saves instead of sending one form.
    onsave?: () => void;
    // What is being written, beside the buttons.
    children: Snippet;
  };

  let { label, cancelLabel, saveLabel, form, saving = false, disabled = false, oncancel, onsave, children }: Props = $props();
</script>

<div class="bar" role="region" aria-label={label}>
  <p>{@render children()}</p>
  <div class="actions">
    <Button label={cancelLabel} variant={ButtonVariant.GHOST} onclick={oncancel} />
    {#if onsave}
      <Button label={saveLabel} loading={saving} {disabled} onclick={onsave} />
    {:else}
      <Button label={saveLabel} type={ButtonType.SUBMIT} {form} loading={saving} {disabled} />
    {/if}
  </div>
</div>

<style lang="scss">
  .bar {
    position: sticky;
    bottom: var(--space-4);
    z-index: 5;
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-3);
    padding: var(--space-3) var(--space-4);
    border: 1px solid var(--color-primary);
    border-radius: var(--radius-md);
    background: var(--color-surface-card);
    box-shadow: var(--shadow-md, 0 4px 16px rgb(0 0 0 / 12%));
    font-size: var(--text-sm);
  }

  p {
    margin: 0;
  }

  .actions {
    display: flex;
    gap: var(--space-2);
  }
</style>
