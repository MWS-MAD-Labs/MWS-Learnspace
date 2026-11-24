<script lang="ts">
  import { onMount } from "svelte";
  import { page } from "$app/state";
  import IepWeeklyReport from "#lib/components/iep/IepWeeklyReport.svelte";
  import EvidencePage from "../evidence/+page.svelte";
  import PlanPage from "../plan/+page.svelte";
  import { IepWeeklyText } from "#lib/constants/copy.ts";
  import { IepPlanStatus } from "#lib/constants/iep.ts";
  import { useIepStudent } from "#lib/stores/iep-student-context.ts";
  import { planHasWeeks } from "#lib/utils/iep.ts";

  // A week of the IEP as one document of numbered sections, like the IEP of the semester: the plan of the week with its goals, then its
  // evidence and its notes, then its report.
  const student = useIepStudent();
  const design = $derived(student.design);
  const ready = $derived(design ? planHasWeeks(design.plan_status ?? IepPlanStatus.NOT_STARTED) : false);

  onMount(() => {
    void student.refreshIfStale();
  });
</script>

{#if design}
  <section class="document">
    <section class="part" aria-labelledby="weekly-plan-title">
      <h2 id="weekly-plan-title"><span class="number">1</span>{IepWeeklyText.PLAN}</h2>
      <PlanPage />
    </section>
    {#if ready}
      <section class="part" aria-labelledby="weekly-evidence-title">
        <h2 id="weekly-evidence-title"><span class="number">2</span>{IepWeeklyText.EVIDENCE}</h2>
        <EvidencePage />
      </section>
      <section class="part" aria-labelledby="weekly-report-title">
        <h2 id="weekly-report-title"><span class="number">3</span>{IepWeeklyText.REPORT}</h2>
        <IepWeeklyReport studentId={page.params.id ?? ""} />
      </section>
    {/if}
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
    gap: var(--space-4);
  }

  h2 {
    display: flex;
    align-items: baseline;
    gap: var(--space-3);
    margin: 0;
    padding-bottom: var(--space-2);
    border-bottom: 1px solid var(--color-border-subtle);
    font-size: var(--text-md);
  }

  .number {
    color: var(--color-primary);
  }
</style>
