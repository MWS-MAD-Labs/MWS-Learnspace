<script lang="ts">
  import NarrativeReturnDialog from "#lib/components/class-narrative/NarrativeReturnDialog.svelte";
  import ClassNarrativeView from "#lib/components/class-narrative/ClassNarrativeView.svelte";
  import { NarrativeKind } from "#lib/constants/class-narrative.ts";
  import { keepView, reportViewOf, narrativeStanding } from "#lib/utils/report-view.ts";
  import { untrack } from "svelte";
  import { goto } from "$app/navigation";
  import { page } from "$app/state";
  import MonthlyReportControls from "#lib/components/class-report/MonthlyReportControls.svelte";
  import MonthlyStudentsTable from "#lib/components/class-report/MonthlyStudentsTable.svelte";
  import NarrativeReviewPanel from "#lib/components/class-narrative/NarrativeReviewPanel.svelte";
  import { EmptyState, ErrorState, InlineLoader, SplitPane } from "#lib/components/ui/index.ts";
  import { LoadStatus } from "#lib/constants/academic.ts";
  import { ClassReportText, MonthlyPageText, ReportView } from "#lib/constants/class-report.ts";
  import { ClassText } from "#lib/constants/copy.ts";
  import { classMonthlyReportGuardianRoute, classMonthlyReportRoute, withReportView } from "#lib/constants/routes.ts";
  import { ClassReportReviewState } from "#lib/stores/class-report-review.svelte.ts";
  import { ClassNarrativeState } from "#lib/stores/class-narrative.svelte.ts";
  import { ClassReportState } from "#lib/stores/class-report.svelte.ts";
  import { schoolYear } from "#lib/stores/school-year.svelte.ts";
  import { monthSteps, sendNowAction } from "#lib/utils/class-monthly-page.ts";
  import { readMonth } from "#lib/utils/class-report.ts";
  import { monthlyMonth, stepMonthly } from "#lib/utils/school-date.ts";

  // The monthly report of a class: the month and what may be done with it on top, every student with the narrative and their photos on the left, and beside
  // them the review of the narrative, with the delivery to the guardians once it is approved.
  const classId = $derived(page.params.id ?? "");
  // A month of a Mid Semester or Semester report has no monthly one: the last monthly month before it opens instead.
  // Do not issue a report request until the school calendar is known. Otherwise a period month can briefly be treated as a monthly one.
  const requestedMonth = $derived(readMonth(page.url.searchParams.get("month")));
  const month = $derived(schoolYear.loaded ? monthlyMonth(requestedMonth, schoolYear.periodMonths) : "");
  const review = new ClassReportReviewState();
  const report = $derived(new ClassReportState(classId, month));
  const steps = $derived(monthSteps(month, schoolYear.months, monthlyMonth(readMonth(null), schoolYear.periodMonths)));
  const overview = $derived(report.overview);
  const firstStudent = $derived(overview?.students[0]?.id ?? null);
  const narrative = $derived(new ClassNarrativeState(classId, month));
  // Narrative or Report: the one asked for, else the narrative until it is approved. Without asking, the page waits for the narrative to know which.
  const asked = $derived(page.url.searchParams.get("view"));
  const view = $derived(reportViewOf(asked, narrative.narrative?.status));
  const viewKnown = $derived(asked !== null || narrative.status !== LoadStatus.LOADING);
  const showView = (value: ReportView) => void goto(withReportView(classMonthlyReportRoute(classId, month), value), { replaceState: true });
  const sendNow = $derived(overview ? sendNowAction(review.report?.delivery?.can_send === true, overview, () => void review.sendNow(), review.saving) : null);

  $effect(() => {
    const current = report;
    // What the report says changes when it is sent or sent back.
    void review.changes;
    if (schoolYear.loaded) untrack(() => void current.load());
  });
  $effect(() => {
    if (schoolYear.loaded) void review.point(classId, month);
  });
  $effect(() => {
    if (!schoolYear.loaded || !month || requestedMonth === month) return;
    const params = new URLSearchParams(page.url.searchParams.toString());
    params.set("month", month);
    void goto(`${page.url.pathname}?${params.toString()}`, { replaceState: true });
  });
  $effect(() => {
    void schoolYear.load();
  });
  $effect(() => {
    const current = narrative;
    void review.changes;
    if (schoolYear.loaded) untrack(() => void current.load());
  });
</script>

{#if report.status === LoadStatus.OK && overview && report.report && viewKnown}
  <div class="monthly">
    <MonthlyReportControls
      {month}
      canPrevious={steps.canPrevious}
      canNext={steps.canNext}
      onmonth={(step) => goto(keepView(classMonthlyReportRoute(classId, stepMonthly(month, step, schoolYear.periodMonths)), asked, view), { replaceState: true })}
      {review}
      guardianHref={firstStudent ? classMonthlyReportGuardianRoute(classId, firstStudent, month) : null}
      {sendNow}
      onreturn={narrative.narrative?.can_return ? () => narrative.openReturn() : null}
      returning={narrative.working}
      {view}
      onview={showView}
      standing={narrativeStanding(narrative.narrative)}
    />
    <NarrativeReturnDialog state={narrative} />
    {#if view === ReportView.NARRATIVE}
      <ClassNarrativeView state={narrative} {classId} kind={NarrativeKind.MONTHLY} key={month} />
    {:else}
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
    {/if}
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
