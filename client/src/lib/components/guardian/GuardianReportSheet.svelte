<script lang="ts">
  import PrintReport from "#lib/components/iep/print/PrintReport.svelte";
  import { guardianReportPhotoPath } from "#lib/constants/api.ts";
  import type { GuardianReport } from "#lib/validation/guardian.ts";

  // The report the family gets is the sheet the staff print, in the page the whole width of it, on the rainbow of the school, as the other reports.
  let { report }: { report: GuardianReport } = $props();
</script>

<PrintReport forFamily screen report={report.report} photoPath={(photoId) => guardianReportPhotoPath(report.id, photoId)} />
