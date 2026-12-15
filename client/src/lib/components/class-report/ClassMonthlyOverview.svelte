<script lang="ts">
  import { untrack } from "svelte";
  import { page } from "$app/state";
  import { EmptyState, ErrorState, InlineLoader, Panel } from "#lib/components/ui/index.ts";
  import { LoadStatus } from "#lib/constants/academic.ts";
  import { ReportProgressText } from "#lib/constants/class-report.ts";
  import { ClassText } from "#lib/constants/copy.ts";
  import { PanelHeading } from "#lib/constants/ui.ts";
  import { ClassReportProgressState } from "#lib/stores/class-report-progress.svelte.ts";
  import { MONTH_NAMES } from "#lib/utils/class-report.ts";
  import { distributionLegend, distributionRows, monthRow } from "#lib/utils/class-report-progress.ts";

  // How many students stand at each level of each subject in the month of the latest report, one bar to a subject. The trend over the months is on the Monthly Report tab.
  const classId = $derived(page.params.id ?? "");
  const asked = $derived(page.url.searchParams.get("month") ?? undefined);
  const overview = $derived(new ClassReportProgressState(classId));

  $effect(() => {
    const current = overview;
    const month = asked;
    untrack(() => void current.load(month));
  });

  const progress = $derived(overview.progress);
  const month = $derived(progress ? monthRow(progress, progress.month) : null);
  const title = $derived(month ? `${ReportProgressText.DISTRIBUTION} · ${MONTH_NAMES[Number(month.month.slice(5, 7)) - 1]}` : ReportProgressText.DISTRIBUTION);
  const rows = $derived(month ? distributionRows(month) : []);
  const legend = $derived(month ? distributionLegend(month) : []);
</script>

{#snippet legendRow()}
  <ul class="legend">
    {#each legend as item (item.name)}
      <li><span class="key tone-{item.tone ?? 'unmarked'}" aria-hidden="true"></span>{item.name}</li>
    {/each}
  </ul>
{/snippet}

<Panel {title} heading={PanelHeading.SECTION} aside={legend.length > 0 ? legendRow : undefined}>
  {#if overview.status === LoadStatus.OK}
    {#if !month || rows.length === 0}
      <EmptyState title={ReportProgressText.NO_REPORTS} />
    {:else}
      <p class="muted">{ReportProgressText.DISTRIBUTION_NOTE}</p>
      <ul class="rows">
        {#each rows as row (row.subjectId)}
          <li class="row">
            <span class="name">{row.name}</span>
            <span class="bar" role="img" aria-label={row.aria}>
              {#each row.parts as part, index (index)}
                {#if part.share > 0}<span class="part tone-{part.tone}" style:width="{part.share}%"></span>{/if}
              {/each}
              {#if row.notMarked > 0}<span class="part tone-unmarked"></span>{/if}
            </span>
            <span class="top">{row.top}</span>
          </li>
        {/each}
      </ul>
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
</Panel>

<style lang="scss">
  .muted {
    margin: 0;
    color: var(--color-text-muted);
    font-size: var(--text-xs);
  }

  .legend {
    display: flex;
    flex-wrap: wrap;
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

  .key {
    width: 0.5rem;
    height: 0.5rem;
    border-radius: 2px;
  }

  .rows {
    display: flex;
    flex-direction: column;
    gap: var(--space-3);
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .row {
    display: grid;
    grid-template-columns: 9.5rem minmax(0, 1fr) 4.5rem;
    align-items: center;
    gap: var(--space-4);

    @include mobile {
      grid-template-columns: minmax(0, 1fr) 4.5rem;

      .bar {
        grid-column: 1 / -1;
        grid-row: 2;
      }
    }
  }

  .bar {
    display: flex;
    gap: 2px;
    height: 1.25rem;
    overflow: hidden;
    border-radius: var(--radius-sm);
  }

  .part {
    height: 100%;
  }

  .tone-low {
    background: var(--color-level-low);
  }

  .tone-mid {
    background: var(--color-border-strong);
  }

  .tone-top {
    background: var(--color-primary);
  }

  .tone-unmarked {
    flex: 1;
    border: 1px dashed var(--color-border);
    box-sizing: border-box;
  }

  .key.tone-unmarked {
    flex: none;
    border-color: var(--color-border-strong);
  }

  .top {
    color: var(--color-text-muted);
    font-size: var(--text-xs);
    font-variant-numeric: tabular-nums;
    text-align: right;
  }
</style>
