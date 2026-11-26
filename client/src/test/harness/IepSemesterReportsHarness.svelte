<script lang="ts">
  import IepSemesterReports from "#lib/components/iep/IepSemesterReports.svelte";
  import { IEP_STUDENT_ID } from "../iep-fixtures.ts";
</script>

<IepSemesterReports studentId={IEP_STUDENT_ID} sheetHref="/iep/students/x/program/view?program=p" />
