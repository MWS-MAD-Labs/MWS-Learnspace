<script lang="ts">
  import { untrack } from "svelte";
  import { page } from "$app/state";
  import RecapCharts from "#lib/components/recap/RecapCharts.svelte";
  import RecapPeriodBar from "#lib/components/recap/RecapPeriodBar.svelte";
  import { Download } from "@lucide/svelte";
  import { Button, EmptyState, ErrorState, InlineLoader } from "#lib/components/ui/index.ts";
  import { LoadStatus } from "#lib/constants/academic.ts";
  import { ClassText, RecapText } from "#lib/constants/copy.ts";
  import { ButtonVariant } from "#lib/constants/ui.ts";
  import { AttendanceRecapState } from "#lib/stores/attendance-recap.svelte.ts";
  import { dailyComposition, dailyRates, recapSummary } from "#lib/utils/recap-chart.ts";
  import { ATTENDANCE_STATUS_LABEL, AttendanceStatus } from "#lib/constants/attendance.ts";

  const recap = $derived(new AttendanceRecapState(page.params.id ?? ""));

  // The Overview is a summary: the numbers of the class and the charts; the table of every student is not here.
  const summary = $derived(recap.recap ? recapSummary(recap.recap) : null);
  const counts = $derived(summary ? ([[AttendanceStatus.PRESENT, summary.present], [AttendanceStatus.LATE, summary.late], [AttendanceStatus.SICK, summary.sick], [AttendanceStatus.EXCUSED_ABSENCE, summary.excused], [AttendanceStatus.UNEXCUSED_ABSENCE, summary.unexcused]] as const) : []);
  // load() reads its own state before it awaits; untrack keeps those reads from re-running it.
  $effect(() => {
    const state = recap;
    untrack(() => state.load());
  });
</script>

<section class="recap">
  {#if recap.period.year}
    <div class="toolbar">
      <RecapPeriodBar period={recap.period} />
      <Button label={RecapText.EXPORT} icon={Download} variant={ButtonVariant.OUTLINE} disabled={!recap.canExport} onclick={() => recap.exportCsv()} />
    </div>
  {/if}

  {#if recap.status === LoadStatus.OK}
    {#if recap.truncated}
      <p class="note">{RecapText.TRUNCATED}</p>
    {/if}
    {#if summary && recap.recap && recap.recap.students.length > 0}
      <dl class="tiles" aria-label={RecapText.SUMMARY}>
        <div class="tile rate"><dt>{RecapText.CLASS_RATE}</dt><dd>{summary.rate === null ? "-" : `${summary.rate}%`}</dd></div>
        {#each counts as [status, value] (status)}
          <div class="tile"><dt>{ATTENDANCE_STATUS_LABEL[status]}</dt><dd>{value}</dd></div>
        {/each}
      </dl>
      <RecapCharts rates={dailyRates(recap.recap)} composition={dailyComposition(recap.recap)} />
    {:else if recap.recap}
      <EmptyState title={RecapText.NO_STUDENTS} />
    {/if}

  {:else if recap.status === LoadStatus.INVALID}
    <EmptyState title={recap.message ?? RecapText.NOT_STARTED} />
  {:else if recap.status === LoadStatus.FORBIDDEN}
    <EmptyState title={ClassText.FORBIDDEN_TITLE} message={ClassText.FORBIDDEN_MESSAGE} />
  {:else if recap.status === LoadStatus.NOT_FOUND}
    <EmptyState title={ClassText.NOT_FOUND_TITLE} message={ClassText.NOT_FOUND_MESSAGE} />
  {:else if recap.status === LoadStatus.UNAVAILABLE}
    <ErrorState onretry={() => recap.reload()} />
  {:else}
    <InlineLoader label={RecapText.LOADING} />
  {/if}
</section>

<style lang="scss">
  .tiles {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(8rem, 1fr));
    gap: var(--space-3);
    margin: 0;
  }

  .tile {
    display: flex;
    flex-direction: column;
    gap: var(--space-1);
    padding: var(--space-3) var(--space-4);
    border: 1px solid var(--color-border-subtle);
    border-radius: var(--radius-lg);
    background: var(--color-surface-card);

    dt {
      color: var(--color-text-muted);
      font-size: var(--text-sm);
    }

    dd {
      margin: 0;
      font-family: var(--font-heading);
      font-size: var(--text-xl);
      font-weight: 700;
    }
  }

  .rate {
    border-color: var(--color-primary);
    background: var(--color-primary-soft);
  }

  .recap {
    display: flex;
    flex-direction: column;
    gap: var(--space-4);
  }

  .toolbar {
    display: flex;
    flex-wrap: wrap;
    align-items: flex-end;
    justify-content: space-between;
    gap: var(--space-4);
  }

  .note {
    margin: 0;
    color: var(--color-text-muted);
    font-size: var(--text-sm);
  }
</style>
