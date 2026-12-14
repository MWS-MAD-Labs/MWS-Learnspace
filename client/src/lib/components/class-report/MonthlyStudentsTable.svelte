<script lang="ts">
  import { Button, EmptyState, Panel } from "#lib/components/ui/index.ts";
  import { ClassReportText, MonthlyPageText } from "#lib/constants/class-report.ts";
  import { classMonthlyReportStudentRoute } from "#lib/constants/routes.ts";
  import { ButtonVariant, PanelHeading } from "#lib/constants/ui.ts";
  import type { NarrativeStatus } from "#lib/constants/class-narrative.ts";
  import { STUDENTS_SHOWN, narrativeCell, photoCell, studentStatus } from "#lib/utils/class-monthly-page.ts";
  import type { ReportOverview } from "#lib/validation/class-report.ts";

  // Every student with where the narrative of the class stands and their highlight photos, a dot and a word in each cell; the first few students until
  // All Students opens the rest. The words of the report come from the narrative, so there is no column per subject.
  let { classId, overview, narrativeStatus }: { classId: string; overview: ReportOverview; narrativeStatus: NarrativeStatus | null | undefined } = $props();

  let all = $state(false);
  const shown = $derived(all ? overview.students : overview.students.slice(0, STUDENTS_SHOWN));
  const narrative = $derived(narrativeCell(narrativeStatus));
</script>

<Panel title={ClassReportText.OVERVIEW_TITLE} heading={PanelHeading.SECTION} flush>
  {#if overview.students.length === 0}
    <div class="pad"><EmptyState title={ClassReportText.NO_STUDENTS} /></div>
  {:else}
    <div class="wrap">
      <table>
        <caption>{MonthlyPageText.STUDENTS_CAPTION}</caption>
        <thead>
          <tr>
            <th scope="col">{MonthlyPageText.NIS}</th>
            <th scope="col">{ClassReportText.STUDENT}</th>
            <th scope="col">{MonthlyPageText.NARRATIVE}</th>
            <th scope="col">{MonthlyPageText.HIGHLIGHTS}</th>
            <th scope="col">{MonthlyPageText.STATUS}</th>
          </tr>
        </thead>
        <tbody>
          {#each shown as row (row.id)}
            {@const status = studentStatus(row, narrativeStatus)}
            <tr>
              <td>{row.nis ?? "—"}</td>
              <th scope="row"><a href={classMonthlyReportStudentRoute(classId, row.id, overview.month)}>{row.full_name}</a></th>
              {#each [narrative, photoCell(row.photos)] as cell, index (index)}
                <td><span class="cell" class:muted={cell.dot === "empty"}><span class="dot {cell.dot}" aria-hidden="true"></span>{cell.label}</span></td>
              {/each}
              <td><span class="cell"><span class="dot {status.dot}" aria-hidden="true"></span>{status.label}</span></td>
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

    &.missing {
      background: var(--color-danger);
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
