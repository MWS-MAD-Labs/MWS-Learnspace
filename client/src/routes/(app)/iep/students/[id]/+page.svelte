<script lang="ts">
  import { onMount } from "svelte";
  import IepGoalCard from "#lib/components/iep/IepGoalCard.svelte";
  import IepGoalDialog from "#lib/components/iep/IepGoalDialog.svelte";
  import IepHistoryDialog from "#lib/components/iep/IepHistoryDialog.svelte";
  import IepLearningContext from "#lib/components/iep/IepLearningContext.svelte";
  import IepNextStep from "#lib/components/iep/IepNextStep.svelte";
  import IepReportsCard from "#lib/components/iep/IepReportsCard.svelte";
  import IepWeekCard from "#lib/components/iep/IepWeekCard.svelte";
  import IepReopenDialog from "#lib/components/iep/IepReopenDialog.svelte";
  import { Button, EmptyState } from "#lib/components/ui/index.ts";
  import { IepOverviewText, IepText } from "#lib/constants/copy.ts";
  import { IepEvidenceState, IepPlanStatus, IepReadiness } from "#lib/constants/iep.ts";
  import { schoolToday } from "#lib/stores/attendance-day.svelte.ts";
  import { currentWeekItem, mondayOf } from "#lib/utils/iep-evidence.ts";
  import { iepNextStep } from "#lib/utils/iep.ts";
  import { ButtonVariant } from "#lib/constants/ui.ts";
  import { useIepStudent } from "#lib/stores/iep-student-context.ts";

  // The student comes from the layout. This is the IEP of the student: this week, the reports, and the plan with its goals.
  const state = useIepStudent();
  const design = $derived(state.design);
  const status = $derived(design?.plan_status ?? IepPlanStatus.NOT_STARTED);
  const ready = $derived(status === IepPlanStatus.READY);
  const next = $derived(design ? iepNextStep(design) : null);
  const thisWeek = $derived(currentWeekItem(state.weeks, schoolToday()));

  // Coming back from another tab, the plan is read again in case a goal was achieved there.
  onMount(() => {
    void state.refreshIfStale();
  });
</script>

{#if design}
  {#if next}
    <IepNextStep {next} />
  {/if}
  {#if ready && state.progressKnown}
    <div class="cards">
      <IepWeekCard studentId={design.student.id} week={mondayOf(schoolToday())} state={thisWeek?.state ?? IepEvidenceState.NOT_STARTED} canWrite={design.can_write} />
      <IepReportsCard studentId={design.student.id} reports={state.recentReports} noEvidenceYet={state.noEvidenceYet} />
    </div>
  {/if}
  <h2 class="section">{IepOverviewText.PLAN}</h2>
  <div class="actions">
    {#if design.can_manage && status === IepPlanStatus.DRAFT}
      <Button label={IepText.MARK_READY} variant={ButtonVariant.OUTLINE} loading={state.saving} onclick={() => state.setReadiness(IepReadiness.READY)} />
    {:else if design.can_manage && status === IepPlanStatus.READY}
      <Button label={IepText.BACK_TO_DRAFT} variant={ButtonVariant.OUTLINE} loading={state.saving} onclick={() => state.setReadiness(IepReadiness.DRAFT)} />
    {/if}
    {#if design.can_write}
      <Button label={IepText.ADD_GOAL} onclick={() => state.openAdd()} />
    {/if}
  </div>
  <IepLearningContext student={design.student} hasSupportTeacher={design.supports.length > 0} />
  {#if design.goals.length === 0}
    <EmptyState title={IepText.NO_PLAN} message={design.can_write ? IepText.NO_PLAN_MESSAGE : undefined} />
  {:else}
    <div class="goals">
      {#each design.goals as goal (goal.id)}
        <IepGoalCard {goal} {state} canWrite={design.can_write} canManage={design.can_manage} />
      {/each}
    </div>
  {/if}
  <IepGoalDialog {state} />
  <IepReopenDialog {state} />
  <IepHistoryDialog {state} />
{/if}

<style lang="scss">
  .cards {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(18rem, 1fr));
    gap: var(--space-4);
  }

  .section {
    margin: 0;
    font-size: var(--text-md);
  }

  .actions {
    display: flex;
    flex-wrap: wrap;
    justify-content: flex-end;
    gap: var(--space-2);
  }

  .goals {
    display: flex;
    flex-direction: column;
    gap: var(--space-4);
  }
</style>
