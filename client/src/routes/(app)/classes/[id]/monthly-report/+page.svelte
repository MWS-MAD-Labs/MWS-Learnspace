<script lang="ts">
  import NarrativeReturnDialog from "#lib/components/class-narrative/NarrativeReturnDialog.svelte";
  import { untrack } from "svelte";
  import { goto } from "$app/navigation";
  import { page } from "$app/state";
  import MonthlyReportControls from "#lib/components/class-report/MonthlyReportControls.svelte";
  import MonthlyStudentsTable from "#lib/components/class-report/MonthlyStudentsTable.svelte";
  import NarrativeReviewPanel from "#lib/components/class-narrative/NarrativeReviewPanel.svelte";
  import ReportNotReadyDialog from "#lib/components/class-report/ReportNotReadyDialog.svelte";
  import ReportRevisionDialog from "#lib/components/class-report/ReportRevisionDialog.svelte";
  import { EmptyState, ErrorState, InlineLoader, SplitPane } from "#lib/components/ui/index.ts";
  import { LoadStatus } from "#lib/constants/academic.ts";
  import { ClassReportText, MonthlyPageText } from "#lib/constants/class-report.ts";
  import { ClassText } from "#lib/constants/copy.ts";
  import { classMonthlyReportGuardianRoute, classMonthlyReportRoute, classMonthlyReportStudentRoute } from "#lib/constants/routes.ts";
  import { ClassReportReviewState } from "#lib/stores/class-report-review.svelte.ts";
  import { ClassNarrativeState } from "#lib/stores/class-narrative.svelte.ts";
  import { ClassReportState } from "#lib/stores/class-report.svelte.ts";
  import { schoolYear } from "#lib/stores/school-year.svelte.ts";
  import { monthSteps, sendNowAction } from "#lib/utils/class-monthly-page.ts";
  import { readMonth, shiftMonth } from "#lib/utils/class-report.ts";

  // The monthly report of a class: the month and what may be done with it on top, every student with the narrative and their photos on the left, and beside
  // them the review of the narrative, with the delivery to the guardians once it is approved.
  const classId = $derived(page.params.id ?? "");
  const month = $derived(readMonth(page.url.searchParams.get("month")));
  const review = new ClassReportReviewState();
  const report = $derived(new ClassReportState(classId, month));
  const steps = $derived(monthSteps(month, schoolYear.months, readMonth(null)));
  const overview = $derived(report.overview);
  const firstStudent = $derived(overview?.students[0]?.id ?? null);
  const narrative = $derived(new ClassNarrativeState(classId, month));
  const sendNow = $derived(overview ? sendNowAction(review.report?.delivery?.can_send === true, overview, () => void review.sendNow(), review.saving) : null);

  $effect(() => {
    const current = report;
    // What the report says changes when it is sent or sent back.
    void review.changes;
    untrack(() => void current.load());
  });
  $effect(() => {
    void review.point(classId, month);
  });
  $effect(() => {
    void schoolYear.load();
  });
  $effect(() => {
    const current = narrative;
    void review.changes;
    untrack(() => void current.load());
  });
</script>

{#if report.status === LoadStatus.OK && overview && report.report}
  <div class="monthly">
    <MonthlyReportControls
      {month}
      canPrevious={steps.canPrevious}
      canNext={steps.canNext}
      onmonth={(step) => goto(classMonthlyReportRoute(classId, shiftMonth(month, step)), { replaceState: true })}
      {review}
      guardianHref={firstStudent ? classMonthlyReportGuardianRoute(classId, firstStudent, month) : null}
      {sendNow}
      onreturn={narrative.narrative?.can_return ? () => narrative.openReturn() : null}
      returning={narrative.working}
    />
    <NarrativeReturnDialog state={narrative} />
    <SplitPane panelLabel={MonthlyPageText.REPORT_PANEL}>
      <div class="main">
        <MonthlyStudentsTable {classId} {overview} narrativeStatus={narrative.narrative?.status} />
      </div>
      {#snippet panel()}
        <div class="side">
          {#if narrative.narrative}<NarrativeReviewPanel state={narrative} {review} />{/if}
        </div>
      {/snippet}
    </SplitPane>
  </div>
{:else if report.status === LoadStatus.FORBIDDEN}
  <EmptyState title={ClassText.FORBIDDEN_TITLE} message={ClassText.FORBIDDEN_MESSAGE} />
{:else if report.status === LoadStatus.NOT_FOUND}
  <EmptyState title={ClassText.NOT_FOUND_TITLE} message={ClassText.NOT_FOUND_MESSAGE} />
{:else if report.status === LoadStatus.UNAVAILABLE}
  <ErrorState title={ClassReportText.FAILED} onretry={() => report.load()} />
{:else}
  <InlineLoader label={ClassReportText.LOADING} />
{/if}

<ReportRevisionDialog {review} />
{#if review.report}
  <ReportNotReadyDialog rows={review.notReady} classId={review.classId} month={review.month} studentRoute={classMonthlyReportStudentRoute} onclose={() => review.closeNotReady()} />
{/if}

<style lang="scss">
  .monthly,
  .main,
  .side {
    display: flex;
    flex-direction: column;
    gap: var(--space-4);
  }

  .monthly {
    gap: var(--space-6);
  }
</style>
