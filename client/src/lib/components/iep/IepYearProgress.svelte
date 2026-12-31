<script lang="ts">
  import { ActionsMenu, Badge, Card, EmptyState, Pagination, Select, StatRow, Table } from "#lib/components/ui/index.ts";
  import { IepGoalListText, IepProgressText } from "#lib/constants/copy.ts";
  import type { IepDesignState } from "#lib/stores/iep-design.svelte.ts";
  import { CHART_GOALS, type IepStudentProgressState } from "#lib/stores/iep-student-progress.svelte.ts";
  import { goalMenuItems } from "#lib/utils/iep-goal-table.ts";
  import { GOAL_COLORS, PROGRESS_STATUS, progressColumns, type ProgressRow } from "#lib/utils/iep-progress.ts";
  import { goalTagLabel } from "#lib/utils/iep.ts";
  import type { IepDesign } from "#lib/validation/iep.ts";
  import ClampedText from "./ClampedText.svelte";
  import IepGoalChart from "./IepGoalChart.svelte";
  import IepNoteList from "./IepNoteList.svelte";

  // How the goals of one semester, or of one month of it, are going: which were picked, where each stands, and the scores once there are some.
  let { progress, state, design }: { progress: IepStudentProgressState; state: IepDesignState; design: IepDesign } = $props();

  // What can be done to a goal: reopen an achieved one, read its versions.
  const actionsOf = (row: ProgressRow) => {
    const goal = design.goals.find((item) => item.id === row.goalId);
    return goal ? goalMenuItems(goal, design.can_manage, state) : [];
  };
  const columns = $derived(progressColumns(progress.rows.rows.some((row) => actionsOf(row).length > 0)));
</script>

{#snippet pages()}
  <Pagination id="iep-progress" slice={progress.rows} pageSize={progress.pageSize} onpage={(page) => progress.setPage(page)} onpagesize={(size) => progress.setPageSize(size)} />
{/snippet}

<section class="year" aria-label={IepProgressText.TITLE}>
  <IepNoteList notes={design.notes} {state} canWrite={design.can_write} canManage={design.can_manage} />
  <div class="filters">
    <Select id="iep-progress-semester" label={IepProgressText.SEMESTER} hideLabel options={progress.semesterOptions} value={progress.semesterId ?? ""} onchange={(id) => progress.pickSemester(id)} />
    <Select id="iep-progress-month" label={IepProgressText.MONTH} hideLabel options={progress.monthOptions} value={progress.month ?? ""} onchange={(month) => progress.pickMonth(month)} />
  </div>
  {#if progress.rows.total === 0}
    <EmptyState title={progress.emptyTitle} message={progress.month ? undefined : IepProgressText.NO_GOALS_HINT} />
  {:else}
    <StatRow stats={progress.tiles} label={progress.stretch} />
    <h2>{progress.title}</h2>
    <Table {columns} rows={progress.rows.rows} rowKey={(row) => row.id} caption={progress.title} footer={pages}>
      {#snippet cell(row, column)}
        {#if column.key === "number"}
          {row.shortNumber ?? goalTagLabel(row.number)}
        {:else if column.key === "goal"}
          <ClampedText text={row.text} lines={3} />
        {:else if column.key === "status"}
          <Badge label={PROGRESS_STATUS[row.status].label} tone={PROGRESS_STATUS[row.status].tone} />
        {:else if column.key === "weeks"}
          {row.weeksPicked}
        {:else if column.key === "score"}
          {row.lastScore === null ? IepProgressText.UNKNOWN : `${row.lastScore} ${IepProgressText.OF} 5`}
        {:else}
          {@const items = actionsOf(row)}
          {#if items.length > 0}<ActionsMenu id="iep-goal-actions-{row.id}" label="{IepGoalListText.ROW_ACTIONS}: {row.text}" {items} />{/if}
        {/if}
      {/snippet}
    </Table>
    {#if progress.scored.length === 0}
      <p class="muted">{IepProgressText.CHART_AFTER} {progress.stretch}.</p>
    {:else}
      <Card>
        <section class="chart" aria-labelledby="iep-progress-chart">
          <h2 id="iep-progress-chart">{IepProgressText.CHART_TITLE}</h2>
          <div class="picks" role="group" aria-label={IepProgressText.LEGEND}>
            {#each progress.scored as goal (goal.chain_id)}
              <button type="button" class="pick" aria-pressed={progress.drawn.has(goal.chain_id)} style="--swatch: {GOAL_COLORS[progress.colorOf(goal.chain_id) % GOAL_COLORS.length]}" onclick={() => progress.toggle(goal.chain_id)}>
                <span class="swatch" aria-hidden="true"></span>{goalTagLabel(goal.number, goal.short_number)}
              </button>
            {/each}
            {#if progress.scored.length > CHART_GOALS}
              <button type="button" class="more" onclick={() => progress.drawAll()}>{IepProgressText.SHOW_ALL}</button>
              <button type="button" class="more" onclick={() => progress.drawLatest()}>{IepProgressText.SHOW_LATEST}</button>
            {/if}
          </div>
          <IepGoalChart goals={progress.lines} label={IepProgressText.CHART_LABEL} colorOf={progress.colorOf} />
        </section>
      </Card>
    {/if}
  {/if}
</section>

<style lang="scss">
  .year,
  .chart {
    display: flex;
    flex-direction: column;
    gap: var(--space-4);
  }

  h2 {
    margin: 0;
    font-size: var(--text-md);
    font-weight: 600;
  }

  .filters {
    display: flex;
    flex-wrap: wrap;
    gap: var(--space-3);

    > :global(*) {
      min-width: 11rem;
    }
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

  .muted {
    margin: 0;
    color: var(--color-text-muted);
    font-size: var(--text-sm);
  }
</style>
