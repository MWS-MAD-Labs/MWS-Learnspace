<script lang="ts">
  import { Button, Dialog, Textarea } from "#lib/components/ui/index.ts";
  import { AttendanceRequestText, ButtonLabel } from "#lib/constants/copy.ts";
  import { ButtonVariant } from "#lib/constants/ui.ts";
  import { AttendanceRequestAction, type AttendanceRequestsState } from "#lib/stores/attendance-requests.svelte.ts";

  let { requests }: { requests: AttendanceRequestsState } = $props();
  const rejecting = $derived(requests.decision?.action === AttendanceRequestAction.REJECT);
</script>

<Dialog id="attendance-request-decision" title={rejecting ? AttendanceRequestText.REJECT_TITLE : AttendanceRequestText.APPROVE_TITLE} open={requests.decision !== null} onclose={() => requests.closeDecision()}>
  <Textarea id="attendance-decision-note" label={AttendanceRequestText.NOTE} maxlength={requests.maxNote} value={requests.note} error={requests.noteError ?? undefined} oninput={(value) => requests.setNote(value)} />
  {#if requests.refusal}<p class="refusal" role="alert">{requests.refusal}</p>{/if}
  {#snippet footer()}
    <Button label={ButtonLabel.CANCEL} variant={ButtonVariant.GHOST} onclick={() => requests.closeDecision()} />
    <Button label={rejecting ? AttendanceRequestText.REJECT : AttendanceRequestText.APPROVE} loading={requests.saving} disabled={!requests.canDecide} onclick={() => requests.decide()} />
  {/snippet}
</Dialog>

<style lang="scss">.refusal { margin: 0; color: var(--color-danger); font-size: var(--text-sm); }</style>
