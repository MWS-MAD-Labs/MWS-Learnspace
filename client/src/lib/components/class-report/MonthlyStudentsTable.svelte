<script lang="ts">
  import { Button, EmptyState, Panel } from "#lib/components/ui/index.ts";
  import { ClassReportText, MonthlyPageText } from "#lib/constants/class-report.ts";
  import { classMonthlyReportStudentRoute } from "#lib/constants/routes.ts";
  import { ButtonVariant, PanelHeading } from "#lib/constants/ui.ts";
  import { STUDENTS_SHOWN, progressCell } from "#lib/utils/class-monthly-page.ts";
  import type { ReportOverview } from "#lib/validation/class-report.ts";

  // Every student against the parts of the homeroom teacher and every subject, a dot and a word in each cell; the first few students until All Students opens the rest.
  let { classId, overview }: { classId: string; overview: ReportOverview } = $props();

  let all = $state(false);
  const shown = $derived(all ? overview.students : overview.students.slice(0, STUDENTS_SHOWN));
  const legend = [progressCell(undefined), progressCell("PARTIAL" as never), progressCell("DONE" as never)].reverse();
</script>

{#snippet keys()}
  <ul class="legend">
    {#each legend as key (key.dot)}<li><span class="dot {key.dot}" aria-hidden="true"></span>{key.label}</li>{/each}
  </ul>
{/snippet}

<Panel title={ClassReportText.OVERVIEW_TITLE} heading={PanelHeading.SECTION} aside={keys} flush>
  {#if overview.students.length === 0}
    <div class="pad"><EmptyState title={ClassReportText.NO_STUDENTS} /></div>
  {:else}
    <div class="wrap">
      <table>
        <caption>{MonthlyPageText.STUDENTS_CAPTION}</caption>
        <thead>
          <tr>
            <th scope="col">{ClassReportText.STUDENT}</th>
            <th scope="col">{ClassReportText.HOMEROOM}</th>
            {#each overview.subjects as subject (subject.id)}<th scope="col">{subject.name}</th>{/each}
          </tr>
        </thead>
        <tbody>
          {#each shown as row (row.id)}
            <tr>
              <th scope="row"><a href={classMonthlyReportStudentRoute(classId, row.id, overview.month)}>{row.full_name}</a></th>
              {#each [row.homeroom, ...overview.subjects.map((subject) => row.subjects[subject.id])] as state, index (index)}
                {@const cell = progressCell(state)}
                <td><span class="cell" class:muted={cell.dot === "empty"}><span class="dot {cell.dot}" aria-hidden="true"></span>{cell.label}</span></td>
              {/each}
            </tr>
          {/each}
        </tbody>
      </table>
    </div>
    {#if overview.students.length > STUDENTS_SHOWN}
      <div class="foot">
        <span>{shown.length} {MonthlyPageText.OF} {overview.students.length} {MonthlyPageText.SHOWN}</span>
        <Button label={all ? MonthlyPageText.FEWER_STUDENTS : MonthlyPageText.ALL_STUDENTS} variant={ButtonVariant.LINK} onclick={() => (all = !all)} />
      </div>
    {/if}
  {/if}
</Panel>

<style lang="scss">
  .legend {
    display: flex;
    gap: var(--space-4);
    margin: 0;
    padding: 0;
    list-style: none;
    color: var(--color-text-muted);
    font-size: var(--text-xs);

    li {
      display: inline-flex;
      align-items: center;
      gap: var(--space-2);
    }
  }

  .pad {
    padding: 0 var(--space-5) var(--space-5);
  }

  .wrap {
    overflow-x: auto;
  }

  table {
    width: 100%;
    border-collapse: collapse;
  }

  caption {
    @include visually-hidden;
  }

  th,
  td {
    height: 2.75rem;
    padding: 0 var(--space-3);
    border-bottom: 1px solid var(--color-border-subtle);
    text-align: left;
    white-space: nowrap;
  }

  thead th {
    height: 2.5rem;
    background: var(--color-surface-sunken);
    font-weight: 500;
  }

  tbody th {
    font-weight: 400;
  }

  .cell {
    display: inline-flex;
    align-items: center;
    gap: var(--space-2);

    &.muted {
      color: var(--color-text-muted);
    }
  }

  .dot {
    width: 0.375rem;
    height: 0.375rem;
    border-radius: var(--radius-sm);
    box-sizing: border-box;

    &.done {
      background: var(--color-success);
    }

    &.started {
      background: var(--color-warning);
    }

    &.empty {
      border: 1px solid var(--color-border-strong);
    }
  }

  .foot {
    display: flex;
    align-items: center;
    justify-content: space-between;
    height: 3rem;
    padding: 0 var(--space-5);
    color: var(--color-text-muted);
    font-variant-numeric: tabular-nums;
  }
</style>
