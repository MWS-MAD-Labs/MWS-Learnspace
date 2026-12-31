<script lang="ts">
  import { Button, Dialog, Textarea } from "#lib/components/ui/index.ts";
  import { ButtonLabel, IepPointText } from "#lib/constants/copy.ts";
  import { IepPointStep } from "#lib/constants/iep-program.ts";
  import { ButtonType, ButtonVariant } from "#lib/constants/ui.ts";
  import type { IepProgramState } from "#lib/stores/iep-program.svelte.ts";
  import { SECTION_TITLE } from "#lib/utils/iep-program.ts";

  // A point being written, changed, replied to or asked about; the last two show what they answer.
  let { state }: { state: IepProgramState } = $props();

  const WORDS: Record<IepPointStep, { title: IepPointText; label: IepPointText; save: IepPointText }> = {
    [IepPointStep.ADD]: { title: IepPointText.ADD, label: IepPointText.ADD_LABEL, save: IepPointText.SAVE },
    [IepPointStep.EDIT]: { title: IepPointText.EDIT_TITLE, label: IepPointText.ADD_LABEL, save: IepPointText.SAVE },
    [IepPointStep.REPLY]: { title: IepPointText.REPLY_TITLE, label: IepPointText.REPLY_LABEL, save: IepPointText.SAVE },
    [IepPointStep.ASK]: { title: IepPointText.ASK_TITLE, label: IepPointText.ASK_LABEL, save: IepPointText.SEND_QUESTION },
  };
  const words = $derived(WORDS[state.pointing?.step ?? IepPointStep.ADD]);
  const about = $derived(state.pointing?.step === IepPointStep.REPLY ? state.pointing.note?.question : state.pointing?.step === IepPointStep.ASK ? state.pointing.note?.text : null);
</script>

<Dialog id="iep-point" title={state.pointing ? `${words.title} · ${SECTION_TITLE[state.pointing.section]}` : words.title} open={state.pointing !== null} onclose={() => state.closePoint()}>
  <form
    id="iep-point-fields"
    onsubmit={(event) => {
      event.preventDefault();
      void state.savePoint();
    }}
  >
    {#if about}<p class="about">{about}</p>{/if}
    <Textarea id="iep-point-text" label={words.label} maxlength={state.maxNote} value={state.noteText} error={state.noteError} oninput={(value) => state.setNoteText(value)} />
    {#if state.refusal}<p class="refusal" role="alert">{state.refusal}</p>{/if}
  </form>
  {#snippet footer()}
    <Button label={ButtonLabel.CANCEL} variant={ButtonVariant.GHOST} onclick={() => state.closePoint()} />
    <Button label={words.save} type={ButtonType.SUBMIT} form="iep-point-fields" loading={state.saving} disabled={!state.canSaveNote} />
  {/snippet}
</Dialog>

<style lang="scss">
  .about {
    margin: 0 0 var(--space-4);
    padding-inline-start: var(--space-3);
    border-inline-start: 2px solid var(--color-border-strong);
    color: var(--color-text-muted);
    font-size: var(--text-sm);
    overflow-wrap: anywhere;
    white-space: pre-wrap;
  }

  .refusal {
    margin: var(--space-3) 0 0;
    color: var(--color-danger);
    font-size: var(--text-sm);
  }
</style>
