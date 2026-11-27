<script lang="ts">
  import { ArrowLeft, FileText } from "@lucide/svelte";
  import { untrack } from "svelte";
  import { goto } from "$app/navigation";
  import { page } from "$app/state";
  import IepMonthPanel from "#lib/components/iep/IepMonthPanel.svelte";
  import IepSectionsIndex from "#lib/components/iep/IepSectionsIndex.svelte";
  import ReportShell from "#lib/components/class-report/ReportShell.svelte";
  import ReportStudentDocument from "#lib/components/class-report/ReportStudentDocument.svelte";
  import { Badge, EmptyState, ErrorState, IconLink, InlineLoader } from "#lib/components/ui/index.ts";
  import { LoadStatus } from "#lib/constants/academic.ts";
  import { ClassReportText, ReportReviewText, ReportSheetText, STATUS_LABEL } from "#lib/constants/class-report.ts";
  import { ClassText } from "#lib/constants/copy.ts";
  import { classMonthlyReportMonthlyRoute, classMonthlyReportSheetRoute, classMonthlyReportStudentRoute } from "#lib/constants/routes.ts";
  import { ReportDocumentState } from "#lib/stores/class-report-document.svelte.ts";
  import { useReportReview } from "#lib/stores/class-report-review-context.ts";
  import { isLocked, monthLabel, monthRailRows, readMonth, reportSectionItems, statusTone } from "#lib/utils/class-report.ts";

  const classId = $derived(page.params.id ?? "");
  const studentId = $derived(page.params.studentId ?? "");
  const month = $derived(readMonth(page.url.searchParams.get("month")));
  const review = useReportReview();
  const document = $derived(new ReportDocumentState(classId, month, studentId));

  $effect(() => {
    const current = document;
    void review?.changes;
    untrack(() => void current.load());
  });
</script>

{#snippet back()}
  <IconLink href={classMonthlyReportMonthlyRoute(classId, month)} label={ClassReportText.BACK} icon={ArrowLeft} />
{/snippet}

{#snippet side()}
  <IepMonthPanel rows={monthRailRows(month, document.overview)} selected={month} onselect={(next) => goto(classMonthlyReportStudentRoute(classId, studentId, next), { replaceState: true })} />
  {#if document.student}<IepSectionsIndex sections={reportSectionItems(document.student)} />{/if}
{/snippet}

{#if document.status === LoadStatus.OK && document.student && document.report}
  <header class="head">
    <h2>{document.student.student.full_name}</h2>
    <span class="state">{monthLabel(month)}</span>
    <Badge label={STATUS_LABEL[document.report.status]} tone={statusTone(document.report.status)} />
    <span class="back">
      <IconLink href={classMonthlyReportSheetRoute(classId, studentId, month)} label={ReportSheetText.VIEW} icon={FileText} />
      {@render back()}
    </span>
  </header>
  {#if isLocked(document.report.status)}<p class="locked" role="note">{ReportReviewText.LOCKED}</p>{/if}
  <ReportShell {side}>
    <ReportStudentDocument {document} />
  </ReportShell>
{:else if document.status === LoadStatus.FORBIDDEN || document.status === LoadStatus.NOT_FOUND}
  <EmptyState title={ClassText.NOT_FOUND_TITLE} message={ClassText.NOT_FOUND_MESSAGE} />
{:else if document.status === LoadStatus.UNAVAILABLE}
  <ErrorState title={ClassReportText.FAILED} onretry={() => document.load()} />
{:else}
  <InlineLoader label={ClassReportText.LOADING} />
{/if}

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

  .back {
    display: inline-flex;
    gap: var(--space-2);
    margin-inline-start: auto;
  }
</style>
