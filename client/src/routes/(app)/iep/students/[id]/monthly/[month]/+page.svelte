<script lang="ts">
  import { onMount } from "svelte";
  import { page } from "$app/state";
  import IepMonthDocument from "#lib/components/iep/IepMonthDocument.svelte";
  import { useIepStudent } from "#lib/stores/iep-student-context.ts";

  // The address of one month, kept for links: the same document as the month tab, for the month the address names.
  const studentId = page.params.id ?? "";
  const month = page.params.month ?? "";
  const student = useIepStudent();

  onMount(() => {
    void student.refreshIfStale();
  });
</script>

{#key month}
  <IepMonthDocument {studentId} {month} />
{/key}
