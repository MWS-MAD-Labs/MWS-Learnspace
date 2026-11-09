<script lang="ts">
  import { Button, Dialog, Textarea } from "#lib/components/ui/index.ts";
  import { ButtonType, ButtonVariant } from "#lib/constants/ui.ts";
  import { ObservationText } from "#lib/constants/copy.ts";
  import type { ObservationListState } from "#lib/stores/observation-list.svelte.ts";

  let { list }: { list: ObservationListState } = $props();

  const target = $derived(list.cancelling);
</script>

<Dialog id="observation-cancel" title={ObservationText.CANCEL_TITLE} open={target !== null} onclose={() => list.closeCancel()}>
  {#if target}
    <form
      id="observation-cancel-fields"
      class="fields"
      onsubmit={(event) => {
        event.preventDefault();
        list.confirmCancel();
      }}
    >
      <p class="summary">{target.student.full_name}, {target.definition.title}</p>
      <Textarea
        id="observation-cancel-reason"
        label={ObservationText.REASON_LABEL}
        maxlength={list.maxReason}
        value={list.reason}
        error={list.reasonError}
        oninput={(value) => list.setReason(value)}
      />
      {#if list.refusal}
        <p class="refusal" role="alert">{list.refusal}</p>
      {/if}
    </form>
  {/if}
  {#snippet footer()}
    <Button label={ObservationText.KEEP} variant={ButtonVariant.GHOST} onclick={() => list.closeCancel()} />
    <Button label={ObservationText.CANCEL_CONFIRM} type={ButtonType.SUBMIT} form="observation-cancel-fields" loading={list.saving} disabled={!list.canCancel} />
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
    margin: 0;
    color: var(--color-danger);
    font-size: var(--text-sm);
  }
</style>
