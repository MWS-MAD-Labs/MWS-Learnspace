<script lang="ts">
  import PrintReport from "#lib/components/iep/print/PrintReport.svelte";
  import { guardianReportPhotoPath } from "#lib/constants/api.ts";
  import type { GuardianReport } from "#lib/validation/guardian.ts";
  import GuardianSheetStage from "./GuardianSheetStage.svelte";

  // The report the family gets is the sheet the staff print, the same table for table.
  let { report }: { report: GuardianReport } = $props();
</script>

<GuardianSheetStage>
  <PrintReport forFamily report={report.report} photoPath={(photoId) => guardianReportPhotoPath(report.id, photoId)} />
</GuardianSheetStage>
