<script lang="ts">
  import { Download } from "@lucide/svelte";
  import { onDestroy, onMount, untrack } from "svelte";
  import { goto } from "$app/navigation";
  import IepStudentWeeks from "./IepStudentWeeks.svelte";
  import PrintFacts from "./print/PrintFacts.svelte";
  import PrintReport from "./print/PrintReport.svelte";
  import PrintSheetLayout from "./print/PrintSheetLayout.svelte";
  import PrintSwitcher from "./print/PrintSwitcher.svelte";
  import { Button, EmptyState, ErrorState, InlineLoader } from "#lib/components/ui/index.ts";
  import { LoadStatus } from "#lib/constants/academic.ts";
  import { GuardianPrintText, IepPrintText, IepReportText } from "#lib/constants/copy.ts";
  import { IepReportType } from "#lib/constants/iep.ts";
  import { iepReportViewRoute } from "#lib/constants/routes.ts";
  import { ButtonVariant } from "#lib/constants/ui.ts";
  import { IepReportState } from "#lib/stores/iep-report.svelte.ts";
  import { IepSemesterReportsState } from "#lib/stores/iep-semester-reports.svelte.ts";
  import { useIepStudent } from "#lib/stores/iep-student-context.ts";
  import { REPORT_STATUS_LABEL, REPORT_STATUS_TONE, REPORT_TYPE_LABEL, reportPeriodShort, sheetOfReport } from "#lib/utils/iep-report.ts";
  import { iepAttachmentPath, iepReportGuardianPreviewPdfPath } from "#lib/constants/api.ts";
  import { downloadFromUrl } from "#lib/utils/download.ts";
  import { reportFacts } from "#lib/utils/iep-report-sheet.ts";
  import { reportHomeRoute, weekReportTarget } from "#lib/utils/iep.ts";
  import { PRINT_SHEET_STYLE } from "#lib/utils/print-style.ts";

  // A report laid out for A4: seen here as the sheet, printed or saved as a PDF from the print dialog. Beside the sheet: what the report is,
  // what can be done with it, and for a weekly report the weeks, which open the sheet of that week.
  // The report and the student are fixed for the page: another report is another page (the route keys it by the report).
  let { studentId, reportId }: { studentId: string; reportId: string } = $props();

  /* svelte-ignore state_referenced_locally */
  const state = new IepReportState(reportId);
  const report = $derived(state.report);
  const student = useIepStudent();

  // The other reports of the semester, for a report of the middle or the whole of it, to move between them.
  /* svelte-ignore state_referenced_locally */
  const semesters = new IepSemesterReportsState(studentId);
  const semesterEntries = $derived(
    semesters.items.map((item) => ({ id: item.id, label: REPORT_TYPE_LABEL[item.report_type], detail: reportPeriodShort(item.period_start, item.period_end), badge: { label: REPORT_STATUS_LABEL[item.status], tone: REPORT_STATUS_TONE[item.status] }, active: item.id === reportId })),
  );

  onMount(() => {
    state.load();
  });
  // Only a report of the semester has the others to move between.
  $effect(() => {
    if (report?.report_type === IepReportType.MID_SEMESTER || report?.report_type === IepReportType.SEMESTER) untrack(() => void semesters.load());
  });

  // The tab this sheet belongs to follows the type of the report, and the card of weeks stands on its week.
  $effect(() => {
    const shown = report;
    if (shown && student) untrack(() => void student.showReport(shown.report_type, shown.period_start));
  });
  onDestroy(() => {
    if (student) student.reportType = null;
  });

  async function pickWeek(day: string | null) {
    if (!student) return;
    await student.selectWeek(day);
    await goto(weekReportTarget(student.plans, studentId, student.weekLooked, true));
  }
</script>

<svelte:head>
  <title>{IepPrintText.TITLE}</title>
  {@html PRINT_SHEET_STYLE}
</svelte:head>

<section class="screen">
  {#if state.status === LoadStatus.OK && report}
    <PrintSheetLayout plain>
      {#snippet facts()}
        <PrintFacts title={IepPrintText.SHEET_ABOUT} facts={[{ label: IepPrintText.SHEET_STATUS, badge: { label: REPORT_STATUS_LABEL[report.status], tone: REPORT_STATUS_TONE[report.status] } }, ...reportFacts(report)]} />
      {/snippet}
      {#snippet sheet()}
        <PrintReport screen report={sheetOfReport(report)} photoPath={iepAttachmentPath} />
      {/snippet}
      {#snippet side()}
        <div class="actions" role="group" aria-label={IepPrintText.SHEET_ACTIONS}>
          <Button label={GuardianPrintText.DOWNLOAD_PDF} icon={Download} variant={ButtonVariant.DEFAULT} onclick={() => downloadFromUrl(iepReportGuardianPreviewPdfPath(report.id))} />
          <Button label={IepPrintText.BACK} variant={ButtonVariant.OUTLINE} onclick={() => goto(reportHomeRoute(studentId, report))} />
        </div>
        {#if student && report.report_type === IepReportType.WEEKLY}
          <IepStudentWeeks onpick={(day) => pickWeek(day)} />
        {:else if report.report_type === IepReportType.MID_SEMESTER || report.report_type === IepReportType.SEMESTER}
          <PrintSwitcher title={IepPrintText.SEMESTER_REPORTS} entries={semesterEntries} onpick={(id) => goto(iepReportViewRoute(studentId, id))} />
        {/if}
      {/snippet}
    </PrintSheetLayout>
  {:else if state.status === LoadStatus.FORBIDDEN || state.status === LoadStatus.NOT_FOUND}
    <EmptyState title={IepReportText.FAILED_TITLE} />
  {:else if state.status === LoadStatus.UNAVAILABLE}
    <ErrorState title={IepReportText.FAILED_TITLE} onretry={() => state.load()} />
  {:else}
    <InlineLoader label={IepReportText.LOADING} />
  {/if}
</section>

<style lang="scss">
  .screen {
    display: flex;
    flex-direction: column;
    gap: var(--space-4);
  }

  .actions {
    display: flex;
    flex-direction: column;
    gap: var(--space-2);
  }
</style>
