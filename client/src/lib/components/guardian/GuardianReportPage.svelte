<script lang="ts">
  import type { Snippet } from "svelte";
  import type { GuardianReportState } from "#lib/stores/guardian-report.svelte.ts";
  import { incompleteNote } from "#lib/utils/guardian.ts";
  import type { GuardianReport } from "#lib/validation/guardian.ts";
  import GuardianReportSheet from "./GuardianReportSheet.svelte";
  import GuardianSheetPage from "./GuardianSheetPage.svelte";

  // The report of the IEP as the sheet a guardian keeps, in the page every report a guardian reads has.
  let { state, report, pdfPath, preview = false, lead, photoPath }: { state?: GuardianReportState; report: GuardianReport; pdfPath: string; preview?: boolean; lead?: Snippet; photoPath?: (attachmentId: string) => string } = $props();

  const note = $derived(incompleteNote({ weeks_expected: report.report.snapshot.weeks_expected ?? null, weeks_written: report.report.snapshot.weeks_written ?? null }));
</script>

<GuardianSheetPage {pdfPath} {preview} canPrint={false} {lead} replaced={!report.is_current} notes={note ? [note] : []} acknowledgedAt={report.acknowledged_at} saving={state?.saving ?? false} onmark={() => state?.markAsRead()}>
  <GuardianReportSheet {report} {photoPath} />
</GuardianSheetPage>
