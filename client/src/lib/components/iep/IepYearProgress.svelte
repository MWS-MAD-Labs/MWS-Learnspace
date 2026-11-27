<script lang="ts">
  import { Card, Select, SegmentedControl } from "#lib/components/ui/index.ts";
  import { IepProgressText } from "#lib/constants/copy.ts";
  import type { IepStudentProgressState } from "#lib/stores/iep-student-progress.svelte.ts";
  import { scoreName } from "#lib/utils/iep-evidence.ts";
  import { ALL_RANGE, filterPoints, monthsOfGoals, type ProgressRange } from "#lib/utils/iep-progress.ts";
  import { monthYearLabel } from "#lib/utils/school-date.ts";
  import GoalTag from "./GoalTag.svelte";
  import IepGoalChart from "./IepGoalChart.svelte";

  // How the goals of the student went over the whole school year, with a choice of the stretch to look at: all of it, a semester, or a month. The
  // goals are told under the chart with the score each stands at.
  let { progress }: { progress: IepStudentProgressState } = $props();

  const data = $derived(progress.data);
  let range = $state<ProgressRange>(ALL_RANGE);
  const shown = $derived(data ? filterPoints(data.goals, data.semesters, range) : []);
  const months = $derived(data ? monthsOfGoals(data.goals) : []);
  const stretch = $derived(range.kind === "semester" ? range.id : range.kind === "all" ? "all" : "month");
  const options = $derived([{ value: "all", label: IepProgressText.ALL }, ...(data?.semesters ?? []).map((semester) => ({ value: semester.id, label: semester.name }))]);
  const monthOptions = $derived([{ value: "", label: IepProgressText.ALL_MONTHS }, ...months.map((month) => ({ value: month, label: monthYearLabel(`${month}-01`) }))]);

  const pickStretch = (value: string) => (range = value === "all" ? ALL_RANGE : { kind: "semester", id: value });
  const pickMonth = (value: string) => (range = value === "" ? ALL_RANGE : { kind: "month", month: value });
</script>

{#if data}
  <Card>
    <section class="year" aria-labelledby="overview-chart">
      <header class="head">
        <h2 id="overview-chart">{IepProgressText.CHART_TITLE}</h2>
        <div class="filters">
          <SegmentedControl id="overview-range" legend={IepProgressText.FILTER} {options} value={stretch === "month" ? "" : stretch} onchange={pickStretch} />
          <div class="month"><Select id="overview-month" label={IepProgressText.MONTH} options={monthOptions} value={range.kind === "month" ? range.month : ""} onchange={pickMonth} /></div>
        </div>
      </header>
      {#if shown.length === 0}
        <p class="muted">{IepProgressText.NO_POINTS}</p>
      {:else}
        <IepGoalChart goals={shown} label={IepProgressText.CHART_LABEL} />
        <dl class="read">
          {#each shown as goal (goal.chain_id)}
            {@const latest = goal.points.at(-1)!}
            <div>
              <dt><GoalTag number={goal.number} /></dt>
              <dd>
                <span class="sentence">{goal.goal_text}</span>
                <span class="latest">{IepProgressText.LATEST}: {latest.score}/5 {scoreName(latest.score)}{goal.status === "ACHIEVED" ? ` · ${IepProgressText.ACHIEVED}` : ""}</span>
              </dd>
            </div>
          {/each}
        </dl>
      {/if}
    </section>
  </Card>
{/if}

<style lang="scss">
  .year {
    display: flex;
    flex-direction: column;
    gap: var(--space-4);
  }

  .head {
    display: flex;
    flex-wrap: wrap;
    align-items: flex-end;
    justify-content: space-between;
    gap: var(--space-3);
  }

  h2 {
    margin: 0;
    font-size: var(--text-md);
    font-weight: 600;
  }

  .filters {
    display: flex;
    flex-wrap: wrap;
    align-items: flex-end;
    gap: var(--space-3);
  }

  .month {
    min-width: 11rem;
  }

  .muted {
    margin: 0;
    color: var(--color-text-muted);
    font-size: var(--text-sm);
  }

  .read {
    display: grid;
    gap: var(--space-3);
    margin: 0;
    font-size: var(--text-sm);

    > div {
      display: grid;
      grid-template-columns: 6rem minmax(0, 1fr);
      align-items: start;
      gap: var(--space-3);

      @include mobile {
        grid-template-columns: minmax(0, 1fr);
        gap: var(--space-1);
      }
    }

    dt,
    dd {
      margin: 0;
    }

    dd {
      display: flex;
      flex-direction: column;
      gap: var(--space-1);
    }
  }

  .sentence {
    @include goal-sentence(var(--text-sm));
  }

  .latest {
    color: var(--color-text-muted);
  }
</style>
