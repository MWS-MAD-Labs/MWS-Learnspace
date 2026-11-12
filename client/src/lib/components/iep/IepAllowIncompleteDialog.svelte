<script lang="ts">
  import { Button, Dialog, Textarea } from "#lib/components/ui/index.ts";
  import { IepIncompleteText, IepReportFormText } from "#lib/constants/copy.ts";
  import { ButtonType, ButtonVariant } from "#lib/constants/ui.ts";
  import type { IepPlanReportState } from "#lib/stores/iep-plan-report.svelte.ts";

  let { state }: { state: IepPlanReportState } = $props();
</script>

<Dialog id="iep-allow-incomplete" title={IepIncompleteText.TITLE} open={state.allowing !== null} onclose={() => state.closeAllow()}>
  <form
    id="iep-allow-incomplete-fields"
    class="fields"
    onsubmit={(event) => {
      event.preventDefault();
      void state.allow();
    }}
  >
    <p class="message">{IepIncompleteText.MESSAGE}</p>
    <Textarea id="iep-allow-reason" label={IepIncompleteText.REASON_LABEL} maxlength={state.maxReason} value={state.reason} error={state.reasonError} oninput={(value) => state.setReason(value)} />
  </form>
  {#snippet footer()}
    <Button label={IepReportFormText.CLOSE} variant={ButtonVariant.GHOST} onclick={() => state.closeAllow()} />
    <Button label={IepIncompleteText.CONFIRM} type={ButtonType.SUBMIT} form="iep-allow-incomplete-fields" loading={state.saving !== null} disabled={!state.canAllow} />
  {/snippet}
</Dialog>

<style lang="scss">
  .fields {
    display: flex;
    flex-direction: column;
    gap: var(--space-4);
  }

  .message {
    margin: 0;
    color: var(--color-text-muted);
  }
</style>
