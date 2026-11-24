<script lang="ts">
  import { onMount } from "svelte";
  import { page } from "$app/state";
  import IepWeeklyReport from "#lib/components/iep/IepWeeklyReport.svelte";
  import EvidencePage from "../evidence/+page.svelte";
  import { useIepStudent } from "#lib/stores/iep-student-context.ts";

  // The week of the IEP as a document of numbered sections: the evidence of the week, its notes, files and versions, and under them the
  // report the week makes. The plan of the month has its own tab.
  const student = useIepStudent();
  const design = $derived(student.design);

  onMount(() => {
    void student.refreshIfStale();
  });
</script>

{#snippet report()}
  <IepWeeklyReport studentId={page.params.id ?? ""} />
{/snippet}

{#if design}
  <EvidencePage {report} />
{/if}
