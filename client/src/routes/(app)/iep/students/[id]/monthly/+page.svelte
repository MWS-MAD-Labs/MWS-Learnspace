<script lang="ts">
  import { onMount } from "svelte";
  import { page } from "$app/state";
  import IepGoalScores from "#lib/components/iep/IepGoalScores.svelte";
  import IepMonthlyTable from "#lib/components/iep/IepMonthlyTable.svelte";
  import IepSummaryCard from "#lib/components/iep/IepSummaryCard.svelte";
  import { Badge, Card, ErrorState, InlineLoader } from "#lib/components/ui/index.ts";
  import { LoadStatus } from "#lib/constants/academic.ts";
  import { IepMonthlyText, IepReportText, IepRunningText, IepText } from "#lib/constants/copy.ts";
  import { schoolToday } from "#lib/stores/attendance-day.svelte.ts";
  import { IepRunningReportsState } from "#lib/stores/iep-running-reports.svelte.ts";
  import { useIepStudent } from "#lib/stores/iep-student-context.ts";
  import { session } from "#lib/stores/session.svelte.ts";
  import { overviewTiles } from "#lib/utils/iep-progress.ts";
  import { canReviewReports } from "#lib/utils/iep-report.ts";
  import { iepReportRoute } from "#lib/constants/routes.ts";
  import { IepReportType } from "#lib/constants/iep.ts";
  import { BadgeTone } from "#lib/constants/ui.ts";
  import { REPORT_STATUS_LABEL, REPORT_STATUS_TONE } from "#lib/utils/iep-report.ts";
  import { monthTableRows } from "#lib/utils/iep-running.ts";

  // The months of the school year: how the IEP is going, then each month with its report, and the way into it.
  const studentId = page.params.id ?? "";
  const student = useIepStudent();
  const design = $derived(student.design);
  const running = new IepRunningReportsState(studentId);
  const tiles = $derived(student.progress ? overviewTiles(student.progress.summary, canReviewReports(session.user?.permissions ?? [])) : []);
  const rows = $derived(monthTableRows(student.calendar, student.plans, running.items, schoolToday()));
  // The reports of the semester, when the system has made them.
  const semesterReports = $derived(
    running.items.filter((item) => item.report_type === IepReportType.MID_SEMESTER || item.report_type === IepReportType.SEMESTER).map((item) => ({ item, title: item.report_type === IepReportType.SEMESTER ? IepRunningText.SEMESTER : IepRunningText.MID_SEMESTER })),
  );

  $effect(() => {
    const plan = design?.plan;
    if (plan) void running.load({ id: plan.id, period_start: student.weekLooked }, student.isThisWeek, []);
  });

  onMount(() => {
    void student.refreshIfStale();
  });
</script>

{#if design}
  {#if student.switching || running.status === LoadStatus.LOADING}
    <InlineLoader label={IepText.LOADING} />
  {:else if running.status !== LoadStatus.OK}
    <ErrorState title={IepReportText.FAILED_TITLE} onretry={() => design.plan && running.load({ id: design.plan.id, period_start: student.weekLooked }, student.isThisWeek, [])} />
  {:else}
    {#if student.progress}
      <IepSummaryCard name={design.student.full_name} className={design.student.class?.name ?? null} {tiles} submitted={student.progress.summary.weeks_submitted} expected={student.progress.summary.weeks_expected} />
      <IepGoalScores goals={student.progress.goals} />
    {/if}
    <section class="section" aria-labelledby="iep-months-title">
      <h2 id="iep-months-title">{IepMonthlyText.TITLE}</h2>
      <Card><IepMonthlyTable {studentId} {rows} /></Card>
    </section>
    {#if semesterReports.length > 0}
      <section class="section" aria-labelledby="iep-semester-reports-title">
        <h2 id="iep-semester-reports-title">{IepMonthlyText.SEMESTER_REPORTS}</h2>
        <Card>
          <ul class="semester">
            {#each semesterReports as report (report.item.id)}
              <li>
                <span>{report.title}</span>
                <Badge label={report.item.in_progress ? IepRunningText.IN_PROGRESS : REPORT_STATUS_LABEL[report.item.status]} tone={report.item.in_progress ? BadgeTone.INFO : REPORT_STATUS_TONE[report.item.status]} />
                <a class="link" href={iepReportRoute(studentId, report.item.id)}>{IepRunningText.OPEN}</a>
              </li>
            {/each}
          </ul>
        </Card>
      </section>
    {/if}
  {/if}
{/if}

<style lang="scss">
  .section {
    display: flex;
    flex-direction: column;
    gap: var(--space-3);
  }

  h2 {
    margin: 0;
    font-size: var(--text-md);
  }

  .semester {
    display: flex;
    flex-direction: column;
    gap: var(--space-3);
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .semester li {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--space-3);
  }

  .link {
    color: var(--color-primary);
    font-size: var(--text-sm);
    font-weight: 600;
  }
</style>
