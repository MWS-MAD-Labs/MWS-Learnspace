<script lang="ts">
  import { Button, Dialog, TextInput } from "#lib/components/ui/index.ts";
  import { ButtonLabel, InstrumentText } from "#lib/constants/copy.ts";
  import { ButtonType, ButtonVariant } from "#lib/constants/ui.ts";
  import InstrumentEditor from "./InstrumentEditor.svelte";
  import type { InstrumentsState } from "#lib/stores/instruments.svelte.ts";

  let { instruments }: { instruments: InstrumentsState } = $props();

  const form = $derived(instruments.form);
  const title = $derived(form?.editing ? InstrumentText.EDIT_TITLE : form?.keyLocked ? InstrumentText.NEW_VERSION_TITLE : InstrumentText.NEW_TITLE);
</script>

<Dialog id="instrument-form" title={title} open={form !== null} onclose={() => instruments.closeForm()} wide>
  {#if form}
    <form
      id="instrument-form-fields"
      class="fields"
      onsubmit={(event) => {
        event.preventDefault();
        instruments.save();
      }}
    >
      <TextInput
        id="instrument-key"
        label={InstrumentText.KEY_LABEL}
        maxlength={instruments.maxKey}
        showCount
        value={form.key}
        error={instruments.visibleErrors.key}
        disabled={form.keyLocked}
        oninput={(value) => instruments.setKey(value)}
      />
      <p class="hint">{InstrumentText.KEY_HINT}</p>
      <TextInput
        id="instrument-title"
        label={InstrumentText.TITLE_LABEL}
        maxlength={instruments.maxTitle}
        showCount
        value={form.title}
        error={instruments.visibleErrors.title}
        oninput={(value) => instruments.setTitle(value)}
      />
      <InstrumentEditor {instruments} />
      {#if instruments.refusal}
        <p class="refusal" role="alert">{instruments.refusal}</p>
      {/if}
    </form>
  {/if}
  {#snippet footer()}
    <Button label={ButtonLabel.CANCEL} variant={ButtonVariant.GHOST} onclick={() => instruments.closeForm()} />
    <Button label={form?.editing ? InstrumentText.SAVE_CHANGES : InstrumentText.SAVE} type={ButtonType.SUBMIT} form="instrument-form-fields" loading={instruments.saving} disabled={!instruments.canSave} />
  {/snippet}
</Dialog>

<style lang="scss">
  .fields {
    display: flex;
    flex-direction: column;
    gap: var(--space-3);
  }

  .hint {
    margin: calc(var(--space-2) * -1) 0 0;
    color: var(--color-text-muted);
    font-size: var(--text-xs);
  }

  .refusal {
    margin: 0;
    color: var(--color-danger);
    font-size: var(--text-sm);
  }
</style>
