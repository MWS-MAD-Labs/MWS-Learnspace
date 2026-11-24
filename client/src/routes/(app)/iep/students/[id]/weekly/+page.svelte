<script lang="ts">
  import { onMount } from "svelte";
  import { page } from "$app/state";
  import IepWeeklyReport from "#lib/components/iep/IepWeeklyReport.svelte";
  import EvidencePage from "../evidence/+page.svelte";
  import { IepWeeklyText } from "#lib/constants/copy.ts";
  import { useIepStudent } from "#lib/stores/iep-student-context.ts";

  // The week of the IEP as a document: the evidence of the week with its notes, and under it the report the week makes. The plan of the
  // week has its own tab.
  const student = useIepStudent();
  const design = $derived(student.design);

  onMount(() => {
    void student.refreshIfStale();
  });
</script>

{#if design}
  <section class="document">
    <EvidencePage />
    <section class="part" aria-labelledby="weekly-report-title">
      <h2 id="weekly-report-title">{IepWeeklyText.REPORT}</h2>
      <IepWeeklyReport studentId={page.params.id ?? ""} />
    </section>
  </section>
{/if}

<style lang="scss">
  .document {
    display: flex;
    flex-direction: column;
    gap: var(--space-6);
  }

  .part {
    display: flex;
    flex-direction: column;
    gap: var(--space-3);
    padding-top: var(--space-5, var(--space-4));
    border-top: 1px solid var(--color-border-subtle);
  }

  h2 {
    margin: 0;
    font-size: var(--text-md);
  }
</style>
