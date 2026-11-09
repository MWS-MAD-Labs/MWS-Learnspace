<script lang="ts">
  import { Button, Checkbox, Dialog, Textarea } from "#lib/components/ui/index.ts";
  import { IepEvidenceFormText, IepFormText } from "#lib/constants/copy.ts";
  import { ButtonType, ButtonVariant } from "#lib/constants/ui.ts";
  import type { IepEvidenceWeekState } from "#lib/stores/iep-evidence.svelte.ts";
  import { weekLabel } from "#lib/utils/iep-evidence.ts";

  let { state }: { state: IepEvidenceWeekState } = $props();
</script>

<Dialog id="iep-evidence-reopen" title={IepEvidenceFormText.REOPEN_TITLE} open={state.reopening} onclose={() => state.closeReopen()}>
  <form
    id="iep-evidence-reopen-fields"
    class="fields"
    onsubmit={(event) => {
      event.preventDefault();
      state.confirmReopen();
    }}
  >
    <p class="summary">{weekLabel(state.week)}</p>
    <Textarea id="iep-evidence-reopen-reason" label={IepEvidenceFormText.REASON_LABEL} maxlength={state.maxReason} value={state.reason} error={state.reasonError} oninput={(value) => state.setReason(value)} />
    <div>
      <Checkbox id="iep-evidence-reopen-confirm" label={IepEvidenceFormText.CONFIRM_LABEL} checked={state.confirmed} onchange={(checked) => state.setConfirmed(checked)} />
      {#if state.confirmError}
        <p class="refusal" role="alert">{state.confirmError}</p>
      {/if}
    </div>
    {#if state.refusal}
      <p class="refusal" role="alert">{state.refusal}</p>
    {/if}
  </form>
  {#snippet footer()}
    <Button label={IepFormText.CLOSE} variant={ButtonVariant.GHOST} onclick={() => state.closeReopen()} />
    <Button label={IepEvidenceFormText.REOPEN_CONFIRM} type={ButtonType.SUBMIT} form="iep-evidence-reopen-fields" loading={state.saving} />
  {/snippet}
</Dialog>

<style lang="scss">
  .fields {
    display: flex;
    flex-direction: column;
    gap: var(--space-4);
  }

  .summary {
    margin: 0;
    color: var(--color-text-muted);
    font-size: var(--text-sm);
  }

  .refusal {
    margin: var(--space-1) 0 0;
    color: var(--color-danger);
    font-size: var(--text-sm);
  }
</style>
