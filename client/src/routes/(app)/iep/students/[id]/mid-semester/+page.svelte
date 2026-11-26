<script lang="ts">
  import { page } from "$app/state";
  import IepSemesterReports from "#lib/components/iep/IepSemesterReports.svelte";
  import { IepReportType } from "#lib/constants/iep.ts";
  import { iepProgramViewRoute } from "#lib/constants/routes.ts";

  // The mid semester report of the student on its own tab: its decision at the top, then its narrative, delivery and review trail.
  const studentId = page.params.id ?? "";
</script>

<IepSemesterReports {studentId} type={IepReportType.MID_SEMESTER} sheetHref={iepProgramViewRoute(studentId)} />
