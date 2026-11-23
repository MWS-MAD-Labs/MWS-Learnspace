<script lang="ts">
  import { onMount } from "svelte";
  import { page } from "$app/state";
  import IepGoalCard from "#lib/components/iep/IepGoalCard.svelte";
  import IepGoalDialog from "#lib/components/iep/IepGoalDialog.svelte";
  import IepHistoryDialog from "#lib/components/iep/IepHistoryDialog.svelte";
  import IepClosingSummary from "#lib/components/iep/IepClosingSummary.svelte";
  import IepLearningContext from "#lib/components/iep/IepLearningContext.svelte";
  import IepNextStep from "#lib/components/iep/IepNextStep.svelte";
  import IepReviewRibbon from "#lib/components/iep/IepReviewRibbon.svelte";
  import IepNoteDialog from "#lib/components/iep/IepNoteDialog.svelte";
  import IepNoteList from "#lib/components/iep/IepNoteList.svelte";
  import IepReopenDialog from "#lib/components/iep/IepReopenDialog.svelte";
  import { Button, Card, EmptyState, Pagination, SegmentedControl } from "#lib/components/ui/index.ts";
  import IepEvidenceHint from "#lib/components/iep/IepEvidenceHint.svelte";
  import { IepGoalListText, IepNoteText, IepPlanText, IepText } from "#lib/constants/copy.ts";
  import { ALL_GOAL_STATUSES, IepGoalStatus, IepPlanStatus, IepReadiness } from "#lib/constants/iep.ts";
  import { schoolToday } from "#lib/stores/attendance-day.svelte.ts";
  import { currentWeekItem } from "#lib/utils/iep-evidence.ts";
  import { ButtonVariant } from "#lib/constants/ui.ts";
  import { useIepStudent } from "#lib/stores/iep-student-context.ts";
  import { IepRunningReportsState } from "#lib/stores/iep-running-reports.svelte.ts";
  import { CLOSING_TYPE } from "#lib/utils/iep-running.ts";
  import { iepNextStep, isReviewing, notesOf } from "#lib/utils/iep.ts";

  // The student comes from the layout; this tab is the plan, with its goals.
  const state = useIepStudent();
  const design = $derived(state.design);
  const status = $derived(design?.plan_status ?? IepPlanStatus.NOT_STARTED);
  const next = $derived(design ? iepNextStep(design) : null);
  const reviewing = $derived(isReviewing(page.url.searchParams) && design?.can_manage === true);
  // A ready plan with nothing written for this week yet: the next thing to do is the evidence.
  const askForEvidence = $derived(status === IepPlanStatus.READY && state.progressKnown && !currentWeekItem(state.weeks, schoolToday()) && design?.can_write === true);
  const goalFilters: { value: IepGoalStatus | typeof ALL_GOAL_STATUSES; label: string }[] = [
    { value: ALL_GOAL_STATUSES, label: IepGoalListText.ALL },
    { value: IepGoalStatus.ACTIVE, label: IepGoalListText.ACTIVE },
    { value: IepGoalStatus.ACHIEVED, label: IepGoalListText.ACHIEVED },
  ];

  // The week that closes a month, a half of the semester or the semester shows what that period gathered: the goals of every week of it.
  const running = new IepRunningReportsState(state.studentId);
  const closing = $derived(design?.plan?.closing ?? []);
  const loadClosing = () => (design?.plan ? running.load(design.plan, state.isThisWeek, closing.map((kind) => CLOSING_TYPE[kind])) : Promise.resolve());

  $effect(() => {
    if (design?.plan && closing.length > 0) void loadClosing();
  });

  // Coming back from another tab, the plan is read again in case a goal was achieved there.
  onMount(() => {
    void state.refreshIfStale();
  });
</script>

{#if design}
  {#if reviewing}
    <IepReviewRibbon student={state} />
  {/if}
  {#if next}
    <IepNextStep {next} />
  {/if}
  {#if design.plan && closing.length > 0}
    <IepClosingSummary studentId={design.student.id} {closing} {running} onretry={() => loadClosing()} />
  {/if}
  {#if askForEvidence}
    <IepEvidenceHint studentId={design.student.id} />
  {/if}
  <div class="actions">
    {#if reviewing}
      <!-- The ribbon has Mark Ready and Add Note while reviewing; they are not twice on the page. -->
    {:else if design.can_manage && status === IepPlanStatus.DRAFT}
      <Button label={IepText.MARK_READY} variant={ButtonVariant.OUTLINE} loading={state.saving} disabled={design.open_note_count > 0} onclick={() => state.setReadiness(IepReadiness.READY)} />
    {:else if design.can_manage && status === IepPlanStatus.READY}
      <Button label={IepText.BACK_TO_DRAFT} variant={ButtonVariant.OUTLINE} loading={state.saving} onclick={() => state.setReadiness(IepReadiness.DRAFT)} />
    {/if}
    {#if design.can_manage && design.version > 0 && !reviewing}
      <Button label={IepNoteText.ADD_PLAN} variant={ButtonVariant.OUTLINE} onclick={() => state.openNote(null)} />
    {/if}
    {#if design.can_write}
      <Button label={IepText.ADD_GOAL} onclick={() => state.openAdd()} />
    {/if}
  </div>
  {#if notesOf(design.notes, null).length > 0}
    <section class="plan-notes" aria-labelledby="plan-notes-title">
      <h2 id="plan-notes-title">{IepNoteText.PLAN_NOTES}</h2>
      <IepNoteList notes={notesOf(design.notes, null)} {state} canWrite={design.can_write} canManage={design.can_manage} />
    </section>
  {/if}
  <Card>
  <IepLearningContext student={design.student} hasSupportTeacher={design.supports.length > 0} />
  </Card>
  {#if design.plan === null}
    <EmptyState title={IepPlanText.EMPTY_TITLE} message={IepPlanText.EMPTY_MESSAGE} />
  {:else if design.goals.length === 0}
    <EmptyState title={IepText.NO_PLAN} message={design.can_write ? IepText.NO_PLAN_MESSAGE : undefined} />
  {:else}
    <Card>
    <SegmentedControl id="iep-goal-filter" legend={IepGoalListText.FILTER_LEGEND} options={goalFilters} value={state.goalFilter} onchange={(value) => state.setGoalFilter(value)} />
    <div class="goals" aria-label={IepGoalListText.CAPTION}>
      {#each state.goalRows.rows as goal (goal.id)}
        <IepGoalCard {goal} {state} canWrite={design.can_write} canManage={design.can_manage} notes={notesOf(design.notes, goal.id)} />
      {/each}
    </div>
    {#if state.goalRows.total > 0}
      <Pagination id="iep-goals" slice={state.goalRows} pageSize={state.goalPageSize} onpage={(page) => state.setGoalPage(page)} onpagesize={(size) => state.setGoalPageSize(size)} />
    {/if}
    </Card>
  {/if}
  <IepGoalDialog {state} />
  <IepNoteDialog {state} />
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

  .plan-notes {
    display: flex;
    flex-direction: column;
    gap: var(--space-2);
  }

  h2 {
    font-size: var(--text-md);
  }

  .goals {
    display: flex;
    flex-direction: column;
    gap: var(--space-5, var(--space-4));
    margin-block: var(--space-4);
  }

  .goals > :global(.goal + .goal) {
    padding-top: var(--space-5, var(--space-4));
    border-top: 1px solid var(--color-border-subtle);
  }
</style>
