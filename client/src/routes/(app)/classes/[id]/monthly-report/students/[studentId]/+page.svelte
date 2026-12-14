<script lang="ts">
  import { untrack } from "svelte";
  import { ChevronLeft, ChevronRight } from "@lucide/svelte";
  import { goto } from "$app/navigation";
  import { page } from "$app/state";
  import NarrativeReviewPanel from "#lib/components/class-narrative/NarrativeReviewPanel.svelte";
  import NarrativeSectionList from "#lib/components/class-narrative/NarrativeSectionList.svelte";
  import ReportStudentDocument from "#lib/components/class-report/ReportStudentDocument.svelte";
  import { Badge, EmptyState, ErrorState, IconButton, InlineLoader, Select, SplitPane } from "#lib/components/ui/index.ts";
  import { LoadStatus } from "#lib/constants/academic.ts";
  import { ClassReportText, MonthlyPageText, ReportReviewText, StudentReportText } from "#lib/constants/class-report.ts";
  import { ClassText } from "#lib/constants/copy.ts";
  import { classMonthlyReportGuardianRoute, classMonthlyReportStudentRoute } from "#lib/constants/routes.ts";
  import { ButtonVariant } from "#lib/constants/ui.ts";
  import { ClassNarrativeState } from "#lib/stores/class-narrative.svelte.ts";
  import { ReportDocumentState } from "#lib/stores/class-report-document.svelte.ts";
  import { ClassReportReviewState } from "#lib/stores/class-report-review.svelte.ts";
  import { narrativeBadge, studentNeighbours } from "#lib/utils/class-monthly-page.ts";
  import { isLocked, monthLabel, readMonth, reportStudentSections } from "#lib/utils/class-report.ts";
  import { pickSection, sectionOptions } from "#lib/utils/class-narrative-sections.ts";

  // The report of one student for one month: the student with the arrows to the others and the view of the family on top, then one card with the
  // sections on the left and the one open beside them, and at the right the review of the narrative, the same panel as on the page of the class.
  const classId = $derived(page.params.id ?? "");
  const studentId = $derived(page.params.studentId ?? "");
  const month = $derived(readMonth(page.url.searchParams.get("month")));
  const review = new ClassReportReviewState();
  const document = $derived(new ReportDocumentState(classId, month, studentId));
  const narrative = $derived(new ClassNarrativeState(classId, month));
  const sections = $derived(document.student ? reportStudentSections(document.student) : []);
  const active = $derived(pickSection(sections, page.url.searchParams.get("section")));
  const around = $derived(studentNeighbours(narrative.students, studentId));
  const badge = $derived(narrativeBadge(narrative.narrative?.status));
  const open = (section: string) => goto(classMonthlyReportStudentRoute(classId, studentId, month, section), { replaceState: true });
  // Another student opens on the same section, when they have it.
  const toStudent = (id: string) => goto(classMonthlyReportStudentRoute(classId, id, month, active));

  $effect(() => {
    void review.point(classId, month);
  });
  $effect(() => {
    const current = document;
    void review.changes;
    untrack(() => void current.load());
  });
  $effect(() => {
    const current = narrative;
    void review.changes;
    untrack(() => void current.load());
  });
</script>

{#if document.status === LoadStatus.OK && document.student && document.report}
  <div class="student">
    <header class="head">
      <div class="who">
        <span class="month">{monthLabel(month)}</span>
        <h2>{document.student.student.full_name}</h2>
      </div>
      <div class="actions">
        {#if narrative.narrative}<Badge label={badge.label} tone={badge.tone} />{/if}
        {#if narrative.students.length > 1}
          <IconButton label={around.previous ? `${StudentReportText.PREVIOUS_STUDENT}, ${around.previous.full_name}` : StudentReportText.PREVIOUS_STUDENT} icon={ChevronLeft} variant={ButtonVariant.OUTLINE} disabled={!around.previous} onclick={() => around.previous && toStudent(around.previous.id)} />
          <IconButton label={around.next ? `${StudentReportText.NEXT_STUDENT}, ${around.next.full_name}` : StudentReportText.NEXT_STUDENT} icon={ChevronRight} variant={ButtonVariant.OUTLINE} disabled={!around.next} onclick={() => around.next && toStudent(around.next.id)} />
        {/if}
        <a class="link-button" href={classMonthlyReportGuardianRoute(classId, studentId, month)} title={ReportReviewText.VIEW_GUARDIAN}>{MonthlyPageText.GUARDIAN_VIEW}</a>
      </div>
    </header>
    {#if isLocked(document.report.status)}<p class="locked" role="note">{ReportReviewText.LOCKED}</p>{/if}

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
    align-items: flex-end;
    justify-content: space-between;
    gap: var(--space-4);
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

  .month,
  .locked {
    color: var(--color-text-muted);
    font-size: var(--text-xs);
  }

  .actions {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--space-2);
  }

  .locked {
    margin: 0;
    font-size: var(--text-sm);
  }

  // The sections and the one open, in one card.
  .sheet {
    display: flex;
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
