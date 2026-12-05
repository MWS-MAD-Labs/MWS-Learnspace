<script lang="ts">
  import { onDestroy, onMount } from "svelte";
  import { goto } from "$app/navigation";
  import IepGoalCard from "#lib/components/iep/IepGoalCard.svelte";
  import IepHistoryDialog from "#lib/components/iep/IepHistoryDialog.svelte";
  import IepPlanSummaries from "#lib/components/iep/IepPlanSummaries.svelte";
  import IepLearningContext from "#lib/components/iep/IepLearningContext.svelte";
  import IepNextStep from "#lib/components/iep/IepNextStep.svelte";
  import IepNoteDialog from "#lib/components/iep/IepNoteDialog.svelte";
  import IepNoteList from "#lib/components/iep/IepNoteList.svelte";
  import IepReopenDialog from "#lib/components/iep/IepReopenDialog.svelte";
  import IepDocSection from "#lib/components/iep/IepDocSection.svelte";
  import { Button, EmptyState, Pagination, SegmentedControl } from "#lib/components/ui/index.ts";
  import IepEvidenceHint from "#lib/components/iep/IepEvidenceHint.svelte";
  import { IepClosingText, IepGoalListText, IepNoteText, IepPlanText, IepReviewText, IepText } from "#lib/constants/copy.ts";
  import { ALL_GOAL_STATUSES, IepGoalStatus, IepPlanStatus, IepReportType } from "#lib/constants/iep.ts";
  import { schoolToday } from "#lib/stores/attendance-day.svelte.ts";
  import { currentWeekItem } from "#lib/utils/iep-evidence.ts";
  import { useIepStudent } from "#lib/stores/iep-student-context.ts";
  import { IepRunningReportsState } from "#lib/stores/iep-running-reports.svelte.ts";
  import { PLAN_SECTION, planSectionItems } from "#lib/utils/iep-sections.ts";
  import { CLOSING_TYPE } from "#lib/utils/iep-running.ts";
  import { hasBothGoalStatuses, iepNextStep, notesOf, readyBlock, reviewHref } from "#lib/utils/iep.ts";

  // The student comes from the layout; this tab is the plan, with its goals.
  const state = useIepStudent();
  const design = $derived(state.design);
  const status = $derived(design?.plan_status ?? IepPlanStatus.NOT_STARTED);
  const next = $derived(design ? iepNextStep(design) : null);
  // A ready plan with nothing written for this week yet: the next thing to do is the evidence.
  const askForEvidence = $derived(status === IepPlanStatus.READY && state.progressKnown && !currentWeekItem(state.weeks, schoolToday()) && design?.can_write === true);
  // The coordinator opens the review of a draft that can be marked ready from here: the lists of students are plain tables.
  const canReview = $derived(design !== null && design.can_manage && design.plan !== null && status === IepPlanStatus.DRAFT && readyBlock(design) === null);
  const goalFilters: { value: IepGoalStatus | typeof ALL_GOAL_STATUSES; label: string }[] = [
    { value: ALL_GOAL_STATUSES, label: IepGoalListText.ALL },
    { value: IepGoalStatus.ACTIVE, label: IepGoalListText.ACTIVE },
    { value: IepGoalStatus.ACHIEVED, label: IepGoalListText.ACHIEVED },
  ];

  // The week that closes a month, a half of the semester or the semester shows what that period gathered: the goals of every week of it.
  const running = new IepRunningReportsState(state.studentId);
  const closing = $derived(design?.plan?.closing ?? []);
  const loadClosing = () => (design?.plan ? running.load({ id: design.plan.id, period_start: state.weekLooked }, state.isThisWeek, [IepReportType.WEEKLY, ...closing.map((kind) => CLOSING_TYPE[kind])]) : Promise.resolve());

  $effect(() => {
    if (design?.plan) void loadClosing();
  });

  // The sections of the plan, for the card beside the page: which hold something.
  const planNotes = $derived(design ? notesOf(design.notes, null) : []);
  $effect(() => {
    state.sections = design ? planSectionItems({ summary: design.plan ? running.items.length > 0 : undefined, context: design.student.special_need_types.length > 0 && design.supports.length > 0, notes: planNotes.length, goals: design.goals.length }) : [];
  });
  onDestroy(() => {
    state.sections = [];
  });

  // Coming back from another tab, the plan is read again in case a goal was achieved there.
  onMount(() => {
    void state.refreshIfStale();
  });
</script>

{#if design}
  {#if canReview && design.plan}
    <div class="review"><Button label={IepReviewText.REVIEW_PLAN} onclick={() => goto(reviewHref({ student: design.student, plan: design.plan }))} /></div>
  {/if}
  {#if next}
    <IepNextStep {next} />
  {/if}
  {#if design.plan}
    <IepDocSection plain id={PLAN_SECTION.SUMMARY} number={1} title={IepClosingText.SECTION}>
      <IepPlanSummaries studentId={design.student.id} {closing} {running} onretry={() => loadClosing()} />
    </IepDocSection>
  {/if}
  {#if askForEvidence}
    <IepEvidenceHint studentId={design.student.id} />
  {/if}
  <!-- Marking a plan ready and the notes of the coordinator are made on the page of the review, not among the tabs of the IEP. -->
  <IepDocSection plain id={PLAN_SECTION.CONTEXT} number={design.plan ? 2 : 1} title={IepText.LEARNING_CONTEXT}>
    <IepLearningContext student={design.student} hasSupportTeacher={design.supports.length > 0} titled={false} />
  </IepDocSection>
  {#if planNotes.length > 0}
    <IepDocSection plain id={PLAN_SECTION.NOTES} number={design.plan ? 3 : 2} title={IepNoteText.PLAN_NOTES}>
      <IepNoteList notes={planNotes} {state} canWrite={design.can_write} canManage={design.can_manage} />
    </IepDocSection>
  {/if}
  <IepDocSection plain id={PLAN_SECTION.GOALS} number={(design.plan ? 1 : 0) + (planNotes.length > 0 ? 3 : 2)} title={IepPlanText.GOALS_TITLE}>
    {#if design.can_write}
      <div class="actions">
        <Button label={IepText.ADD_GOAL} onclick={() => goto(state.goalAddress(null))} />
      </div>
    {/if}
    {#if design.plan === null}
      <EmptyState title={IepPlanText.EMPTY_TITLE} message={IepPlanText.EMPTY_MESSAGE} />
    {:else if design.goals.length === 0}
      <EmptyState title={IepText.NO_PLAN} message={design.can_write ? IepText.NO_PLAN_MESSAGE : undefined} />
    {:else}
      <!-- A plan has goals that are active or achieved; the filter is for a plan that has both. -->
      {#if hasBothGoalStatuses(design.goals)}
        <SegmentedControl id="iep-goal-filter" legend={IepGoalListText.FILTER_LEGEND} options={goalFilters} value={state.goalFilter} onchange={(value) => state.setGoalFilter(value)} />
      {/if}
      <div class="goals" aria-label={IepGoalListText.CAPTION}>
        {#each state.goalRows.rows as goal (goal.id)}
          <IepGoalCard {goal} {state} canWrite={design.can_write} canManage={design.can_manage} notes={notesOf(design.notes, goal.id)} />
        {/each}
      </div>
      {#if state.goalRows.total > 0}
        <Pagination id="iep-goals" slice={state.goalRows} pageSize={state.goalPageSize} onpage={(page) => state.setGoalPage(page)} onpagesize={(size) => state.setGoalPageSize(size)} />
      {/if}
    {/if}
  </IepDocSection>
  <IepNoteDialog {state} />
  <IepReopenDialog {state} />
  <IepHistoryDialog {state} />
{/if}

<style lang="scss">
  .review {
    display: flex;
    justify-content: flex-end;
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
    gap: var(--space-5, var(--space-4));
  }

  .goals > :global(.goal + .goal) {
    padding-top: var(--space-5, var(--space-4));
    border-top: 1px solid var(--color-border-subtle);
  }
</style>
