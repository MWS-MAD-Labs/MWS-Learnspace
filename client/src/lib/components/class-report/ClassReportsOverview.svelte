<script lang="ts">
  import { untrack } from "svelte";
  import { page } from "$app/state";
  import { EmptyState, Panel } from "#lib/components/ui/index.ts";
  import { LoadStatus } from "#lib/constants/academic.ts";
  import { PeriodKind, ReportsOverviewText } from "#lib/constants/class-report.ts";
  import { PanelHeading } from "#lib/constants/ui.ts";
  import { ClassOverviewText } from "#lib/constants/copy.ts";
  import { ClassReportState } from "#lib/stores/class-report.svelte.ts";
  import { MidReportState } from "#lib/stores/mid-report.svelte.ts";
  import { schoolToday } from "#lib/stores/attendance-day.svelte.ts";
  import { readMonth } from "#lib/utils/class-report.ts";
  import { monthlyRow, periodRow, type ReportsRow } from "#lib/utils/class-reports-overview.ts";

  // The reports that are running for the class now, each with its status, how many students are done, when it goes to the guardians, and who is not done with what is
  // missing, so the teacher sees what is left to do and opens it.
  const classId = $derived(page.params.id ?? "");
  const monthly = $derived(new ClassReportState(classId, readMonth(null)));
  const mid = $derived(new MidReportState(classId, schoolToday(), PeriodKind.MID_SEMESTER));
  const semester = $derived(new MidReportState(classId, schoolToday(), PeriodKind.SEMESTER));

  $effect(() => {
    const states = [monthly, mid, semester] as const;
    untrack(() => {
      void states[0].load();
      void states[1].load(null);
      void states[2].load(null);
    });
  });

  const rows = $derived<ReportsRow[]>([
    ...(monthly.status === LoadStatus.OK && monthly.report && monthly.overview ? [monthlyRow(classId, monthly.report, monthly.overview)] : []),
    ...(mid.status === LoadStatus.OK && mid.report && mid.overview ? [periodRow(PeriodKind.MID_SEMESTER, classId, mid.report, mid.overview)] : []),
    ...(semester.status === LoadStatus.OK && semester.report && semester.overview ? [periodRow(PeriodKind.SEMESTER, classId, semester.report, semester.overview)] : []),
  ]);
  const loading = $derived([monthly, mid, semester].some((state) => state.status === LoadStatus.LOADING));
  const share = (count: number, total: number) => (total === 0 ? 0 : Math.round((count / total) * 100));
  const dateText = (date: string) => new Date(`${date}T00:00:00`).toLocaleDateString("en-GB", { day: "numeric", month: "short" });
</script>

<Panel title={ClassOverviewText.REPORTS} heading={PanelHeading.SECTION}>
  {#if rows.length === 0 && !loading}
    <EmptyState title={ReportsOverviewText.NONE} />
  {:else}
    <ul class="reports">
      {#each rows as row (row.key)}
        <li class="report">
          <div class="head">
            <a class="title" href={row.href}>{row.title} · {row.period}</a>
            {#if row.delivery}<span class="muted">{row.delivery.label}{row.delivery.date ? ` ${dateText(row.delivery.date)}` : ""}</span>{/if}
          </div>
          <span class="count"><strong>{row.done}</strong> {ReportsOverviewText.OF} {row.total} {ReportsOverviewText.STUDENTS_DONE}</span>
          <span class="bar" role="img" aria-label="{row.done} {ReportsOverviewText.OF} {row.total} {ReportsOverviewText.STUDENTS_DONE}"><span class="fill" style:width="{share(row.done, row.total)}%"></span></span>
          {#if row.notDone.length === 0}
            <p class="muted done">{ReportsOverviewText.ALL_DONE}</p>
          {:else}
            <div class="todo">
              <span class="label">{ReportsOverviewText.STILL_TO_WRITE}</span>
              <ul class="parts">
                {#each row.parts as part (part.name)}
                  <li><a class="part" href={part.href} title="{ReportsOverviewText.OPENS_FIRST} {part.name}">{part.name}</a><span class="n">{part.count}</span></li>
                {/each}
              </ul>
            </div>
          {/if}
        </li>
      {/each}
    </ul>
  {/if}
</Panel>

<style lang="scss">
  .reports {
    display: flex;
    flex-direction: column;
    gap: var(--space-6);
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .report {
    display: flex;
    flex-direction: column;
    gap: var(--space-3);
  }

  .report + .report {
    padding-top: var(--space-6);
    border-top: 1px solid var(--color-border-subtle);
  }

  .head {
    display: flex;
    flex-wrap: wrap;
    gap: var(--space-2);
    align-items: baseline;
    justify-content: space-between;
  }

  .muted {
    margin: 0;
    color: var(--color-text-muted);
    font-size: var(--text-xs);
  }

  .count {
    color: var(--color-text-muted);
    font-variant-numeric: tabular-nums;

    strong {
      color: var(--color-text);
      font-size: 1.75rem;
      font-weight: 500;
      line-height: 1.1;
    }
  }

  .bar {
    display: block;
    height: 0.375rem;
    overflow: hidden;
    border-radius: var(--radius-sm);
    background: var(--color-level-low);
  }

  .fill {
    display: block;
    height: 100%;
    background: var(--color-primary);
  }

  .todo {
    display: flex;
    flex-direction: column;
    gap: var(--space-1);
  }

  .label {
    color: var(--color-text-muted);
    font-size: var(--text-xs);
  }

  .parts {
    display: flex;
    flex-direction: column;
    margin: 0;
    padding: 0;
    list-style: none;

    li {
      display: flex;
      justify-content: space-between;
      gap: var(--space-3);
      padding: var(--space-2) 0;
      border-bottom: 1px solid var(--color-border-subtle);

      &:last-child {
        border-bottom: 0;
      }
    }
  }

  .n {
    color: var(--color-text-muted);
    font-variant-numeric: tabular-nums;
  }

  a {
    color: var(--color-primary);
    font-weight: 600;
    text-decoration: none;

    &:hover {
      text-decoration: underline;
    }
  }

  .done {
    color: var(--color-success);
  }
</style>
