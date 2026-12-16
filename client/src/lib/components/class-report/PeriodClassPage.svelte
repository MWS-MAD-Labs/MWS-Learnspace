<script lang="ts">
  import NarrativeReturnDialog from "#lib/components/class-narrative/NarrativeReturnDialog.svelte";
  import ClassNarrativeView from "#lib/components/class-narrative/ClassNarrativeView.svelte";
  import { keepView, narrativeStanding, reportViewOf } from "#lib/utils/report-view.ts";
  import { untrack } from "svelte";
  import { goto } from "$app/navigation";
  import { page } from "$app/state";
  import PeriodReportControls from "#lib/components/class-report/PeriodReportControls.svelte";
  import PeriodStudentsTable from "#lib/components/class-report/PeriodStudentsTable.svelte";
  import NarrativeReviewPanel from "#lib/components/class-narrative/NarrativeReviewPanel.svelte";
  import ReportNotReadyDialog from "#lib/components/class-report/ReportNotReadyDialog.svelte";
  import ReportRevisionDialog from "#lib/components/class-report/ReportRevisionDialog.svelte";
  import { EmptyState, ErrorState, InlineLoader, SplitPane } from "#lib/components/ui/index.ts";
  import { LoadStatus } from "#lib/constants/academic.ts";
  import { NarrativeKind } from "#lib/constants/class-narrative.ts";
  import { MidReportText, MonthlyPageText, PERIOD_KIND_CONFIG, ReportView, type PeriodKind } from "#lib/constants/class-report.ts";
  import { ClassText } from "#lib/constants/copy.ts";
  import { classMidReportGuardianRoute, classMidReportRoute, classMidReportStudentRoute, withReportView } from "#lib/constants/routes.ts";
  import { ClassNarrativeState } from "#lib/stores/class-narrative.svelte.ts";
  import { schoolToday } from "#lib/stores/attendance-day.svelte.ts";
  import { ClassReportReviewState } from "#lib/stores/class-report-review.svelte.ts";
  import { periodReviewDriver } from "#lib/stores/mid-report-driver.ts";
  import { MidReportState } from "#lib/stores/mid-report.svelte.ts";
  import { periodSendNowAction } from "#lib/utils/class-period-page.ts";

  let { kind }: { kind: PeriodKind } = $props();
  const classId = $derived(page.params.id ?? "");
  const asked = $derived(page.url.searchParams.get("semester"));
  const report = $derived(new MidReportState(classId, schoolToday(), kind));
  // svelte-ignore state_referenced_locally
  const review = new ClassReportReviewState(periodReviewDriver(kind));
  const narrative = $derived(report.semesterId ? new ClassNarrativeState(classId, report.semesterId, kind as unknown as NarrativeKind) : null);
  const index = $derived(report.semesters.findIndex((semester) => semester.id === report.semesterId));
  const firstStudent = $derived(report.overview?.students[0]?.id ?? null);
  // Narrative or Report: the one asked for, else the narrative until it is approved.
  const askedView = $derived(page.url.searchParams.get("view"));
  const view = $derived(reportViewOf(askedView, narrative?.narrative?.status));
  const viewKnown = $derived(askedView !== null || (narrative !== null && narrative.status !== LoadStatus.LOADING));
  const showView = (value: ReportView) => void goto(withReportView(classMidReportRoute(classId, report.semesterId, kind), value), { replaceState: true });
  const sendNow = $derived(report.overview && report.report ? periodSendNowAction(review.report?.delivery?.can_send === true, report.overview, report.overview.events, () => void review.sendNow(), review.saving) : null);

  $effect(() => {
    const current = report;
    void review.changes;
    untrack(() => void current.load(asked));
  });
  $effect(() => {
    if (report.semesterId) void review.point(classId, report.semesterId);
  });
  $effect(() => {
    const current = narrative;
    if (current) {
      void review.changes;
      untrack(() => void current.load());
    }
  });
  const step = (amount: -1 | 1) => {
    const next = report.semesters[index + amount];
    if (next) void goto(keepView(classMidReportRoute(classId, next.id, kind), askedView, view), { replaceState: true });
  };
</script>

{#if report.status === LoadStatus.OK && report.semesters.length === 0}
  <EmptyState title={kind === "SEMESTER" ? MidReportText.NO_SEMESTER_FULL : MidReportText.NO_SEMESTER} />
{:else if report.status === LoadStatus.OK && report.report && report.overview && narrative && viewKnown}
  <div class="period">
    <PeriodReportControls kind={PERIOD_KIND_CONFIG[kind].title} semesterName={report.report.semester.name} canPrevious={index > 0} canNext={index >= 0 && index < report.semesters.length - 1} onsemester={step} {review} guardianHref={firstStudent ? classMidReportGuardianRoute(classId, firstStudent, report.semesterId, kind) : null} {sendNow} onreturn={narrative.narrative?.can_return ? () => narrative.openReturn() : null} returning={narrative.working} {view} onview={showView} standing={narrativeStanding(narrative.narrative)} />
    <NarrativeReturnDialog state={narrative} />
    {#if view === ReportView.NARRATIVE}
      <ClassNarrativeView state={narrative} {classId} kind={kind as unknown as NarrativeKind} key={report.semesterId} periodLabel={report.report.semester.name} />
    {:else}
    <SplitPane panelLabel={MonthlyPageText.REPORT_PANEL}>
      <div class="main"><PeriodStudentsTable {classId} semesterId={report.semesterId} {kind} overview={report.overview} narrativeStatus={narrative.narrative?.status} events={report.overview.events} /></div>
      {#snippet panel()}<div class="side"><NarrativeReviewPanel state={narrative} {review} /></div>{/snippet}
    </SplitPane>
    {/if}
  </div>
{:else if report.status === LoadStatus.FORBIDDEN || report.status === LoadStatus.NOT_FOUND}
  <EmptyState title={ClassText.FORBIDDEN_TITLE} message={ClassText.FORBIDDEN_MESSAGE} />
{:else if report.status === LoadStatus.UNAVAILABLE}
  <ErrorState title={MidReportText.FAILED} onretry={() => report.load(asked)} />
{:else}<InlineLoader label={MidReportText.LOADING} />{/if}

<ReportRevisionDialog {review} />
{#if review.report}<ReportNotReadyDialog rows={review.notReady} classId={review.classId} month={review.month} studentRoute={(id, student, semester) => classMidReportStudentRoute(id, student, semester, kind)} onclose={() => review.closeNotReady()} />{/if}

<style lang="scss">
  .period, .main, .side { display: flex; flex-direction: column; gap: var(--space-4); }
  .period { gap: var(--space-6); }
</style>
