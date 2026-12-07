<script lang="ts">
  import { Button, Dialog, Textarea } from "#lib/components/ui/index.ts";
  import { ButtonLabel, IepWeekSendText } from "#lib/constants/copy.ts";
  import { LIMITS } from "#lib/constants/limits.ts";
  import { ButtonVariant } from "#lib/constants/ui.ts";
  import type { IepWeekSendState } from "#lib/stores/iep-week-send.svelte.ts";

  // The reason the coordinator gives when sending the week of a student back to the teacher.
  let { send }: { send: IepWeekSendState } = $props();
</script>

<Dialog id="iep-week-review" title={IepWeekSendText.REVISE_TITLE} open={send.revising !== null} onclose={() => send.closeRevise()}>
  {#if send.revising}
    <p class="who">{send.revising.student.full_name}</p>
    <Textarea id="iep-week-review-note" label={IepWeekSendText.REVISE_NOTE} maxlength={LIMITS.IEP_REASON_MAX} value={send.note} oninput={(text) => (send.note = text)} />
    {#if send.refusal}<p class="refusal" role="alert">{send.refusal}</p>{/if}
  {/if}
  {#snippet footer()}
    <Button label={ButtonLabel.CANCEL} variant={ButtonVariant.GHOST} onclick={() => send.closeRevise()} />
    <Button label={IepWeekSendText.REVISE_SEND} loading={send.deciding} disabled={!send.canSendBack} onclick={() => void send.sendBack()} />
  {/snippet}
</Dialog>

<style lang="scss">
  .who {
    margin: 0 0 var(--space-3);
    font-weight: 600;
  }

  .refusal {
    margin: 0;
    color: var(--color-danger);
    font-size: var(--text-sm);
  }
</style>
