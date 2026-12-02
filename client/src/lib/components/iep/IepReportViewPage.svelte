<script lang="ts">
  import IepReportGuardianView from "./IepReportGuardianView.svelte";

  // Where a report is looked at: the sheet as the guardians read it, the same for the staff and the family.
  let { studentId, reportId }: { studentId: string; reportId: string } = $props();
</script>

<IepReportGuardianView {studentId} {reportId} />
