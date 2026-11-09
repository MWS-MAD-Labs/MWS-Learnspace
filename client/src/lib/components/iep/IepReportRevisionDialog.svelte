<script lang="ts">
  import { Button, Dialog, Textarea } from "#lib/components/ui/index.ts";
  import { IepReportFormText } from "#lib/constants/copy.ts";
  import { ButtonType, ButtonVariant } from "#lib/constants/ui.ts";
  import type { IepReportState } from "#lib/stores/iep-report.svelte.ts";

  let { state }: { state: IepReportState } = $props();
</script>

<Dialog id="iep-report-revision" title={IepReportFormText.REVISION_TITLE} open={state.asking} onclose={() => state.closeRevision()}>
  <form
    id="iep-report-revision-fields"
    class="fields"
    onsubmit={(event) => {
      event.preventDefault();
      state.requestRevision();
    }}
  >
    <Textarea id="iep-report-comment" label={IepReportFormText.COMMENT_LABEL} maxlength={state.maxComment} value={state.comment} error={state.commentError} oninput={(value) => state.setComment(value)} />
    {#if state.refusal}
      <p class="refusal" role="alert">{state.refusal}</p>
    {/if}
  </form>
  {#snippet footer()}
    <Button label={IepReportFormText.CLOSE} variant={ButtonVariant.GHOST} onclick={() => state.closeRevision()} />
    <Button label={IepReportFormText.REVISION_CONFIRM} type={ButtonType.SUBMIT} form="iep-report-revision-fields" loading={state.saving} disabled={!state.canRequestRevision} />
  {/snippet}
</Dialog>

<style lang="scss">
  .fields {
    display: flex;
    flex-direction: column;
    gap: var(--space-4);
  }

  .refusal {
    margin: 0;
    color: var(--color-danger);
    font-size: var(--text-sm);
  }
</style>
