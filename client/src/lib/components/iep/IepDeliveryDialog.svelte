<script lang="ts">
  import { Button, Dialog, TextInput } from "#lib/components/ui/index.ts";
  import { IepDeliveryText } from "#lib/constants/copy.ts";
  import { schoolToday } from "#lib/stores/attendance-day.svelte.ts";
  import { ButtonType, ButtonVariant, InputType } from "#lib/constants/ui.ts";
  import type { IepReportState } from "#lib/stores/iep-report.svelte.ts";

  // The day a weekly report goes to the guardians, chosen by the coordinator: from today to the farthest day the server allows.
  let { state }: { state: IepReportState } = $props();
</script>

<Dialog id="iep-delivery" title={IepDeliveryText.DIALOG_TITLE} open={state.scheduling} onclose={() => state.closeSchedule()}>
  <form
    id="iep-delivery-fields"
    class="fields"
    onsubmit={(event) => {
      event.preventDefault();
      void state.schedule();
    }}
  >
    <TextInput id="iep-delivery-date" label={IepDeliveryText.DATE_LABEL} type={InputType.DATE} min={schoolToday()} max={state.maxSendOn} bind:value={state.sendOn} required />
    <p class="hint">{IepDeliveryText.DATE_RANGE}</p>
    {#if state.refusal}<p class="refusal" role="alert">{state.refusal}</p>{/if}
  </form>
  {#snippet footer()}
    <Button label={IepDeliveryText.CANCEL} variant={ButtonVariant.GHOST} onclick={() => state.closeSchedule()} />
    <Button label={IepDeliveryText.SAVE} type={ButtonType.SUBMIT} form="iep-delivery-fields" loading={state.saving} disabled={!state.canSchedule} />
  {/snippet}
</Dialog>

<style lang="scss">
  .fields {
    display: flex;
    flex-direction: column;
    gap: var(--space-3);
  }

  .hint {
    margin: 0;
    color: var(--color-text-muted);
    font-size: var(--text-sm);
  }

  .refusal {
    margin: 0;
    color: var(--color-danger);
    font-size: var(--text-sm);
  }
</style>
