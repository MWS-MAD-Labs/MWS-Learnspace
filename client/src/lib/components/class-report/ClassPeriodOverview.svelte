<script lang="ts">
  import { untrack } from "svelte";
  import { page } from "$app/state";
  import IepSummaryCard from "#lib/components/iep/IepSummaryCard.svelte";
  import { EmptyState, ErrorState, InlineLoader, Select } from "#lib/components/ui/index.ts";
  import { LoadStatus } from "#lib/constants/academic.ts";
  import { MidReportText, PERIOD_KIND_CONFIG, PeriodKind, STATUS_LABEL } from "#lib/constants/class-report.ts";
  import { ClassText } from "#lib/constants/copy.ts";
  import { classMidReportRoute } from "#lib/constants/routes.ts";
  import { schoolToday } from "#lib/stores/attendance-day.svelte.ts";
  import { MidReportState } from "#lib/stores/mid-report.svelte.ts";
  import { reportGroups, writtenSentence } from "#lib/utils/class-report.ts";
  import { midActivityProgress, midStudentsComplete } from "#lib/utils/mid-report.ts";

  // How far the students are in each activity of the Mid Semester or the Semester report of the class: a bar for each, under its pillar. The reports have texts and no marks,
  // so this is progress and not a chart of marks.
  let { kind }: { kind: PeriodKind } = $props();

  const classId = $derived(page.params.id ?? "");
  // svelte-ignore state_referenced_locally
  const report = $derived(new MidReportState(classId, schoolToday(), kind));

  $effect(() => {
    const current = report;
    untrack(() => void current.load(null));
  });

  const overview = $derived(report.overview);
  const share = (count: number, total: number) => (total === 0 ? 0 : Math.round((count / total) * 100));
  const rows = $derived((overview?.activities ?? []).map((activity) => ({ id: activity.id, name: activity.name, pillar: activity.pillar, homeroom_held: false, progress: midActivityProgress(overview!, activity.id) })));
  const groups = $derived(reportGroups(rows, () => false, (row) => row.pillar));
  const tiles = $derived(
    overview && report.report
      ? [
          { label: MidReportText.ACTIVITIES_COUNT, value: String(overview.activities.length) },
          { label: MidReportText.STUDENTS_COMPLETE, value: `${midStudentsComplete(overview)} / ${overview.students.length}` },
          { label: MidReportText.OVERVIEW_SEMESTER, value: STATUS_LABEL[report.report.status] },
        ]
      : [],
  );
  const options = $derived(report.semesters.map((semester) => ({ value: semester.id, label: semester.name })));
</script>

{#if report.status === LoadStatus.OK && report.semesters.length === 0}
  <EmptyState title={MidReportText.NO_SEMESTER_FULL} />
{:else if report.status === LoadStatus.OK && report.report && overview}
  <IepSummaryCard name={report.report.semester.name} className={null} {tiles} submitted={midStudentsComplete(overview)} expected={overview.students.length} ringLabel="{MidReportText.STUDENTS_COMPLETE}: {midStudentsComplete(overview)} / {overview.students.length}" />
  <div class="head">
    <div class="pick"><Select id="overview-{kind}-semester" label={MidReportText.OVERVIEW_SEMESTER} hideLabel {options} value={report.semesterId} onchange={(value) => void report.load(value)} /></div>
    <a class="go" href={classMidReportRoute(classId, report.semesterId, kind)}>{MidReportText.OVERVIEW_OPEN} {PERIOD_KIND_CONFIG[kind].title}</a>
  </div>
  <p class="muted">{MidReportText.OVERVIEW_NOTE}</p>
  {#if rows.length === 0}
    <EmptyState title={MidReportText.NO_ACTIVITIES} />
  {:else}
    {#each groups as group (group.key)}
      <h3 class="pillar">{group.label}</h3>
      <ul class="rows">
        {#each group.items as row (row.id)}
          <li class="row">
            <span class="name">{row.name}</span>
            <span class="bar" aria-hidden="true">
              <span class="done" style:width="{share(row.progress.done, row.progress.total)}%"></span>
              <span class="partial" style:width="{share(row.progress.partial, row.progress.total)}%"></span>
            </span>
            <span class="muted">{writtenSentence(row.progress.done, row.progress.total)}</span>
          </li>
        {/each}
      </ul>
    {/each}
  {/if}
{:else if report.status === LoadStatus.FORBIDDEN || report.status === LoadStatus.NOT_FOUND}
  <EmptyState title={ClassText.FORBIDDEN_TITLE} message={ClassText.FORBIDDEN_MESSAGE} />
{:else if report.status === LoadStatus.UNAVAILABLE}
  <ErrorState title={MidReportText.FAILED} onretry={() => report.load(null)} />
{:else}
  <InlineLoader label={MidReportText.LOADING} />
{/if}

<style lang="scss">
  .head {
    display: flex;
    flex-wrap: wrap;
    gap: var(--space-4);
    align-items: center;
    justify-content: space-between;
  }

  .pick {
    min-width: 12rem;
  }

  .go {
    color: var(--color-primary);
    font-size: var(--text-sm);
    font-weight: 600;
    text-decoration: none;

    &:hover {
      text-decoration: underline;
    }
  }

  .muted {
    margin: 0;
    color: var(--color-text-muted);
    font-size: var(--text-sm);
  }

  .pillar {
    margin: var(--space-4) 0 var(--space-2);
    padding-bottom: var(--space-1);
    border-bottom: 2px solid var(--color-primary);
    color: var(--color-primary);
    font-size: var(--text-md);
    font-weight: 700;
  }

  .rows {
    display: flex;
    flex-direction: column;
    gap: var(--space-2);
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .row {
    display: grid;
    grid-template-columns: minmax(8rem, 14rem) 1fr minmax(8rem, auto);
    gap: var(--space-3);
    align-items: center;
  }

  .name {
    font-weight: 500;
  }

  .bar {
    display: flex;
    height: 0.5rem;
    overflow: hidden;
    border-radius: var(--radius-sm);
    background: var(--color-accent);
  }

  .done {
    background: var(--color-success);
  }

  .partial {
    background: var(--color-warning);
  }

  @media (max-width: 40rem) {
    .row {
      grid-template-columns: 1fr;
      gap: var(--space-1);
    }
  }
</style>
