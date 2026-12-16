<script lang="ts">
  import { untrack } from "svelte";
  import { goto } from "$app/navigation";
  import { page } from "$app/state";
  import { ChevronLeft, ChevronRight, MessageSquarePlus } from "@lucide/svelte";
  import NarrativePhotoRevisionDialog from "#lib/components/class-narrative/NarrativePhotoRevisionDialog.svelte";
  import { ButtonVariant } from "#lib/constants/ui.ts";
  import { photoPointOf } from "#lib/utils/class-narrative.ts";
  import NarrativeReviewPanel from "#lib/components/class-narrative/NarrativeReviewPanel.svelte";
  import NarrativeSectionList from "#lib/components/class-narrative/NarrativeSectionList.svelte";
  import IepMonthPanel from "#lib/components/iep/IepMonthPanel.svelte";
  import MidStudentDocument from "#lib/components/class-report/MidStudentDocument.svelte";
  import ReportRevisionDialog from "#lib/components/class-report/ReportRevisionDialog.svelte";
  import ReportShell from "#lib/components/class-report/ReportShell.svelte";
  import { Badge, EmptyState, ErrorState, IconButton, InlineLoader, Select, SplitPane } from "#lib/components/ui/index.ts";
  import { LoadStatus } from "#lib/constants/academic.ts";
  import { ClassNarrativeText, NarrativeKind } from "#lib/constants/class-narrative.ts";
  import { PeriodKind } from "#lib/constants/class-report.ts";
  import { ClassReportText, MidReportText, ReportReviewText, StudentReportText } from "#lib/constants/class-report.ts";
  import { ClassText } from "#lib/constants/copy.ts";
  import { classMidReportGuardianRoute, classMidReportStudentRoute } from "#lib/constants/routes.ts";
  import { ClassNarrativeState } from "#lib/stores/class-narrative.svelte.ts";
  import { schoolToday } from "#lib/stores/attendance-day.svelte.ts";
  import { ClassReportReviewState } from "#lib/stores/class-report-review.svelte.ts";
  import { MidDocumentState } from "#lib/stores/mid-document.svelte.ts";
  import { periodReviewDriver } from "#lib/stores/mid-report-driver.ts";
  import { MidReportState } from "#lib/stores/mid-report.svelte.ts";
  import { useTabBar } from "#lib/stores/tab-bar-context.ts";
  import { narrativeBadge, studentNeighbours } from "#lib/utils/class-monthly-page.ts";
  import { midRailRows, midStudentsDone, recallStand } from "#lib/utils/mid-report.ts";
  import { periodStudentSections } from "#lib/utils/class-period-page.ts";

  let { kind }: { kind: PeriodKind } = $props();
  const classId = $derived(page.params.id ?? "");
  const studentId = $derived(page.params.studentId ?? "");
  const asked = $derived(page.url.searchParams.get("semester"));
  const semesters = $derived(new MidReportState(classId, schoolToday(), kind));
  const semesterId = $derived(semesters.semesterId);
  // The report kind is fixed by the route component (Mid or Semester).
  // svelte-ignore state_referenced_locally
  const review = new ClassReportReviewState(periodReviewDriver(kind));
  const tabBar = useTabBar();
  const document = $derived(semesterId ? new MidDocumentState(classId, semesterId, studentId, kind) : null);
  const narrative = $derived(semesterId ? new ClassNarrativeState(classId, semesterId, kind as unknown as NarrativeKind) : null);
  const sections = $derived(document?.student ? periodStudentSections(document.student) : []);
  const active = $derived(sections.some((row) => row.key === page.url.searchParams.get("section")) ? page.url.searchParams.get("section")! : sections[0]?.key ?? "");
  // A reviewer may write a point about the photos of the section open, kept with the other points of the revision.
  const photoPoint = $derived(photoPointOf(active, studentId));
  const badge = $derived(narrativeBadge(narrative?.narrative?.status));
  const neighbours = $derived(document?.overview ? studentNeighbours(document.overview.students, studentId) : { previous: null, next: null });
  const open = (section: string) => goto(classMidReportStudentRoute(classId, studentId, semesterId, kind, section), { replaceState: true });
  const openStudent = (id: string) => goto(classMidReportStudentRoute(classId, id, semesterId, kind, active), { replaceState: true });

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
    const current = document;
    if (current) {
      void review.changes;
      untrack(() => void current.load());
    }
  });
  $effect(() => {
    const current = narrative;
    if (current) {
      void review.changes;
      untrack(() => void current.load());
    }
  });
  $effect(() => {
    tabBar?.claim("mid-report", review.sendAction);
    return () => tabBar?.release("mid-report");
  });
  $effect(() => {
    if (!active) return;
    requestAnimationFrame(() => {
      const target = globalThis.document?.getElementById(active);
      if (target && typeof target.scrollIntoView === "function") target.scrollIntoView({ block: "start" });
    });
  });
</script>

{#snippet side()}
  <div class="semester-rail"><IepMonthPanel title={MidReportText.SEMESTERS} split={false} rows={midRailRows(semesters.semesters, semesterId, document?.report?.status ?? null, document?.overview ? midStudentsDone(document.overview) : undefined, kind, (id) => recallStand(classId, kind, id))} selected={semesterId} onselect={(next) => goto(classMidReportStudentRoute(classId, studentId, next, kind), { replaceState: true })} /></div>
{/snippet}

{#if document && document.status === LoadStatus.OK && document.student && document.report && narrative}
  <div class="student">
    <header class="head"><div class="who"><span class="period">{document.student.semester.name}</span><div class="student-name"><h2>{document.student.student.full_name}</h2><Badge label={badge.label} tone={badge.tone} /></div></div></header>
    <div class="guardian-row"><div class="student-nav" aria-label="Student navigation"><IconButton label={StudentReportText.PREVIOUS_STUDENT} icon={ChevronLeft} disabled={neighbours.previous === null} onclick={() => neighbours.previous && openStudent(neighbours.previous.id)} /><span class="student-position">{document.overview ? `${document.overview.students.findIndex((row) => row.id === studentId) + 1} / ${document.overview.students.length}` : ""}</span><IconButton label={StudentReportText.NEXT_STUDENT} icon={ChevronRight} disabled={neighbours.next === null} onclick={() => neighbours.next && openStudent(neighbours.next.id)} /></div><div class="row-actions">{#if narrative.canRevisePhotos && photoPoint}<IconButton label={ClassNarrativeText.REVISE_PHOTO} icon={MessageSquarePlus} variant={ButtonVariant.OUTLINE} onclick={() => photoPoint && narrative.openPhotoRevision(photoPoint)} />{/if}<a class="link-button" href={classMidReportGuardianRoute(classId, studentId, semesterId, kind)} title={ReportReviewText.VIEW_GUARDIAN}>{"Guardian View"}</a></div></div>
    <ReportShell side={kind === PeriodKind.SEMESTER ? side : undefined}>
      <SplitPane panelLabel={StudentReportText.REVIEW}>
        <div class="sheet">
          <div class="rail"><NarrativeSectionList {sections} {active} onpick={open} plain /></div>
          <div class="content">
            <div class="section-picker"><Select id="period-report-section" label={ClassReportText.SECTIONS} hideLabel options={sections.map((row) => ({ value: row.key, label: row.label }))} value={active} onchange={open} /></div>
            <MidStudentDocument {document} {review} active={active} />
          </div>
        </div>
        {#snippet panel()}<NarrativeReviewPanel state={narrative} {review} />{/snippet}
      </SplitPane>
    </ReportShell>
  </div>
{:else if semesters.status === LoadStatus.OK && semesterId === ""}
  <EmptyState title={kind === PeriodKind.SEMESTER ? MidReportText.NO_SEMESTER_FULL : MidReportText.NO_SEMESTER} />
{:else if document && (document.status === LoadStatus.FORBIDDEN || document.status === LoadStatus.NOT_FOUND)}
  <EmptyState title={ClassText.NOT_FOUND_TITLE} message={ClassText.NOT_FOUND_MESSAGE} />
{:else if document && document.status === LoadStatus.UNAVAILABLE}
  <ErrorState title={MidReportText.FAILED} onretry={() => document.load()} />
{:else}<InlineLoader label={MidReportText.LOADING} />{/if}
{#if narrative}<NarrativePhotoRevisionDialog state={narrative} />{/if}

<ReportRevisionDialog {review} />

<style lang="scss">
  .student { display: flex; flex-direction: column; gap: var(--space-6); }
  .head { display: flex; align-items: center; gap: var(--space-2); } .who { display: flex; flex-direction: column; gap: var(--space-1); } .period { color: var(--color-text-muted); font-size: var(--text-xs); }
  h2 { margin: 0; font-size: var(--text-xl); font-weight: 600; } .student-name { display: flex; flex-wrap: wrap; align-items: center; gap: var(--space-3); }
  .guardian-row { display: flex; align-items: center; flex-wrap: wrap; justify-content: flex-end; gap: var(--space-3); margin-top: calc(-1 * var(--space-4)); }
  .student-nav { display: inline-flex; align-items: center; gap: var(--space-1); } .student-position { min-width: 3.5rem; color: var(--color-text-muted); font-size: var(--text-xs); text-align: center; font-variant-numeric: tabular-nums; }
  .row-actions { display: inline-flex; align-items: center; gap: var(--space-2); }
  .link-button { @include button-base; @include button-outline; display: inline-flex; padding: 0 var(--space-4); text-decoration: none; }
  .sheet { display: flex; width: 100%; align-items: stretch; border: 1px solid var(--color-border-subtle); border-radius: var(--radius-lg); background: var(--color-surface-card); box-shadow: var(--shadow-xs); }
  .rail { flex: none; width: 15rem; padding: var(--space-3); border-right: 1px solid var(--color-border-subtle); } .content { flex: 1; width: 0; min-width: 0; padding: var(--space-5); } .section-picker { display: none; }
  @include below-desktop { .sheet { flex-direction: column; } .rail { display: none; } .section-picker { display: block; padding-bottom: var(--space-4); } }
</style>
