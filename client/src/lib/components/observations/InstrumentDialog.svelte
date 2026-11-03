<script lang="ts">
  import { Button, Dialog, Textarea, TextInput } from "#lib/components/ui/index.ts";
  import { ButtonLabel, InstrumentText } from "#lib/constants/copy.ts";
  import { ButtonType, ButtonVariant } from "#lib/constants/ui.ts";
  import type { InstrumentsState } from "#lib/stores/instruments.svelte.ts";

  let { instruments }: { instruments: InstrumentsState } = $props();

  const form = $derived(instruments.form);
</script>

<Dialog id="instrument-form" title={InstrumentText.NEW_TITLE} open={form !== null} onclose={() => instruments.closeForm()} wide>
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
      <Textarea
        id="instrument-body"
        label={InstrumentText.BODY_LABEL}
        maxlength={instruments.maxBody}
        rows={10}
        value={form.body}
        error={instruments.visibleErrors.body}
        oninput={(value) => instruments.setBody(value)}
      />
      {#if instruments.refusal}
        <p class="refusal" role="alert">{instruments.refusal}</p>
      {/if}
    </form>
  {/if}
  {#snippet footer()}
    <Button label={ButtonLabel.CANCEL} variant={ButtonVariant.GHOST} onclick={() => instruments.closeForm()} />
    <Button label={InstrumentText.SAVE} type={ButtonType.SUBMIT} form="instrument-form-fields" loading={instruments.saving} disabled={!instruments.canSave} />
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
