<script lang="ts">
  import { Button, Dialog, Textarea } from "#lib/components/ui/index.ts";
  import { IepIncompleteText, IepReportFormText } from "#lib/constants/copy.ts";
  import { ButtonType, ButtonVariant } from "#lib/constants/ui.ts";
  import type { IepPeriodsState } from "#lib/stores/iep-report-periods.svelte.ts";

  let { state, ongenerated }: { state: IepPeriodsState; ongenerated: (reportId: string) => void } = $props();
</script>

<Dialog id="iep-generate-anyway" title={IepIncompleteText.TITLE} open={state.anyway !== null} onclose={() => state.closeAnyway()}>
  <form
    id="iep-generate-anyway-fields"
    class="fields"
    onsubmit={async (event) => {
      event.preventDefault();
      const report = await state.generateAnyway();
      if (report) ongenerated(report.id);
    }}
  >
    <p class="message">{IepIncompleteText.MESSAGE}</p>
    <Textarea id="iep-anyway-reason" label={IepIncompleteText.REASON_LABEL} maxlength={state.maxReason} value={state.reason} error={state.reasonError} oninput={(value) => state.setReason(value)} />
  </form>
  {#snippet footer()}
    <Button label={IepReportFormText.CLOSE} variant={ButtonVariant.GHOST} onclick={() => state.closeAnyway()} />
    <Button label={IepIncompleteText.CONFIRM} type={ButtonType.SUBMIT} form="iep-generate-anyway-fields" loading={state.saving !== null} disabled={!state.canGoOn} />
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
