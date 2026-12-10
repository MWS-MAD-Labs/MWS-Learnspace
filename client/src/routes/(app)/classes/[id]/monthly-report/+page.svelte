<script lang="ts">
  import { untrack } from "svelte";
  import { goto } from "$app/navigation";
  import { page } from "$app/state";
  import ClassDeliverySection from "#lib/components/class-report/ClassDeliverySection.svelte";
  import MonthlyPhotosCard from "#lib/components/class-report/MonthlyPhotosCard.svelte";
  import MonthlyPreviewCard from "#lib/components/class-report/MonthlyPreviewCard.svelte";
  import MonthlyReportControls from "#lib/components/class-report/MonthlyReportControls.svelte";
  import MonthlyStudentsTable from "#lib/components/class-report/MonthlyStudentsTable.svelte";
  import MonthlySubjectsTable from "#lib/components/class-report/MonthlySubjectsTable.svelte";
  import ReportLevelTrend from "#lib/components/class-report/ReportLevelTrend.svelte";
  import ReportNotReadyDialog from "#lib/components/class-report/ReportNotReadyDialog.svelte";
  import ReportRevisionDialog from "#lib/components/class-report/ReportRevisionDialog.svelte";
  import { EmptyState, ErrorState, InlineLoader, Panel, SplitPane } from "#lib/components/ui/index.ts";
  import { LoadStatus } from "#lib/constants/academic.ts";
  import { ClassReportText, MonthlyPageText, ReportReviewText } from "#lib/constants/class-report.ts";
  import { ClassText } from "#lib/constants/copy.ts";
  import { classMonthlyReportGuardianRoute, classMonthlyReportRoute, classMonthlyReportStudentRoute } from "#lib/constants/routes.ts";
  import { PanelHeading } from "#lib/constants/ui.ts";
  import { ClassReportReviewState } from "#lib/stores/class-report-review.svelte.ts";
  import { ClassReportState } from "#lib/stores/class-report.svelte.ts";
  import { schoolYear } from "#lib/stores/school-year.svelte.ts";
  import { monthMeta, monthSteps, photoStudents, subjectRows } from "#lib/utils/class-monthly-page.ts";
  import { readMonth, shiftMonth } from "#lib/utils/class-report.ts";
  import { monthlyPhotosTodo } from "#lib/utils/photos-todo.ts";
  import { monthlyCards } from "#lib/utils/subject-cards.ts";

  // The monthly report of a class: the month and what may be done with it on top, every student and every subject on the left, and beside them how the report
  // reads, how it goes to the guardians, and the photos still to add.
  const classId = $derived(page.params.id ?? "");
  const month = $derived(readMonth(page.url.searchParams.get("month")));
  const review = new ClassReportReviewState();
  const report = $derived(new ClassReportState(classId, month));
  const steps = $derived(monthSteps(month, schoolYear.months, readMonth(null)));
  const overview = $derived(report.overview);
  const firstStudent = $derived(overview?.students[0]?.id ?? null);
  const photos = $derived(overview ? monthlyPhotosTodo(overview) : []);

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
</script>

{#if report.status === LoadStatus.OK && overview && report.report}
  <div class="monthly">
    <MonthlyReportControls
      {month}
      canPrevious={steps.canPrevious}
      canNext={steps.canNext}
      onmonth={(step) => goto(classMonthlyReportRoute(classId, shiftMonth(month, step)), { replaceState: true })}
      meta={monthMeta(overview, report.report.delivery)}
      {review}
      guardianHref={firstStudent ? classMonthlyReportGuardianRoute(classId, firstStudent, month) : null}
    />
    <SplitPane panelLabel={MonthlyPageText.REPORT_PANEL}>
      <div class="main">
        <MonthlyStudentsTable {classId} {overview} />
        <MonthlySubjectsTable rows={subjectRows(monthlyCards(report.report.subjects, overview, classId), ClassReportText.HOMEROOM)} />
        <Panel title={MonthlyPageText.TREND} heading={PanelHeading.SECTION}>
          <ReportLevelTrend {classId} />
        </Panel>
      </div>
      {#snippet panel()}
        <div class="side">
          {#if firstStudent}<MonthlyPreviewCard {classId} {month} studentId={firstStudent} />{/if}
          {#if review.report}
            <Panel title={ReportReviewText.DELIVERY} heading={PanelHeading.SECTION}>
              <ClassDeliverySection {review} id="report-delivery" />
            </Panel>
          {/if}
          {#if photos.length > 0}<MonthlyPhotosCard photos={photoStudents(photos, classId, month)} />{/if}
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
