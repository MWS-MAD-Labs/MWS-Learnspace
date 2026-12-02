<script lang="ts">
  import PrintReport from "#lib/components/iep/print/PrintReport.svelte";
  import { guardianReportPhotoPath } from "#lib/constants/api.ts";
  import type { GuardianReport } from "#lib/validation/guardian.ts";

  // The report the family gets is the sheet the staff print, in the page the whole width of it, on the rainbow of the school, as the other reports.
  // `photoPath` is where a photo is read: the portal of the guardians by default, and the staff looking at what the guardians will read have their own.
  let { report, photoPath }: { report: GuardianReport; photoPath?: (attachmentId: string) => string } = $props();
</script>

<PrintReport forFamily screen report={report.report} photoPath={photoPath ?? ((photoId) => guardianReportPhotoPath(report.id, photoId))} />
