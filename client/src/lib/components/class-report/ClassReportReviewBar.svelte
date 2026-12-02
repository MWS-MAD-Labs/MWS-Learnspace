<script lang="ts">
    import ReportNotReadyDialog from "./ReportNotReadyDialog.svelte";
  import ReviewBar from "#lib/components/review/ReviewBar.svelte";
      import { ReportReviewText, STATUS_LABEL } from "#lib/constants/class-report.ts";
  import type { ClassReportReviewState } from "#lib/stores/class-report-review.svelte.ts";
  import { classMonthlyReportStudentRoute } from "#lib/constants/routes.ts";
  import { statusTone } from "#lib/utils/class-report.ts";

  // Where the monthly report of the class stands and what the person may decide, at the top of the page, in the bar every reviewed report uses. Send to
  // Coordinator is at the right of the row of tabs, so the bar does not draw it. `onview` is the eye, for a page that has a sheet to look at; it opens the report as the family reads it.
  let { review, onview, studentRoute = classMonthlyReportStudentRoute }: { review: ClassReportReviewState; onview?: () => void; studentRoute?: (classId: string, studentId: string, key: string) => string } = $props();

  const labels = { region: ReportReviewText.REGION, view: ReportReviewText.VIEW, revise: ReportReviewText.REQUEST_REVISION, approve: ReportReviewText.APPROVE, send: ReportReviewText.SEND };
</script>

{#if review.report}
  <ReviewBar
    {labels}
    status={{ label: STATUS_LABEL[review.report.status], tone: statusTone(review.report.status) }}
    {onview}
    canReview={review.report.can_review}
    saving={review.saving}
    onapprove={() => review.approve()}
    onrevise={() => review.openRevision()}
    sendHosted
  />
  <ReportNotReadyDialog rows={review.notReady} classId={review.classId} month={review.month} {studentRoute} onclose={() => review.closeNotReady()} />
{/if}
