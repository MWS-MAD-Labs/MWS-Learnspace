<script lang="ts">
  import { untrack } from "svelte";
  import { goto } from "$app/navigation";
  import { page } from "$app/state";
  import NarrativeSectionList from "#lib/components/class-narrative/NarrativeSectionList.svelte";
  import ReportShell from "#lib/components/class-report/ReportShell.svelte";
  import ReportStudentDocument from "#lib/components/class-report/ReportStudentDocument.svelte";
  import { EmptyState, ErrorState, InlineLoader, Select } from "#lib/components/ui/index.ts";
  import { LoadStatus } from "#lib/constants/academic.ts";
  import { ClassReportText, ReportReviewText } from "#lib/constants/class-report.ts";
  import { ClassText } from "#lib/constants/copy.ts";
  import { classMonthlyReportGuardianRoute, classMonthlyReportStudentRoute } from "#lib/constants/routes.ts";
  import { ReportDocumentState } from "#lib/stores/class-report-document.svelte.ts";
  import ClassReportReviewBar from "#lib/components/class-report/ClassReportReviewBar.svelte";
  import ReportRevisionDialog from "#lib/components/class-report/ReportRevisionDialog.svelte";
  import { ClassReportReviewState } from "#lib/stores/class-report-review.svelte.ts";
  import { useTabBar } from "#lib/stores/tab-bar-context.ts";
  import { isLocked, monthLabel, readMonth, reportStudentSections } from "#lib/utils/class-report.ts";
  import { pickSection, sectionOptions } from "#lib/utils/class-narrative-sections.ts";

  const classId = $derived(page.params.id ?? "");
  const studentId = $derived(page.params.studentId ?? "");
  const month = $derived(readMonth(page.url.searchParams.get("month")));
  // The review of the month: its bar is at the top with the eye to the sheet, and Send to Coordinator goes to the row of tabs of the class.
  const review = new ClassReportReviewState();
  const tabBar = useTabBar();
  const document = $derived(new ReportDocumentState(classId, month, studentId));
  const sections = $derived(document.student ? reportStudentSections(document.student, review.report?.reviews.length ?? 0) : []);
  const active = $derived(pickSection(sections, page.url.searchParams.get("section")));
  const open = (section: string) => goto(classMonthlyReportStudentRoute(classId, studentId, month, section), { replaceState: true });

  $effect(() => {
    void review.point(classId, month);
  });
  $effect(() => {
    tabBar?.claim("class-report", review.sendAction);
    return () => tabBar?.release("class-report");
  });

  $effect(() => {
    const current = document;
    void review.changes;
    untrack(() => void current.load());
  });
</script>

{#snippet side()}
  {#if document.student}<div class="section-rail"><NarrativeSectionList {sections} {active} onpick={open} plain /></div>{/if}
{/snippet}

{#if document.status === LoadStatus.OK && document.student && document.report}
  <header class="head">
    <h2>{document.student.student.full_name}</h2>
    <span class="state">{monthLabel(month)}</span>
  </header>
  {#if isLocked(document.report.status)}<p class="locked" role="note">{ReportReviewText.LOCKED}</p>{/if}
  <ReportShell {side}>
    <div class="section-picker"><Select id="monthly-report-section" label={ClassReportText.SECTIONS} hideLabel options={sectionOptions(sections)} value={active} onchange={open} /></div>
    <ClassReportReviewBar {review} onview={() => goto(classMonthlyReportGuardianRoute(classId, studentId, month))} />
    <ReportStudentDocument {document} {review} {active} />
  </ReportShell>
{:else if document.status === LoadStatus.FORBIDDEN || document.status === LoadStatus.NOT_FOUND}
  <EmptyState title={ClassText.NOT_FOUND_TITLE} message={ClassText.NOT_FOUND_MESSAGE} />
{:else if document.status === LoadStatus.UNAVAILABLE}
  <ErrorState title={ClassReportText.FAILED} onretry={() => document.load()} />
{:else}
  <InlineLoader label={ClassReportText.LOADING} />
{/if}

<ReportRevisionDialog {review} />

<style lang="scss">
  // One line for who and when: the name, the month, where the report stands, and the way back.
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

  .section-picker {
    display: none;
  }

  @include below-desktop {
    .section-rail {
      display: none;
    }

    .section-picker {
      display: block;
    }
  }

</style>
