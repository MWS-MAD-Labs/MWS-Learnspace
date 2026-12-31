<script lang="ts">
  import { onMount } from "svelte";
  import IepYearProgress from "#lib/components/iep/IepYearProgress.svelte";
  import IepGoalsTable from "#lib/components/iep/IepGoalsTable.svelte";
  import IepJourney from "#lib/components/iep/IepJourney.svelte";
  import IepGoalRevisionDialog from "#lib/components/iep/IepGoalRevisionDialog.svelte";
  import IepHistoryDialog from "#lib/components/iep/IepHistoryDialog.svelte";
  import IepReopenDialog from "#lib/components/iep/IepReopenDialog.svelte";
  import { ErrorState, InlineLoader } from "#lib/components/ui/index.ts";
  import { LoadStatus } from "#lib/constants/academic.ts";
  import { IepProgressText, IepText } from "#lib/constants/copy.ts";
  import { IepStudentProgressState } from "#lib/stores/iep-student-progress.svelte.ts";
  import { useIepStudent } from "#lib/stores/iep-student-context.ts";
  import { session } from "#lib/stores/session.svelte.ts";
  import { canReviewReports } from "#lib/utils/iep-report.ts";
  import { iepJourney, overviewNext, planHasWeeks } from "#lib/utils/iep.ts";

  // The Progress of the student: what comes next, and the goals of a semester with where each stands.
  const state = useIepStudent();
  const design = $derived(state.design);
  const reviewer = $derived(canReviewReports(session.user?.permissions ?? []));
  const ready = $derived(design ? planHasWeeks(design.plan_status) : false);
  // The goals by semester and month, whatever week is open.
  // svelte-ignore state_referenced_locally
  const year = new IepStudentProgressState(state.studentId, () => state.design?.goals ?? []);
  const planItem = $derived(state.plans.find((item) => item.id === design?.plan?.id) ?? null);
  const next = $derived(design ? overviewNext(design, planItem, reviewer) : null);

  // Coming back from another tab, the plan and the weeks are read again.
  onMount(() => {
    void state.refreshIfStale();
    void year.load();
  });
</script>

{#if design}
  {#if state.switching}
    <InlineLoader label={IepText.LOADING} />
  {:else}
    {#if next}
      <p class="next" role="status">
        <span>{next.message}</span>
        {#if next.href && next.label}<a class="open" href={next.href}>{next.label}</a>{/if}
      </p>
    {/if}
    {#if !ready}
      <IepJourney steps={iepJourney(design)} />
    {/if}
    {#if !ready}
      {#if design.goals.length > 0}<IepGoalsTable {state} {design} />{/if}
    {:else if year.data}
      <IepYearProgress progress={year} {state} {design} />
    {:else if year.status === LoadStatus.LOADING}
      <InlineLoader label={IepText.LOADING} />
    {:else}
      <ErrorState title={IepProgressText.FAILED} onretry={() => year.load()} />
    {/if}
    <IepReopenDialog {state} />
    <IepGoalRevisionDialog {state} />
    <IepHistoryDialog {state} />
  {/if}
{/if}

<style lang="scss">
  .next {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-3);
    margin: 0;
    padding: var(--space-3) var(--space-4);
    border-radius: var(--radius-md);
    background: var(--color-primary-soft);
    font-size: var(--text-sm);
  }

  .open {
    color: var(--color-primary);
    font-weight: 600;
  }
</style>
