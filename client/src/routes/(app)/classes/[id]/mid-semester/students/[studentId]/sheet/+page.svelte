<script lang="ts">
  import { Printer } from "@lucide/svelte";
  import { untrack } from "svelte";
  import { goto } from "$app/navigation";
  import { page } from "$app/state";
  import MidReportSheet from "#lib/components/class-report/MidReportSheet.svelte";
  import PrintFacts from "#lib/components/iep/print/PrintFacts.svelte";
  import PrintSheetLayout from "#lib/components/iep/print/PrintSheetLayout.svelte";
  import { Button, EmptyState, ErrorState, InlineLoader } from "#lib/components/ui/index.ts";
  import { LoadStatus } from "#lib/constants/academic.ts";
  import { midReportMainPhotoPath, midReportPhotoPath, midReportSheetPdfPath } from "#lib/constants/api.ts";
  import { MidSheetText, STATUS_LABEL } from "#lib/constants/class-report.ts";
  import { classMidReportStudentRoute } from "#lib/constants/routes.ts";
  import { ButtonVariant } from "#lib/constants/ui.ts";
  import { MidSheetState } from "#lib/stores/mid-sheet.svelte.ts";
  import { statusTone } from "#lib/utils/class-report.ts";
  import { downloadFromUrl } from "#lib/utils/download.ts";
  import { PRINT_SHEET_STYLE } from "#lib/utils/print-style.ts";

  // The report of a student for the Mid Semester laid out for A4: seen here as the sheet, printed, or kept as the PDF of the school.
  const classId = $derived(page.params.id ?? "");
  const studentId = $derived(page.params.studentId ?? "");
  const semesterId = $derived(page.url.searchParams.get("semester") ?? "");
  const state = $derived(new MidSheetState(classId, semesterId, studentId));

  $effect(() => {
    const current = state;
    if (semesterId) untrack(() => void current.load());
  });
</script>

<svelte:head>
  <title>{MidSheetText.TITLE}</title>
  {@html PRINT_SHEET_STYLE}
</svelte:head>

<section class="screen">
  {#if state.status === LoadStatus.OK && state.sheet}
    {@const report = state.sheet}
    <PrintSheetLayout>
      {#snippet facts()}
        <PrintFacts
          title={MidSheetText.ABOUT}
          facts={[
            { label: MidSheetText.STATUS, badge: { label: STATUS_LABEL[report.status], tone: statusTone(report.status) } },
            { label: MidSheetText.STUDENT, value: report.student.full_name },
            { label: MidSheetText.CLASS, value: report.class.name },
            { label: MidSheetText.SEMESTER, value: report.semester.name },
          ]}
        />
      {/snippet}
      {#snippet sheet()}
        <MidReportSheet sheet={report} photoPath={(subjectId, photoId) => midReportPhotoPath(classId, semesterId, studentId, subjectId, photoId)} mainPhotoPath={() => midReportMainPhotoPath(classId, semesterId, studentId)} />
      {/snippet}
      {#snippet side()}
        <div class="actions" role="group" aria-label={MidSheetText.ACTIONS}>
          <Button label={MidSheetText.PRINT} icon={Printer} onclick={() => window.print()} />
          <Button label={MidSheetText.DOWNLOAD} variant={ButtonVariant.OUTLINE} onclick={() => downloadFromUrl(midReportSheetPdfPath(classId, semesterId, studentId))} />
          <Button label={MidSheetText.BACK} variant={ButtonVariant.OUTLINE} onclick={() => goto(classMidReportStudentRoute(classId, studentId, semesterId))} />
        </div>
      {/snippet}
    </PrintSheetLayout>
  {:else if state.status === LoadStatus.FORBIDDEN || state.status === LoadStatus.NOT_FOUND}
    <EmptyState title={MidSheetText.FAILED} />
  {:else if state.status === LoadStatus.UNAVAILABLE}
    <ErrorState title={MidSheetText.FAILED} onretry={() => state.load()} />
  {:else}
    <InlineLoader label={MidSheetText.LOADING} />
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
