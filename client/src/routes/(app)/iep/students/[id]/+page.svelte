<script lang="ts">
  import { onMount } from "svelte";
  import IepNextStep from "#lib/components/iep/IepNextStep.svelte";
  import IepReportTimeline from "#lib/components/iep/IepReportTimeline.svelte";
  import IepSummaryCard from "#lib/components/iep/IepSummaryCard.svelte";
  import IepScoreChart from "#lib/components/iep/IepScoreChart.svelte";
  import IepWeekCard from "#lib/components/iep/IepWeekCard.svelte";
  import { IepEvidenceState, IepPlanStatus } from "#lib/constants/iep.ts";
  import { schoolToday } from "#lib/stores/attendance-day.svelte.ts";
  import { useIepStudent } from "#lib/stores/iep-student-context.ts";
  import { session } from "#lib/stores/session.svelte.ts";
  import { currentWeekItem, mondayOf } from "#lib/utils/iep-evidence.ts";
  import { overviewTiles } from "#lib/utils/iep-progress.ts";
  import { canReviewReports } from "#lib/utils/iep-report.ts";
  import { iepNextStep } from "#lib/utils/iep.ts";

  // The IEP of the student at a glance: how it is going, this week, and the latest reports. The plan has its own tab.
  const state = useIepStudent();
  const design = $derived(state.design);
  const ready = $derived(design?.plan_status === IepPlanStatus.READY);
  const next = $derived(design ? iepNextStep(design) : null);
  const thisWeek = $derived(currentWeekItem(state.weeks, schoolToday()));
  const tiles = $derived(state.progress ? overviewTiles(state.progress.summary, canReviewReports(session.user?.permissions ?? [])) : []);

  // Coming back from another tab, the plan and the weeks are read again.
  onMount(() => {
    void state.refreshIfStale();
  });
</script>

{#if design}
  {#if next}
    <IepNextStep {next} />
  {/if}
  {#if ready && state.progressKnown}
    {#if state.progress}
      <IepSummaryCard name={design.student.full_name} className={design.student.class?.name ?? null} {tiles} submitted={state.progress.summary.weeks_submitted} expected={state.progress.summary.weeks_expected} />
      <IepScoreChart goals={state.progress.goals} />
    {/if}
    <div class="cards">
      <IepWeekCard studentId={design.student.id} week={mondayOf(schoolToday())} state={thisWeek?.state ?? IepEvidenceState.NOT_STARTED} canWrite={design.can_write} />
      <IepReportTimeline studentId={design.student.id} reports={state.recentReports} noEvidenceYet={state.noEvidenceYet} />
    </div>
  {/if}
{/if}

<style lang="scss">
  .cards {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(18rem, 1fr));
    gap: var(--space-4);
  }
</style>
