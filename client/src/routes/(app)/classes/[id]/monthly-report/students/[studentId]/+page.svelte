<script lang="ts">
  import { ArrowLeft } from "@lucide/svelte";
  import { untrack } from "svelte";
  import { goto } from "$app/navigation";
  import { page } from "$app/state";
  import IepMonthPanel from "#lib/components/iep/IepMonthPanel.svelte";
  import IepSectionsIndex from "#lib/components/iep/IepSectionsIndex.svelte";
  import ReportShell from "#lib/components/class-report/ReportShell.svelte";
  import ReportStudentDocument from "#lib/components/class-report/ReportStudentDocument.svelte";
  import { Badge, EmptyState, ErrorState, IconLink, InlineLoader, PageHeader } from "#lib/components/ui/index.ts";
  import { LoadStatus } from "#lib/constants/academic.ts";
  import { ClassReportText, STATUS_LABEL } from "#lib/constants/class-report.ts";
  import { ClassText } from "#lib/constants/copy.ts";
  import { classMonthlyReportRoute, classMonthlyReportStudentRoute } from "#lib/constants/routes.ts";
  import { ReportDocumentState } from "#lib/stores/class-report-document.svelte.ts";
  import { monthLabel, readMonth, reportSectionItems, statusTone, studentRailRows } from "#lib/utils/class-report.ts";

  const classId = $derived(page.params.id ?? "");
  const studentId = $derived(page.params.studentId ?? "");
  const month = $derived(readMonth(page.url.searchParams.get("month")));
  const document = $derived(new ReportDocumentState(classId, month, studentId));

  $effect(() => {
    const current = document;
    untrack(() => void current.load());
  });
</script>

{#snippet back()}
  <IconLink href={classMonthlyReportRoute(classId, month)} label={ClassReportText.BACK} icon={ArrowLeft} />
{/snippet}

{#snippet side()}
  {#if document.overview}
    <IepMonthPanel title={ClassReportText.STUDENTS} split={false} rows={studentRailRows(document.overview)} selected={studentId} onselect={(next) => goto(classMonthlyReportStudentRoute(classId, next, month), { replaceState: true })} />
  {/if}
  {#if document.student}<IepSectionsIndex sections={reportSectionItems(document.student)} />{/if}
{/snippet}

{#if document.status === LoadStatus.OK && document.student && document.report}
  <PageHeader title={document.student.student.full_name} action={back} />
  <p class="state">
    {monthLabel(month)}
    <Badge label={STATUS_LABEL[document.report.status]} tone={statusTone(document.report.status)} />
  </p>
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
  .state {
    display: inline-flex;
    align-items: center;
    gap: var(--space-2);
    margin: 0 0 var(--space-4);
    color: var(--color-text-muted);
    font-size: var(--text-sm);
  }
</style>
