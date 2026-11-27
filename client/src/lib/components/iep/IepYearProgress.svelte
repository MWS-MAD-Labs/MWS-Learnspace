<script lang="ts">
  import { Card, Select, SegmentedControl } from "#lib/components/ui/index.ts";
  import { IepProgressText } from "#lib/constants/copy.ts";
  import type { IepStudentProgressState } from "#lib/stores/iep-student-progress.svelte.ts";
  import { scoreName } from "#lib/utils/iep-evidence.ts";
  import { ALL_RANGE, filterPoints, monthsOfGoals, type ProgressRange } from "#lib/utils/iep-progress.ts";
  import { monthYearLabel } from "#lib/utils/school-date.ts";
  import { goalTagLabel } from "#lib/utils/iep.ts";
  import ClampedText from "./ClampedText.svelte";
  import GoalTag from "./GoalTag.svelte";
  import IepGoalChart from "./IepGoalChart.svelte";

  // How the goals of the student went over the whole school year, with a choice of the stretch to look at: all of it, a semester, or a month. The
  // goals are told under the chart with the score each stands at.
  let { progress }: { progress: IepStudentProgressState } = $props();

  const data = $derived(progress.data);
  const DEFAULT_GOALS = 6;
  // The goals told under the chart come a page at a time, so a student with many goals does not make a very long page.
  const PAGE = 6;
  let limit = $state(PAGE);
  // When the goal was written: its first and last month, and how many weeks.
  const writtenLabel = (goal: { points: { week_starting: string }[] }) => {
    const first = monthYearLabel(`${goal.points[0]!.week_starting.slice(0, 7)}-01`);
    const last = monthYearLabel(`${goal.points.at(-1)!.week_starting.slice(0, 7)}-01`);
    return `${first === last ? first : `${first} to ${last}`}, ${goal.points.length} ${goal.points.length === 1 ? IepProgressText.WEEK : IepProgressText.WEEKS}`;
  };
  // The colours of the chart, by the place of the goal in the year, the same as in the chart.
  const COLOR_VARS = ["var(--color-primary)", "var(--color-info)", "var(--color-success)", "var(--color-warning)", "var(--color-danger)", "var(--color-text)", "var(--color-text-muted)"];
  let range = $state<ProgressRange>(ALL_RANGE);
  // The goals drawn are those chosen below the title: at first the six latest of the stretch, so the chart is not a tangle of lines.
  let chosen = $state<Set<string> | null>(null);
  const inRange = $derived(data ? filterPoints(data.goals, data.semesters, range) : []);
  const initial = $derived(new Set(inRange.slice(-DEFAULT_GOALS).map((goal) => goal.chain_id)));
  const selected = $derived(chosen ?? initial);
  const shown = $derived(inRange.filter((goal) => selected.has(goal.chain_id)));
  const listed = $derived(shown.slice(0, limit));
  const colorOf = (chain: string) => Math.max(0, (data?.goals ?? []).findIndex((goal) => goal.chain_id === chain));
  const toggle = (chain: string) => {
    const next = new Set(selected);
    if (next.has(chain)) next.delete(chain);
    else next.add(chain);
    chosen = next;
    limit = PAGE;
  };
  const showAll = () => (chosen = new Set(inRange.map((goal) => goal.chain_id)));
  const showLatest = () => (chosen = null);
  const months = $derived(data ? monthsOfGoals(data.goals) : []);
  const stretch = $derived(range.kind === "semester" ? range.id : range.kind === "all" ? "all" : "month");
  const options = $derived([{ value: "all", label: IepProgressText.ALL }, ...(data?.semesters ?? []).map((semester) => ({ value: semester.id, label: semester.name }))]);
  const monthOptions = $derived([{ value: "", label: IepProgressText.ALL_MONTHS }, ...months.map((month) => ({ value: month, label: monthYearLabel(`${month}-01`) }))]);

  // Another stretch has its own goals, so the choice starts again.
  const pickStretch = (value: string) => {
    chosen = null;
    limit = PAGE;
    range = value === "all" ? ALL_RANGE : { kind: "semester", id: value };
  };
  const pickMonth = (value: string) => {
    chosen = null;
    limit = PAGE;
    range = value === "" ? ALL_RANGE : { kind: "month", month: value };
  };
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
      {#if inRange.length === 0}
        <p class="muted">{IepProgressText.NO_POINTS}</p>
      {:else}
        <div class="picks" role="group" aria-label={IepProgressText.LEGEND}>
          {#each inRange as goal (goal.chain_id)}
            <button type="button" class="pick" aria-pressed={selected.has(goal.chain_id)} style="--swatch: {COLOR_VARS[colorOf(goal.chain_id) % COLOR_VARS.length]}" onclick={() => toggle(goal.chain_id)}>
              <span class="swatch" aria-hidden="true"></span>{goalTagLabel(goal.number)}
            </button>
          {/each}
          {#if inRange.length > DEFAULT_GOALS}
            <button type="button" class="more" onclick={showAll}>{IepProgressText.SHOW_ALL}</button>
            <button type="button" class="more" onclick={showLatest}>{IepProgressText.SHOW_LATEST}</button>
          {/if}
        </div>
        <IepGoalChart goals={shown} label={IepProgressText.CHART_LABEL} {colorOf} />
        <dl class="read">
          {#each listed as goal (goal.chain_id)}
            {@const latest = goal.points.at(-1)!}
            <div>
              <dt><GoalTag number={goal.number} /></dt>
              <dd>
                <span class="sentence"><ClampedText text={goal.goal_text} lines={2} /></span>
                <span class="latest">{IepProgressText.LATEST}: {latest.score}/5 {scoreName(latest.score)}{goal.status === "ACHIEVED" ? ` · ${IepProgressText.ACHIEVED}` : ""}</span>
                <span class="latest">{IepProgressText.WRITTEN}: {writtenLabel(goal)}</span>
              </dd>
            </div>
          {/each}
        </dl>
        {#if shown.length > listed.length}
          <button type="button" class="more-goals" onclick={() => (limit += PAGE)}>{IepProgressText.SHOW_MORE_GOALS} ({shown.length - listed.length})</button>
        {/if}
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

  .picks {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--space-2);
  }

  .pick,
  .more {
    padding: var(--space-1) var(--space-3);
    border: 1px solid var(--color-border-subtle);
    border-radius: var(--radius-md);
    background: var(--color-surface-card);
    color: var(--color-text-muted);
    font: inherit;
    font-size: var(--text-sm);
    cursor: pointer;

    &:focus-visible {
      @include focus-ring;
    }
  }

  .pick {
    display: inline-flex;
    align-items: center;
    gap: var(--space-2);

    &[aria-pressed="true"] {
      border-color: var(--swatch);
      color: var(--color-text);
      font-weight: 600;
    }

    &[aria-pressed="false"] .swatch {
      opacity: 0.25;
    }
  }

  .swatch {
    width: 0.7rem;
    height: 0.7rem;
    border-radius: var(--radius-sm);
    background: var(--swatch);
  }

  .more {
    margin-inline-start: auto;
    border-color: transparent;
    color: var(--color-primary);
    font-weight: 600;

    & + .more {
      margin-inline-start: 0;
    }
  }

  .more-goals {
    align-self: center;
    padding: var(--space-1) var(--space-3);
    border: 0;
    background: none;
    color: var(--color-primary);
    font: inherit;
    font-size: var(--text-sm);
    font-weight: 600;
    cursor: pointer;

    &:hover,
    &:focus-visible {
      text-decoration: underline;
      text-underline-offset: 2px;
    }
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
