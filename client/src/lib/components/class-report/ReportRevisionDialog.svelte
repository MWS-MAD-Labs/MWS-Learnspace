<script lang="ts">
  import RevisionDialog from "#lib/components/review/RevisionDialog.svelte";
  import { ReportReviewText } from "#lib/constants/class-report.ts";
  import type { ClassReportReviewState } from "#lib/stores/class-report-review.svelte.ts";

  // The reason a monthly report of a class is sent back, in the dialog every reviewed report uses.
  let { review }: { review: ClassReportReviewState } = $props();
</script>

<RevisionDialog
  id="report-revision"
  title={ReportReviewText.REVISION_TITLE}
  commentLabel={ReportReviewText.COMMENT_LABEL}
  closeLabel={ReportReviewText.CLOSE}
  confirmLabel={ReportReviewText.CONFIRM_REVISION}
  open={review.asking}
  comment={review.comment}
  maxLength={review.maxComment}
  refusal={review.refusal}
  saving={review.saving}
  canSubmit={review.canRequestRevision}
  oncomment={(value) => review.setComment(value)}
  onsubmit={() => void review.requestRevision()}
  onclose={() => review.closeRevision()}
/>
