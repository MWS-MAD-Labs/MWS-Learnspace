<script lang="ts">
  import type { Snippet } from "svelte";
  import Button from "./Button.svelte";
  import StickyBar from "./StickyBar.svelte";
  import { ButtonType, ButtonVariant } from "#lib/constants/ui.ts";

  // The StickyBar of a page that is written: what is being written, then Cancel and Save.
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

<StickyBar {label} {children}>
  {#snippet actions()}
    <Button label={cancelLabel} variant={ButtonVariant.OUTLINE} onclick={oncancel} />
    {#if onsave}
      <Button label={saveLabel} loading={saving} {disabled} onclick={onsave} />
    {:else}
      <Button label={saveLabel} type={ButtonType.SUBMIT} {form} loading={saving} {disabled} />
    {/if}
  {/snippet}
</StickyBar>
