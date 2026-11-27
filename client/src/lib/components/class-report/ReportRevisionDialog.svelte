<script lang="ts">
  import { Button, Dialog, Textarea } from "#lib/components/ui/index.ts";
  import { ReportReviewText } from "#lib/constants/class-report.ts";
  import { ButtonType, ButtonVariant } from "#lib/constants/ui.ts";
  import type { ClassReportReviewState } from "#lib/stores/class-report-review.svelte.ts";

  // The reason a report is sent back: written by the reviewer, and the first thing the homeroom teacher reads.
  let { review }: { review: ClassReportReviewState } = $props();
</script>

<Dialog id="report-revision" title={ReportReviewText.REVISION_TITLE} open={review.asking} onclose={() => review.closeRevision()}>
  <form
    id="report-revision-fields"
    class="fields"
    onsubmit={(event) => {
      event.preventDefault();
      void review.requestRevision();
    }}
  >
    <Textarea id="report-comment" label={ReportReviewText.COMMENT_LABEL} required maxlength={review.maxComment} value={review.comment} oninput={(value) => review.setComment(value)} />
    {#if review.refusal}<p class="refusal" role="alert">{review.refusal}</p>{/if}
  </form>
  {#snippet footer()}
    <Button label={ReportReviewText.CLOSE} variant={ButtonVariant.GHOST} onclick={() => review.closeRevision()} />
    <Button label={ReportReviewText.CONFIRM_REVISION} type={ButtonType.SUBMIT} form="report-revision-fields" loading={review.saving} disabled={!review.canRequestRevision} />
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
