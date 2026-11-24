<script lang="ts">
  import { onMount } from "svelte";
  import { page } from "$app/state";
  import IepMonthWeeks from "#lib/components/iep/IepMonthWeeks.svelte";
  import { Badge, Card, ErrorState, InlineLoader } from "#lib/components/ui/index.ts";
  import { LoadStatus } from "#lib/constants/academic.ts";
  import { IepMonthlyText, IepReportText, IepRunningText, IepText } from "#lib/constants/copy.ts";
  import { iepMonthRoute, iepMonthlyRoute, iepReportRoute } from "#lib/constants/routes.ts";
  import { BadgeTone } from "#lib/constants/ui.ts";
  import { schoolToday } from "#lib/stores/attendance-day.svelte.ts";
  import { IepRunningReportsState } from "#lib/stores/iep-running-reports.svelte.ts";
  import { useIepStudent } from "#lib/stores/iep-student-context.ts";
  import { REPORT_STATUS_LABEL, REPORT_STATUS_TONE } from "#lib/utils/iep-report.ts";
  import { monthNeighbours, monthRows, monthWeekRows } from "#lib/utils/iep-running.ts";

  // One month by its weeks: the monthly report on top, then each week of the month, with a place for the week that has no report yet.
  const studentId = page.params.id ?? "";
  const month = page.params.month ?? "";
  const student = useIepStudent();
  const design = $derived(student.design);
  const running = new IepRunningReportsState(studentId);
  const today = $derived(schoolToday());
  const weeks = $derived(monthWeekRows(student.calendar, student.plans, month, today));
  const near = $derived(monthNeighbours(student.calendar, month));
  const row = $derived(monthRows(student.calendar, running.items).find((item) => item.month === month) ?? null);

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
    <section class="page">
      <header class="bar">
        <a class="back" href={iepMonthlyRoute(studentId)}>{IepMonthlyText.BACK}</a>
        <div class="moves">
          {#if near.previous}<a class="move" href={iepMonthRoute(studentId, near.previous)} rel="prev">{IepMonthlyText.PREVIOUS}</a>{:else}<span></span>{/if}
          <h2>{row?.label ?? month}</h2>
          {#if near.next}<a class="move" href={iepMonthRoute(studentId, near.next)} rel="next">{IepMonthlyText.NEXT}</a>{:else}<span></span>{/if}
        </div>
        <div class="monthly">
          <span class="label">{IepMonthlyText.MONTHLY_REPORT}</span>
          {#if row?.item}
            {#if row.item.in_progress}
              <Badge label={IepRunningText.IN_PROGRESS} tone={BadgeTone.INFO} />
            {:else}
              <Badge label={REPORT_STATUS_LABEL[row.item.status]} tone={REPORT_STATUS_TONE[row.item.status]} />
            {/if}
            <a class="link" href={iepReportRoute(studentId, row.item.id)}>{IepMonthlyText.OPEN_REPORT}</a>
          {:else}
            <Badge label={IepRunningText.NO_REPORT} tone={BadgeTone.NEUTRAL} />
          {/if}
        </div>
      </header>
      <Card><IepMonthWeeks {studentId} rows={weeks} /></Card>
    </section>
  {/if}
{/if}

<style lang="scss">
  .page {
    display: flex;
    flex-direction: column;
    gap: var(--space-4);
  }

  .bar {
    display: flex;
    flex-direction: column;
    gap: var(--space-2);
  }

  h2 {
    margin: 0;
    font-size: var(--text-lg);
  }

  .moves {
    display: grid;
    grid-template-columns: 1fr auto 1fr;
    align-items: baseline;
    gap: var(--space-3);

    .move:last-child {
      justify-self: end;
    }
  }

  .back,
  .move,
  .link {
    color: var(--color-primary);
    font-size: var(--text-sm);
    font-weight: 600;
  }

  .monthly {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--space-3);
  }

  .label {
    color: var(--color-text-muted);
    font-size: var(--text-sm);
  }
</style>
