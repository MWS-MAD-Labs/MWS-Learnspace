<script lang="ts">
  import { untrack } from "svelte";
  import { page } from "$app/state";
  import { Badge, EmptyState, ListPopover } from "#lib/components/ui/index.ts";
  import { LoadStatus } from "#lib/constants/academic.ts";
  import { PeriodKind, ReportsOverviewText, STATUS_LABEL } from "#lib/constants/class-report.ts";
  import { ClassReportState } from "#lib/stores/class-report.svelte.ts";
  import { MidReportState } from "#lib/stores/mid-report.svelte.ts";
  import { schoolToday } from "#lib/stores/attendance-day.svelte.ts";
  import { readMonth, statusTone } from "#lib/utils/class-report.ts";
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

{#if rows.length === 0 && !loading}
  <EmptyState title={ReportsOverviewText.NONE} />
{:else}
  <ul class="reports">
    {#each rows as row (row.key)}
      <li class="report">
        <div class="head">
          <h3><a href={row.href}>{row.title}</a><span class="period">{row.period}</span></h3>
          <span class="meta">
            {#if row.delivery}<span class="muted">{row.delivery.label}{row.delivery.date ? ` ${dateText(row.delivery.date)}` : ""}</span>{/if}
            <Badge label={STATUS_LABEL[row.status]} tone={statusTone(row.status)} />
          </span>
        </div>
        <div class="progress">
          <span class="bar" role="img" aria-label="{row.done} {ReportsOverviewText.OF} {row.total} {ReportsOverviewText.STUDENTS_DONE}"><span class="fill" style:width="{share(row.done, row.total)}%"></span></span>
          <span class="count"><strong>{row.done}</strong> {ReportsOverviewText.OF} {row.total} {ReportsOverviewText.STUDENTS_DONE}</span>
        </div>
        {#if row.notDone.length === 0}
          <p class="muted done">{ReportsOverviewText.ALL_DONE}</p>
        {:else}
          <div class="todo">
            <span class="label">{ReportsOverviewText.STILL_TO_WRITE}</span>
            <ul class="parts">
              {#each row.parts as part (part.name)}
                <li><a class="part" href={part.href} title="{ReportsOverviewText.OPENS_FIRST} {part.name}">{part.name}<span class="n">{part.count}</span></a></li>
              {/each}
            </ul>
            <ListPopover id="reports-students-{row.key}" label="{row.notDone.length} {ReportsOverviewText.STUDENTS_NOT_DONE}" dialogLabel="{row.title}: {ReportsOverviewText.NOT_DONE_TITLE}" groups={[{ items: row.notDone.map((student) => ({ label: student.name, hint: student.missing.join(", ") })) }]} />
          </div>
        {/if}
      </li>
    {/each}
  </ul>
{/if}

<style lang="scss">
  .reports {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(20rem, 1fr));
    gap: var(--space-4);
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .report {
    display: flex;
    flex-direction: column;
    gap: var(--space-3);
    padding: var(--space-4);
    border: 1px solid var(--color-border);
    border-radius: var(--radius-md);
    background: var(--color-surface);
  }

  .head {
    display: flex;
    flex-wrap: wrap;
    gap: var(--space-2);
    align-items: flex-start;
    justify-content: space-between;
  }

  h3 {
    display: flex;
    flex-direction: column;
    margin: 0;
    font-size: var(--text-md);
  }

  .period,
  .muted {
    margin: 0;
    color: var(--color-text-muted);
    font-size: var(--text-sm);
    font-weight: 400;
  }

  .meta {
    display: flex;
    gap: var(--space-2);
    align-items: center;
  }

  .progress {
    display: flex;
    flex-direction: column;
    gap: var(--space-1);
  }

  .bar {
    display: block;
    height: 0.5rem;
    overflow: hidden;
    border-radius: var(--radius-sm);
    background: var(--color-accent);
  }

  .fill {
    display: block;
    height: 100%;
    background: var(--color-success);
  }

  .count {
    color: var(--color-text-muted);
    font-size: var(--text-sm);
  }

  .count strong {
    color: var(--color-text);
  }

  .todo {
    display: flex;
    flex-direction: column;
    gap: var(--space-2);
    align-items: flex-start;
  }

  .label {
    color: var(--color-text-muted);
    font-size: var(--text-sm);
  }

  .parts {
    display: flex;
    flex-wrap: wrap;
    gap: var(--space-2);
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .part {
    display: inline-flex;
    gap: var(--space-2);
    align-items: center;
    padding: 2px var(--space-3);
    border: 1px solid var(--color-border);
    border-radius: var(--radius-sm);
    background: var(--color-primary-soft);
    font-size: var(--text-sm);
  }

  .n {
    color: var(--color-text-muted);
    font-weight: 400;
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
