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
  import { monthlyRow, NOT_DONE_SHOWN, periodRow, type ReportsRow } from "#lib/utils/class-reports-overview.ts";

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
  const dateText = (date: string) => new Date(`${date}T00:00:00`).toLocaleDateString("en-GB", { day: "numeric", month: "short" });
</script>

{#if rows.length === 0 && !loading}
  <EmptyState title={ReportsOverviewText.NONE} />
{:else}
  <ul class="reports">
    {#each rows as row (row.key)}
      <li class="report">
        <div class="head">
          <h3><a href={row.href}>{row.title}</a> <span class="period">{row.period}</span></h3>
          <span class="meta">
            <Badge label={STATUS_LABEL[row.status]} tone={statusTone(row.status)} />
            <span class="muted">{row.done} {ReportsOverviewText.OF} {row.total} {ReportsOverviewText.STUDENTS_DONE}</span>
            {#if row.delivery}<span class="muted">{row.delivery.label}{row.delivery.date ? ` ${dateText(row.delivery.date)}` : ""}</span>{/if}
          </span>
        </div>
        {#if row.notDone.length === 0}
          <p class="muted">{ReportsOverviewText.ALL_DONE}</p>
        {:else}
          <ul class="pending" aria-label="{row.title}: {ReportsOverviewText.NOT_DONE_TITLE}">
            {#each row.notDone.slice(0, NOT_DONE_SHOWN) as student (student.id)}
              <li><a href={student.href}>{student.name}</a> <span class="muted">{ReportsOverviewText.MISSING}: {student.missing.join(", ")}</span></li>
            {/each}
            {#if row.notDone.length > NOT_DONE_SHOWN}
              <li><ListPopover id="reports-more-{row.key}" label="+{row.notDone.length - NOT_DONE_SHOWN}" dialogLabel="{row.title}: {ReportsOverviewText.NOT_DONE_TITLE}" groups={[{ items: row.notDone.slice(NOT_DONE_SHOWN).map((student) => ({ label: student.name, hint: student.missing.join(", ") })) }]} /></li>
            {/if}
          </ul>
        {/if}
      </li>
    {/each}
  </ul>
{/if}

<style lang="scss">
  .reports,
  .pending {
    display: flex;
    flex-direction: column;
    gap: var(--space-3);
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .report {
    display: flex;
    flex-direction: column;
    gap: var(--space-2);
    padding: var(--space-3) var(--space-4);
    border: 1px solid var(--color-border);
    border-radius: var(--radius-md);
    background: var(--color-surface);
  }

  .head {
    display: flex;
    flex-wrap: wrap;
    gap: var(--space-2);
    align-items: center;
    justify-content: space-between;
  }

  h3 {
    margin: 0;
    font-size: var(--text-md);
  }

  .period,
  .muted {
    color: var(--color-text-muted);
    font-size: var(--text-sm);
    font-weight: 400;
  }

  .meta {
    display: flex;
    flex-wrap: wrap;
    gap: var(--space-3);
    align-items: center;
  }

  .pending {
    gap: var(--space-1);
  }

  a {
    color: var(--color-primary);
    font-weight: 600;
    text-decoration: none;

    &:hover {
      text-decoration: underline;
    }
  }
</style>
