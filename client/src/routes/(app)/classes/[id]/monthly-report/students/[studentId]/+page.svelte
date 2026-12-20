<script lang="ts">
  import { untrack } from "svelte";
  import { goto } from "$app/navigation";
  import { page } from "$app/state";
  import { ChevronLeft, ChevronRight, MessageSquarePlus } from "@lucide/svelte";
  import NarrativePhotoRevisionDialog from "#lib/components/class-narrative/NarrativePhotoRevisionDialog.svelte";
  import { ClassNarrativeText } from "#lib/constants/class-narrative.ts";
  import { ButtonVariant } from "#lib/constants/ui.ts";
  import { photoPointOf } from "#lib/utils/class-narrative.ts";
  import NarrativeReviewPanel from "#lib/components/class-narrative/NarrativeReviewPanel.svelte";
  import NarrativeSectionList from "#lib/components/class-narrative/NarrativeSectionList.svelte";
  import ReportStudentDocument from "#lib/components/class-report/ReportStudentDocument.svelte";
  import { Badge, EmptyState, ErrorState, IconButton, InlineLoader, Select, SplitPane } from "#lib/components/ui/index.ts";
  import { LoadStatus } from "#lib/constants/academic.ts";
  import { ClassReportText, MonthlyPageText, ReportReviewText, StudentReportText } from "#lib/constants/class-report.ts";
  import { ClassText } from "#lib/constants/copy.ts";
  import { classMonthlyReportGuardianRoute, classMonthlyReportStudentRoute } from "#lib/constants/routes.ts";
  import { ClassNarrativeState } from "#lib/stores/class-narrative.svelte.ts";
  import { schoolYear } from "#lib/stores/school-year.svelte.ts";
  import { ReportDocumentState } from "#lib/stores/class-report-document.svelte.ts";
  import { ClassReportReviewState } from "#lib/stores/class-report-review.svelte.ts";
  import { narrativeBadge, studentNeighbours } from "#lib/utils/class-monthly-page.ts";
  import { monthLabel, readMonth, reportStudentSections } from "#lib/utils/class-report.ts";
  import { monthlyMonth } from "#lib/utils/school-date.ts";
  import { pickSection, sectionOptions } from "#lib/utils/class-narrative-sections.ts";

  // The report of one student for one month: identity and status, the family view, then the sections and narrative review.
  const classId = $derived(page.params.id ?? "");
  const studentId = $derived(page.params.studentId ?? "");
  // Monthly report months depend on the active school's calendar. Wait for it before resolving a period month.
  const requestedMonth = $derived(readMonth(page.url.searchParams.get("month")));
  const month = $derived(schoolYear.loaded ? monthlyMonth(requestedMonth, schoolYear.periodMonths) : "");
  const review = new ClassReportReviewState();
  const document = $derived(new ReportDocumentState(classId, month, studentId));
  const narrative = $derived(new ClassNarrativeState(classId, month));
  const sections = $derived(document.student ? reportStudentSections(document.student) : []);
  const active = $derived(pickSection(sections, page.url.searchParams.get("section")));
  // A reviewer may write a point about the highlight photos of the student, kept with the other points of the revision.
  const photoPoint = $derived(photoPointOf(active, studentId));
  const badge = $derived(narrativeBadge(narrative.narrative?.status));
  const neighbours = $derived(document.overview ? studentNeighbours(document.overview.students, studentId) : { previous: null, next: null });
  const open = (section: string) => goto(classMonthlyReportStudentRoute(classId, studentId, month, section), { replaceState: true });
  const openStudent = (id: string) => goto(classMonthlyReportStudentRoute(classId, id, month, active), { replaceState: true });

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
    const current = document;
    void review.changes;
    if (schoolYear.loaded) untrack(() => void current.load());
  });
  $effect(() => {
    const current = narrative;
    void review.changes;
    if (schoolYear.loaded) untrack(() => void current.load());
  });
  $effect(() => {
    void schoolYear.load();
  });
</script>

{#if document.status === LoadStatus.OK && document.student && document.report}
  <div class="student">
    <header class="head">
      <div class="who">
        <span class="month">{monthLabel(month)}</span>
        <div class="student-name"><h2>{document.student.student.full_name}</h2>{#if narrative.narrative}<Badge label={badge.label} tone={badge.tone} />{/if}</div>
      </div>
    </header>

    <div class="guardian-row">
      <div class="student-nav" aria-label="Student navigation">
        <IconButton label={StudentReportText.PREVIOUS_STUDENT} icon={ChevronLeft} disabled={neighbours.previous === null} onclick={() => neighbours.previous && openStudent(neighbours.previous.id)} />
        <span class="student-position">{document.overview ? `${document.overview.students.findIndex((row) => row.id === studentId) + 1} / ${document.overview.students.length}` : ""}</span>
        <IconButton label={StudentReportText.NEXT_STUDENT} icon={ChevronRight} disabled={neighbours.next === null} onclick={() => neighbours.next && openStudent(neighbours.next.id)} />
      </div>
      <div class="row-actions">
        {#if narrative.canRevisePhotos && photoPoint}<IconButton label={ClassNarrativeText.REVISE_PHOTO} icon={MessageSquarePlus} variant={ButtonVariant.OUTLINE} onclick={() => photoPoint && narrative.openPhotoRevision(photoPoint)} />{/if}
        <a class="link-button" href={classMonthlyReportGuardianRoute(classId, studentId, month)} title={ReportReviewText.VIEW_GUARDIAN}>{MonthlyPageText.GUARDIAN_VIEW}</a>
      </div>
    </div>

    <SplitPane panelLabel={StudentReportText.REVIEW}>
      <div class="sheet">
          <div class="rail"><NarrativeSectionList {sections} {active} onpick={open} plain /></div>
          <div class="content">
            <div class="section-picker"><Select id="monthly-report-section" label={ClassReportText.SECTIONS} hideLabel options={sectionOptions(sections)} value={active} onchange={open} /></div>
            <ReportStudentDocument {document} {active} {sections} onpick={open} />
          </div>
      </div>
      {#snippet panel()}
        {#if narrative.narrative}<NarrativeReviewPanel state={narrative} {review} />{/if}
      {/snippet}
    </SplitPane>
  </div>
{:else if document.status === LoadStatus.FORBIDDEN || document.status === LoadStatus.NOT_FOUND}
  <EmptyState title={ClassText.NOT_FOUND_TITLE} message={ClassText.NOT_FOUND_MESSAGE} />
{:else if document.status === LoadStatus.UNAVAILABLE}
  <ErrorState title={ClassReportText.FAILED} onretry={() => document.load()} />
{:else}
  <InlineLoader label={ClassReportText.LOADING} />
{/if}
<NarrativePhotoRevisionDialog state={narrative} />

<style lang="scss">
  .student {
    display: flex;
    flex-direction: column;
    gap: var(--space-6);
  }

  // The month and the student on the left; the narrative, the arrows to the other students and the view of the family on the right.
  .head {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--space-2);
  }

  .who {
    display: flex;
    flex-direction: column;
    gap: var(--space-1);
  }

  h2 {
    margin: 0;
    font-size: var(--text-xl);
    font-weight: 600;
  }

  .month {
    color: var(--color-text-muted);
    font-size: var(--text-xs);
  }

  .student-name {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--space-3);
  }

  .guardian-row {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: var(--space-3);
    justify-content: flex-end;
    margin-top: calc(-1 * var(--space-4));
  }

  .student-nav {
    display: inline-flex;
    align-items: center;
    gap: var(--space-1);
  }

  .student-position {
    min-width: 3.5rem;
    color: var(--color-text-muted);
    font-size: var(--text-xs);
    text-align: center;
    font-variant-numeric: tabular-nums;
  }

  .row-actions {
    display: inline-flex;
    align-items: center;
    gap: var(--space-2);
  }

  .link-button {
    @include button-base;
    @include button-outline;
    display: inline-flex;
    padding: 0 var(--space-4);
    text-decoration: none;
  }

  // The sections and the one open, in one card.
  .sheet {
    display: flex;
    width: 100%;
    align-items: stretch;
    border: 1px solid var(--color-border-subtle);
    border-radius: var(--radius-lg);
    background: var(--color-surface-card);
    box-shadow: var(--shadow-xs);
  }

  .rail {
    flex: none;
    width: 15rem;
    padding: var(--space-3);
    border-right: 1px solid var(--color-border-subtle);
  }

  .content {
    flex: 1;
    width: 0;
    min-width: 0;
  }

  .section-picker {
    display: none;
  }

  @include below-desktop {
    .sheet {
      flex-direction: column;
    }

    .rail {
      display: none;
    }

    .section-picker {
      display: block;
      padding: var(--space-4) var(--space-6) 0;
    }
  }
</style>
