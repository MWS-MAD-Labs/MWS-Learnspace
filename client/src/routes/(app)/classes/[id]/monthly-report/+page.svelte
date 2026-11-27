<script lang="ts">
  import { untrack } from "svelte";
  import { goto } from "$app/navigation";
  import { page } from "$app/state";
  import IepDocSection from "#lib/components/iep/IepDocSection.svelte";
  import IepSummaryCard from "#lib/components/iep/IepSummaryCard.svelte";
  import ReportAttention from "#lib/components/class-report/ReportAttention.svelte";
  import ReportLevelDistribution from "#lib/components/class-report/ReportLevelDistribution.svelte";
  import ReportTrendChart from "#lib/components/class-report/ReportTrendChart.svelte";
  import { EmptyState, ErrorState, InlineLoader, Select } from "#lib/components/ui/index.ts";
  import { LoadStatus } from "#lib/constants/academic.ts";
  import { ReportProgressText, STATUS_LABEL } from "#lib/constants/class-report.ts";
  import { ClassText } from "#lib/constants/copy.ts";
  import { classMonthlyReportRoute } from "#lib/constants/routes.ts";
  import { ClassReportProgressState } from "#lib/stores/class-report-progress.svelte.ts";
  import { useReportReview } from "#lib/stores/class-report-review-context.ts";
  import { monthLabel } from "#lib/utils/class-report.ts";
  import { SUBJECT_COLORS, monthOptions, monthRow, trendSeries } from "#lib/utils/class-report-progress.ts";

  const classId = $derived(page.params.id ?? "");
  const asked = $derived(page.url.searchParams.get("month") ?? undefined);
  const review = useReportReview();
  const overview = $derived(new ClassReportProgressState(classId));

  $effect(() => {
    const current = overview;
    const month = asked;
    void review?.changes;
    untrack(() => void current.load(month));
  });

  const progress = $derived(overview.progress);
  const month = $derived(progress ? monthRow(progress, progress.month) : null);
  const series = $derived(progress ? trendSeries(progress) : []);
  const colorOf = (subjectId: string) => Math.max(0, series.findIndex((row) => row.subjectId === subjectId));
  // The subjects drawn in the trend; all of them until one is turned off.
  let hidden = $state<string[]>([]);
  const shown = $derived(series.filter((row) => !hidden.includes(row.subjectId)));
  const toggle = (subjectId: string) => (hidden = hidden.includes(subjectId) ? hidden.filter((id) => id !== subjectId) : [...hidden, subjectId]);
  const tiles = $derived(
    progress?.completion
      ? [
          { label: ReportProgressText.STUDENTS_DONE, value: `${progress.completion.students_done} ${ReportProgressText.OF} ${progress.completion.students}` },
          { label: ReportProgressText.SUBJECTS_DONE, value: `${progress.completion.subjects_done} ${ReportProgressText.OF} ${progress.completion.subjects}` },
          { label: ReportProgressText.STATUS, value: STATUS_LABEL[progress.completion.status] },
        ]
      : [],
  );
</script>

{#if overview.status === LoadStatus.OK && progress}
  {#if progress.months.length === 0 || !progress.month}
    <EmptyState title={ReportProgressText.NO_REPORTS} />
  {:else}
    {#if progress.completion}
      <IepSummaryCard name={monthLabel(progress.month)} className={null} {tiles} submitted={progress.completion.students_done} expected={progress.completion.students} ringLabel="{ReportProgressText.STUDENTS_DONE}: {progress.completion.students_done} {ReportProgressText.OF} {progress.completion.students}" />
    {/if}
    <IepDocSection plain id="report-distribution" number={1} title={ReportProgressText.DISTRIBUTION}>
      <div class="month">
        <Select id="overview-month" label={ReportProgressText.MONTH} options={monthOptions(progress)} value={progress.month} onchange={(value) => goto(classMonthlyReportRoute(classId, value), { replaceState: true })} />
      </div>
      <p class="muted">{ReportProgressText.DISTRIBUTION_NOTE}</p>
      {#if month}<ReportLevelDistribution {month} />{/if}
    </IepDocSection>
    <IepDocSection plain id="report-trend" number={2} title={ReportProgressText.TREND}>
      <p class="muted">{ReportProgressText.TREND_NOTE}</p>
      {#if series.length === 0}
        <p class="muted">{ReportProgressText.NO_POINTS}</p>
      {:else}
        <div class="picks" role="group" aria-label={ReportProgressText.LEGEND}>
          {#each series as row (row.subjectId)}
            <button type="button" class="pick" aria-pressed={!hidden.includes(row.subjectId)} style="--swatch: {SUBJECT_COLORS[colorOf(row.subjectId) % SUBJECT_COLORS.length]}" onclick={() => toggle(row.subjectId)}>
              <span class="swatch" aria-hidden="true"></span>{row.name}
            </button>
          {/each}
        </div>
        <ReportTrendChart series={shown} {colorOf} />
      {/if}
    </IepDocSection>
    <IepDocSection plain id="report-attention" number={3} title={ReportProgressText.ATTENTION}>
      <p class="muted">{ReportProgressText.ATTENTION_NOTE}</p>
      {#if progress.attention.length === 0}
        <p class="muted">{ReportProgressText.ATTENTION_NONE}</p>
      {:else}
        <ReportAttention {classId} month={progress.month} attention={progress.attention} />
      {/if}
    </IepDocSection>
  {/if}
{:else if overview.status === LoadStatus.FORBIDDEN}
  <EmptyState title={ClassText.FORBIDDEN_TITLE} message={ClassText.FORBIDDEN_MESSAGE} />
{:else if overview.status === LoadStatus.NOT_FOUND}
  <EmptyState title={ClassText.NOT_FOUND_TITLE} message={ClassText.NOT_FOUND_MESSAGE} />
{:else if overview.status === LoadStatus.UNAVAILABLE}
  <ErrorState title={ReportProgressText.FAILED} onretry={() => overview.load(asked)} />
{:else}
  <InlineLoader label={ReportProgressText.LOADING} />
{/if}

<style lang="scss">
  .month {
    max-width: 16rem;
  }

  .muted {
    margin: 0;
    color: var(--color-text-muted);
    font-size: var(--text-sm);
  }

  .picks {
    display: flex;
    flex-wrap: wrap;
    gap: var(--space-2);
  }

  .pick {
    display: inline-flex;
    align-items: center;
    gap: var(--space-2);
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
    width: 0.6rem;
    height: 0.6rem;
    border-radius: var(--radius-sm);
    background: var(--swatch);
  }
</style>
