<script lang="ts">
  import { Printer } from "@lucide/svelte";
  import { untrack } from "svelte";
  import { goto } from "$app/navigation";
  import { page } from "$app/state";
  import ClassReportSheet from "#lib/components/class-report/ClassReportSheet.svelte";
  import PrintFacts from "#lib/components/iep/print/PrintFacts.svelte";
  import PrintSheetLayout from "#lib/components/iep/print/PrintSheetLayout.svelte";
  import { Button, EmptyState, ErrorState, InlineLoader } from "#lib/components/ui/index.ts";
  import { LoadStatus } from "#lib/constants/academic.ts";
  import { classReportPhotoPath, classReportSheetPdfPath } from "#lib/constants/api.ts";
  import { ReportSheetText, STATUS_LABEL } from "#lib/constants/class-report.ts";
  import { classMonthlyReportStudentRoute } from "#lib/constants/routes.ts";
  import { ButtonVariant } from "#lib/constants/ui.ts";
  import { ReportSheetState } from "#lib/stores/class-report-sheet.svelte.ts";
  import { monthLabel, readMonth, statusTone } from "#lib/utils/class-report.ts";
  import { downloadFromUrl } from "#lib/utils/download.ts";
  import { PRINT_SHEET_STYLE } from "#lib/utils/print-style.ts";

  // The report of a student for the month laid out for A4: seen here as the sheet, printed or saved as a PDF.
  const classId = $derived(page.params.id ?? "");
  const studentId = $derived(page.params.studentId ?? "");
  const month = $derived(readMonth(page.url.searchParams.get("month")));
  const state = $derived(new ReportSheetState(classId, month, studentId));

  $effect(() => {
    const current = state;
    untrack(() => void current.load());
  });
</script>

<svelte:head>
  <title>{ReportSheetText.TITLE}</title>
  {@html PRINT_SHEET_STYLE}
</svelte:head>

<section class="screen">
  {#if state.status === LoadStatus.OK && state.sheet}
    {@const report = state.sheet}
    <PrintSheetLayout>
      {#snippet facts()}
        <PrintFacts
          title={ReportSheetText.ABOUT}
          facts={[
            { label: ReportSheetText.STATUS, badge: { label: STATUS_LABEL[report.status], tone: statusTone(report.status) } },
            { label: ReportSheetText.STUDENT, value: report.student.full_name },
            { label: ReportSheetText.CLASS, value: report.class.name },
            { label: ReportSheetText.MONTH, value: monthLabel(report.month) },
          ]}
        />
      {/snippet}
      {#snippet sheet()}
        <ClassReportSheet sheet={report} photoPath={(photoId) => classReportPhotoPath(classId, month, studentId, photoId)} />
      {/snippet}
      {#snippet side()}
        <div class="actions" role="group" aria-label={ReportSheetText.ACTIONS}>
          <Button label={ReportSheetText.PRINT} icon={Printer} onclick={() => window.print()} />
          <Button label={ReportSheetText.DOWNLOAD} variant={ButtonVariant.OUTLINE} onclick={() => downloadFromUrl(classReportSheetPdfPath(classId, month, studentId))} />
          <Button label={ReportSheetText.BACK} variant={ButtonVariant.OUTLINE} onclick={() => goto(classMonthlyReportStudentRoute(classId, studentId, month))} />
        </div>
      {/snippet}
    </PrintSheetLayout>
  {:else if state.status === LoadStatus.FORBIDDEN || state.status === LoadStatus.NOT_FOUND}
    <EmptyState title={ReportSheetText.FAILED} />
  {:else if state.status === LoadStatus.UNAVAILABLE}
    <ErrorState title={ReportSheetText.FAILED} onretry={() => state.load()} />
  {:else}
    <InlineLoader label={ReportSheetText.LOADING} />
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
