<script lang="ts">
  import { onMount } from "svelte";
  import IepYearProgress from "#lib/components/iep/IepYearProgress.svelte";
  import IepGoalsTable from "#lib/components/iep/IepGoalsTable.svelte";
  import IepJourney from "#lib/components/iep/IepJourney.svelte";
  import IepSummaryCard from "#lib/components/iep/IepSummaryCard.svelte";
  import { InlineLoader } from "#lib/components/ui/index.ts";
  import { IepText } from "#lib/constants/copy.ts";
  import { IepStudentProgressState } from "#lib/stores/iep-student-progress.svelte.ts";
  import { useIepStudent } from "#lib/stores/iep-student-context.ts";
  import { session } from "#lib/stores/session.svelte.ts";
  import { overviewTiles } from "#lib/utils/iep-progress.ts";
  import { canReviewReports } from "#lib/utils/iep-report.ts";
  import { iepJourney, overviewNext, planHasWeeks } from "#lib/utils/iep.ts";

  // The IEP of the student at a glance: what comes next, how it is going, and the goals with their scores. Each stretch has its own tab.
  const state = useIepStudent();
  const design = $derived(state.design);
  const reviewer = $derived(canReviewReports(session.user?.permissions ?? []));
  const ready = $derived(design ? planHasWeeks(design.plan_status) : false);
  // The whole school year, not the plan of one week or month: the summary and the chart both read it.
  // svelte-ignore state_referenced_locally
  const year = new IepStudentProgressState(state.studentId);
  const tiles = $derived(year.data ? overviewTiles(year.data.summary, reviewer) : []);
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
    {#if ready && year.data}
      <IepSummaryCard name={design.student.full_name} className={design.student.class?.name ?? null} {tiles} submitted={year.data.summary.weeks_submitted} expected={year.data.summary.weeks_expected} />
      <IepYearProgress progress={year} />
    {/if}
    {#if design.goals.length > 0}
      <IepGoalsTable {state} {design} />
    {/if}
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
