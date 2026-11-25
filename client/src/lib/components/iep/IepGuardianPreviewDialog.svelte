<script lang="ts">
  import GuardianReportView from "#lib/components/guardian/GuardianReportView.svelte";
  import { Button, Dialog, ErrorState, InlineLoader } from "#lib/components/ui/index.ts";
  import { IepDeliveryText, IepFormText } from "#lib/constants/copy.ts";
  import { ButtonVariant } from "#lib/constants/ui.ts";
  import type { IepReportState } from "#lib/stores/iep-report.svelte.ts";

  // The report the way guardians read it, looked at before it goes: the same copy that is made when it is published.
  let { state }: { state: IepReportState } = $props();
  const shown = $derived(
    state.preview
      ? { id: state.reportId, student: state.preview.student, report_type: state.preview.report_type, period_start: state.preview.period_start, period_end: state.preview.period_end, published_at: state.preview.published_at, acknowledged_at: null, is_current: true, report: state.preview }
      : null,
  );
</script>

<Dialog id="iep-guardian-preview" title={IepDeliveryText.PREVIEW} open={state.previewing} onclose={() => state.closePreview()}>
  <p class="note">{IepDeliveryText.PREVIEW_NOTE}</p>
  {#if shown}
    <GuardianReportView report={shown} preview />
  {:else if state.previewFailed}
    <ErrorState title={IepDeliveryText.PREVIEW_FAILED} onretry={() => state.openPreview()} />
  {:else}
    <InlineLoader label={IepDeliveryText.PREVIEW} />
  {/if}
  {#snippet footer()}
    <Button label={IepFormText.CLOSE} variant={ButtonVariant.GHOST} onclick={() => state.closePreview()} />
  {/snippet}
</Dialog>

<style lang="scss">
  .note {
    margin: 0 0 var(--space-3);
    color: var(--color-text-muted);
    font-size: var(--text-sm);
  }
</style>
