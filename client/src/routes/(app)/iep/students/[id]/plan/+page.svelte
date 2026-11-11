<script lang="ts">
  import { onMount } from "svelte";
  import IepGoalCard from "#lib/components/iep/IepGoalCard.svelte";
  import IepGoalDialog from "#lib/components/iep/IepGoalDialog.svelte";
  import IepHistoryDialog from "#lib/components/iep/IepHistoryDialog.svelte";
  import IepLearningContext from "#lib/components/iep/IepLearningContext.svelte";
  import IepNextStep from "#lib/components/iep/IepNextStep.svelte";
  import IepReopenDialog from "#lib/components/iep/IepReopenDialog.svelte";
  import { Button, EmptyState, Pagination, SegmentedControl } from "#lib/components/ui/index.ts";
  import IepEvidenceHint from "#lib/components/iep/IepEvidenceHint.svelte";
  import { IepGoalListText, IepPlanText, IepText } from "#lib/constants/copy.ts";
  import { ALL_GOAL_STATUSES, IepGoalStatus, IepPlanStatus, IepReadiness } from "#lib/constants/iep.ts";
  import { schoolToday } from "#lib/stores/attendance-day.svelte.ts";
  import { currentWeekItem } from "#lib/utils/iep-evidence.ts";
  import { ButtonVariant } from "#lib/constants/ui.ts";
  import { useIepStudent } from "#lib/stores/iep-student-context.ts";
  import { iepNextStep } from "#lib/utils/iep.ts";

  // The student comes from the layout; this tab is the plan, with its goals.
  const state = useIepStudent();
  const design = $derived(state.design);
  const status = $derived(design?.plan_status ?? IepPlanStatus.NOT_STARTED);
  const next = $derived(design ? iepNextStep(design) : null);
  // A ready plan with nothing written for this week yet: the next thing to do is the evidence.
  const askForEvidence = $derived(status === IepPlanStatus.READY && state.progressKnown && !currentWeekItem(state.weeks, schoolToday()) && design?.can_write === true);
  const goalFilters: { value: IepGoalStatus | typeof ALL_GOAL_STATUSES; label: string }[] = [
    { value: ALL_GOAL_STATUSES, label: IepGoalListText.ALL },
    { value: IepGoalStatus.ACTIVE, label: IepGoalListText.ACTIVE },
    { value: IepGoalStatus.ACHIEVED, label: IepGoalListText.ACHIEVED },
  ];

  // Coming back from another tab, the plan is read again in case a goal was achieved there.
  onMount(() => {
    void state.refreshIfStale();
  });
</script>

{#if design}
  {#if next}
    <IepNextStep {next} />
  {/if}
  {#if askForEvidence}
    <IepEvidenceHint studentId={design.student.id} />
  {/if}
  <div class="actions">
    {#if design.can_manage && status === IepPlanStatus.DRAFT}
      <Button label={IepText.MARK_READY} variant={ButtonVariant.OUTLINE} loading={state.saving} onclick={() => state.setReadiness(IepReadiness.READY)} />
    {:else if design.can_manage && status === IepPlanStatus.READY}
      <Button label={IepText.BACK_TO_DRAFT} variant={ButtonVariant.OUTLINE} loading={state.saving} onclick={() => state.setReadiness(IepReadiness.DRAFT)} />
    {/if}
    {#if design.can_delete_plan}
      <Button label={IepPlanText.DELETE} variant={ButtonVariant.OUTLINE} disabled={state.saving} onclick={() => state.deletePlan()} />
    {/if}
    {#if design.can_write}
      <Button label={IepText.ADD_GOAL} onclick={() => state.openAdd()} />
    {/if}
  </div>
  <IepLearningContext student={design.student} hasSupportTeacher={design.supports.length > 0} />
  {#if design.goals.length === 0}
    <EmptyState title={IepText.NO_PLAN} message={design.can_write ? IepText.NO_PLAN_MESSAGE : undefined} />
  {:else}
    <SegmentedControl id="iep-goal-filter" legend={IepGoalListText.FILTER_LEGEND} options={goalFilters} value={state.goalFilter} onchange={(value) => state.setGoalFilter(value)} />
    <div class="goals" aria-label={IepGoalListText.CAPTION}>
      {#each state.goalRows.rows as goal (goal.id)}
        <IepGoalCard {goal} {state} canWrite={design.can_write} canManage={design.can_manage} />
      {/each}
    </div>
    {#if state.goalRows.total > 0}
      <Pagination id="iep-goals" slice={state.goalRows} pageSize={state.goalPageSize} onpage={(page) => state.setGoalPage(page)} onpagesize={(size) => state.setGoalPageSize(size)} />
    {/if}
  {/if}
  <IepGoalDialog {state} />
  <IepReopenDialog {state} />
  <IepHistoryDialog {state} />
{/if}

<style lang="scss">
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
