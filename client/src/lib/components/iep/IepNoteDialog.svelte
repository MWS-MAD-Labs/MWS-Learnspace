<script lang="ts">
  import { Button, Dialog, Textarea } from "#lib/components/ui/index.ts";
  import { ButtonLabel, IepNoteText } from "#lib/constants/copy.ts";
  import { ButtonType, ButtonVariant } from "#lib/constants/ui.ts";

  // The note of the coordinator being written, on whatever `title` names.
  type Writer = { noting: unknown; noteText: string; noteError?: string; maxNote: number; canSaveNote: boolean; saving: boolean; refusal: string | null; setNoteText: (value: string) => void; closeNote: () => void; saveNote: () => unknown };
  let { state, title }: { state: Writer; title: string } = $props();
</script>

<Dialog id="iep-note" {title} open={state.noting !== null} onclose={() => state.closeNote()}>
  <form
    id="iep-note-fields"
    onsubmit={(event) => {
      event.preventDefault();
      void state.saveNote();
    }}
  >
    <Textarea id="iep-note-text" label={IepNoteText.LABEL} maxlength={state.maxNote} value={state.noteText} error={state.noteError} oninput={(value) => state.setNoteText(value)} />
    {#if state.refusal}
      <p class="refusal" role="alert">{state.refusal}</p>
    {/if}
  </form>
  {#snippet footer()}
    <Button label={ButtonLabel.CANCEL} variant={ButtonVariant.GHOST} onclick={() => state.closeNote()} />
    <Button label={IepNoteText.SAVE} type={ButtonType.SUBMIT} form="iep-note-fields" loading={state.saving} disabled={!state.canSaveNote} />
  {/snippet}
</Dialog>

<style lang="scss">
  .refusal {
    margin: var(--space-3) 0 0;
    color: var(--color-danger);
    font-size: var(--text-sm);
  }
</style>
