<script lang="ts">
  import IepSemesterReports from "#lib/components/iep/IepSemesterReports.svelte";
  import { IepReportType } from "#lib/constants/iep.ts";
  import { IEP_STUDENT_ID } from "../iep-fixtures.ts";
</script>

<IepSemesterReports studentId={IEP_STUDENT_ID} type={IepReportType.MID_SEMESTER} sheetHref="/iep/students/x/program/view" />
