<script lang="ts">
  import { untrack } from "svelte";
  import ReportTrendChart from "#lib/components/class-report/ReportTrendChart.svelte";
  import { LoadStatus } from "#lib/constants/academic.ts";
  import { ReportProgressText } from "#lib/constants/class-report.ts";
  import { ClassReportProgressState } from "#lib/stores/class-report-progress.svelte.ts";
  import { SUBJECT_COLORS, trendSeries } from "#lib/utils/class-report-progress.ts";

  // The mean level of the class in each subject, month by month; a subject can be turned off. On the Monthly Report tab.
  let { classId }: { classId: string } = $props();
  const overview = $derived(new ClassReportProgressState(classId));

  $effect(() => {
    const current = overview;
    untrack(() => void current.load(undefined));
  });

  const series = $derived(overview.progress ? trendSeries(overview.progress) : []);
  const colorOf = (subjectId: string) => Math.max(0, series.findIndex((row) => row.subjectId === subjectId));
  // The subjects drawn in the trend; all of them until one is turned off.
  let hidden = $state<string[]>([]);
  const shown = $derived(series.filter((row) => !hidden.includes(row.subjectId)));
  const toggle = (subjectId: string) => (hidden = hidden.includes(subjectId) ? hidden.filter((id) => id !== subjectId) : [...hidden, subjectId]);
</script>

{#if overview.status === LoadStatus.OK}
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
{/if}

<style lang="scss">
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
