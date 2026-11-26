<script lang="ts">
  import { page } from "$app/state";
  import IepMidSemesterDocument from "#lib/components/iep/IepMidSemesterDocument.svelte";

  // The report of the middle of the semester of the student as a document: the sum of its months.
  const studentId = page.params.id ?? "";
</script>

<IepMidSemesterDocument {studentId} />
