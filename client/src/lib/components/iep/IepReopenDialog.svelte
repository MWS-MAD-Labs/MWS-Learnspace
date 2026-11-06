<script lang="ts">
  import { Button, Checkbox, Dialog, Textarea } from "#lib/components/ui/index.ts";
  import { IepFormText } from "#lib/constants/copy.ts";
  import { ButtonType, ButtonVariant } from "#lib/constants/ui.ts";
  import type { IepDesignState } from "#lib/stores/iep-design.svelte.ts";

  let { state }: { state: IepDesignState } = $props();

  const goal = $derived(state.reopening);
</script>

<Dialog id="iep-reopen" title={IepFormText.REOPEN_TITLE} open={goal !== null} onclose={() => state.closeReopen()}>
  {#if goal}
    <form
      id="iep-reopen-fields"
      class="fields"
      onsubmit={(event) => {
        event.preventDefault();
        state.confirmReopen();
      }}
    >
      <p class="summary">{goal.current.goal_text}</p>
      <Textarea id="iep-reopen-reason" label={IepFormText.REASON_LABEL} maxlength={state.maxReason} value={state.reason} error={state.reasonError} oninput={(value) => state.setReason(value)} />
      <div>
        <Checkbox id="iep-reopen-confirm" label={IepFormText.CONFIRM_LABEL} checked={state.confirmed} onchange={(checked) => state.setConfirmed(checked)} />
        {#if state.confirmError}
          <p class="refusal" role="alert">{state.confirmError}</p>
        {/if}
      </div>
      {#if state.refusal}
        <p class="refusal" role="alert">{state.refusal}</p>
      {/if}
    </form>
  {/if}
  {#snippet footer()}
    <Button label={IepFormText.KEEP} variant={ButtonVariant.GHOST} onclick={() => state.closeReopen()} />
    <Button label={IepFormText.REOPEN_CONFIRM} type={ButtonType.SUBMIT} form="iep-reopen-fields" loading={state.saving} />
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
    overflow-wrap: anywhere;
  }

  .refusal {
    margin: var(--space-1) 0 0;
    color: var(--color-danger);
    font-size: var(--text-sm);
  }
</style>
