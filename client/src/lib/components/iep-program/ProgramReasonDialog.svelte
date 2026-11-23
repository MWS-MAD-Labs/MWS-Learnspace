<script lang="ts">
  import { Button, Dialog, Textarea } from "#lib/components/ui/index.ts";
  import { IepProgramText } from "#lib/constants/copy.ts";
  import { IepProgramCommand } from "#lib/constants/iep-program.ts";
  import { ButtonType, ButtonVariant } from "#lib/constants/ui.ts";
  import type { IepProgramState } from "#lib/stores/iep-program.svelte.ts";

  // The reason for sending the IEP back or reopening it, asked before it is done.
  let { state }: { state: IepProgramState } = $props();

  const returning = $derived(state.asking === IepProgramCommand.RETURN);
</script>

<Dialog id="program-reason" title={returning ? IepProgramText.RETURN_TITLE : IepProgramText.REOPEN_TITLE} open={state.asking !== null} onclose={() => state.closeAsking()}>
  <form
    id="program-reason-fields"
    onsubmit={(event) => {
      event.preventDefault();
      state.confirm();
    }}
  >
    <Textarea id="program-reason-text" label={IepProgramText.REASON_LABEL} maxlength={state.maxReason} value={state.reason} error={state.reasonError} oninput={(value) => state.setReason(value)} />
    {#if state.refusal}<p class="refusal" role="alert">{state.refusal}</p>{/if}
  </form>
  {#snippet footer()}
    <Button label={IepProgramText.KEEP} variant={ButtonVariant.GHOST} onclick={() => state.closeAsking()} />
    <Button label={returning ? IepProgramText.RETURN : IepProgramText.REOPEN} type={ButtonType.SUBMIT} form="program-reason-fields" loading={state.saving} disabled={!state.canConfirm} />
  {/snippet}
</Dialog>

<style lang="scss">
  .refusal {
    margin: var(--space-2) 0 0;
    color: var(--color-danger);
    font-size: var(--text-sm);
  }
</style>
