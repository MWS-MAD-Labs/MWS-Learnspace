<script lang="ts">
  import { PeriodKind } from "#lib/constants/class-report.ts";
  import { untrack } from "svelte";
  import { goto } from "$app/navigation";
  import { page } from "$app/state";
  import ClassReportReviewBar from "#lib/components/class-report/ClassReportReviewBar.svelte";
  import IepMonthPanel from "#lib/components/iep/IepMonthPanel.svelte";
  import MidStudentDocument from "#lib/components/class-report/MidStudentDocument.svelte";
  import ReportRevisionDialog from "#lib/components/class-report/ReportRevisionDialog.svelte";
  import ReportShell from "#lib/components/class-report/ReportShell.svelte";
  import { EmptyState, ErrorState, InlineLoader } from "#lib/components/ui/index.ts";
  import { LoadStatus } from "#lib/constants/academic.ts";
  import { MidReportText, ReportReviewText } from "#lib/constants/class-report.ts";
  import { ClassText } from "#lib/constants/copy.ts";
  import { classMidReportGuardianRoute, classMidReportSheetRoute, classMidReportStudentRoute } from "#lib/constants/routes.ts";
  import { schoolToday } from "#lib/stores/attendance-day.svelte.ts";
  import { ClassReportReviewState } from "#lib/stores/class-report-review.svelte.ts";
  import { MidDocumentState } from "#lib/stores/mid-document.svelte.ts";
  import { periodReviewDriver } from "#lib/stores/mid-report-driver.ts";
  import { MidReportState } from "#lib/stores/mid-report.svelte.ts";
  import { useTabBar } from "#lib/stores/tab-bar-context.ts";
  import { isLocked } from "#lib/utils/class-report.ts";
  import { midRailRows, midStudentsDone } from "#lib/utils/mid-report.ts";

  // Which of the two reports of a semester the page is of.
  let { kind }: { kind: PeriodKind } = $props();

  const classId = $derived(page.params.id ?? "");
  const studentId = $derived(page.params.studentId ?? "");
  const asked = $derived(page.url.searchParams.get("semester"));
  // Which semester the document is of: the one in the address, else the one that is going on.
  const semesters = $derived(new MidReportState(classId, schoolToday(), kind));
  const semesterId = $derived(semesters.semesterId);
  // The review of the semester: its bar is at the top, and Send to Coordinator goes to the row of tabs of the class.
  // svelte-ignore state_referenced_locally
  const review = new ClassReportReviewState(periodReviewDriver(kind));
  const tabBar = useTabBar();
  const document = $derived(semesterId ? new MidDocumentState(classId, semesterId, studentId, kind) : null);

  $effect(() => {
    const current = semesters;
    const wanted = asked;
    void review.changes;
    untrack(() => void current.load(wanted));
  });
  $effect(() => {
    if (semesterId) void review.point(classId, semesterId);
  });
  $effect(() => {
    tabBar?.claim("mid-report", review.sendAction);
    return () => tabBar?.release("mid-report");
  });
  $effect(() => {
    const current = document;
    void review.changes;
    if (current) untrack(() => void current.load());
  });
</script>

{#snippet side()}
  <IepMonthPanel title={MidReportText.SEMESTERS} split={false} rows={midRailRows(semesters.semesters, semesterId, document?.report?.status ?? null, document?.overview ? midStudentsDone(document.overview) : undefined, kind)} selected={semesterId} onselect={(next) => goto(classMidReportStudentRoute(classId, studentId, next, kind), { replaceState: true })} />
{/snippet}

{#if document && document.status === LoadStatus.OK && document.student && document.report}
  <header class="head">
    <h2>{document.student.student.full_name}</h2>
    <span class="state">{document.student.semester.name}</span>
  </header>
  {#if isLocked(document.report.status)}<p class="locked" role="note">{ReportReviewText.LOCKED}</p>{/if}
  <ReportShell {side}>
    <ClassReportReviewBar {review} studentRoute={(id, student, semester) => classMidReportStudentRoute(id, student, semester, kind)} onview={() => goto(classMidReportSheetRoute(classId, studentId, semesterId, kind))} onguardian={() => goto(classMidReportGuardianRoute(classId, studentId, semesterId, kind))} />
    <MidStudentDocument {document} {review} />
  </ReportShell>
{:else if semesters.status === LoadStatus.OK && semesterId === ""}
  <EmptyState title={kind === PeriodKind.SEMESTER ? MidReportText.NO_SEMESTER_FULL : MidReportText.NO_SEMESTER} />
{:else if document && (document.status === LoadStatus.FORBIDDEN || document.status === LoadStatus.NOT_FOUND)}
  <EmptyState title={ClassText.NOT_FOUND_TITLE} message={ClassText.NOT_FOUND_MESSAGE} />
{:else if document && document.status === LoadStatus.UNAVAILABLE}
  <ErrorState title={MidReportText.FAILED} onretry={() => document.load()} />
{:else}
  <InlineLoader label={MidReportText.LOADING} />
{/if}

<ReportRevisionDialog {review} />

<style lang="scss">
  .head {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--space-3);
    margin-block-end: var(--space-4);
  }

  h2 {
    margin: 0;
    font-size: var(--text-lg);
  }

  .state {
    color: var(--color-text-muted);
    font-size: var(--text-sm);
  }

  .locked {
    margin: 0 0 var(--space-4);
    color: var(--color-text-muted);
    font-size: var(--text-sm);
  }
</style>
