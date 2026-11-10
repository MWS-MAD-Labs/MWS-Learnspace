<script lang="ts">
  import { Badge } from "#lib/components/ui/index.ts";
  import { IepReportText } from "#lib/constants/copy.ts";
  import { LIMITS } from "#lib/constants/limits.ts";
  import { BadgeTone } from "#lib/constants/ui.ts";
  import { weekLabel, weekShortLabel } from "#lib/utils/iep-evidence.ts";
  import { goalCount, reportGoalSections, reportWeeksWritten, weekNotes, type ReportEntry } from "#lib/utils/iep-report.ts";
  import type { IepReportSnapshot } from "#lib/validation/iep-report.ts";

  let { snapshot, className = null }: { snapshot: IepReportSnapshot; className?: string | null } = $props();

  const sections = $derived(reportGoalSections(snapshot));
  const weeks = $derived(reportWeeksWritten(snapshot));
  const lines = (entry: ReportEntry) => [
    { label: IepReportText.HOW_IT_WENT, text: entry.response_outcome },
    { label: IepReportText.WENT_WELL, text: entry.strengths },
    { label: IepReportText.NEEDS_SUPPORT, text: entry.support_needs },
    { label: IepReportText.AT_HOME, text: entry.home_school_connection },
  ];
</script>

<section class="summary" aria-labelledby="report-student">
  <h2 id="report-student">{snapshot.student.full_name}</h2>
  <p class="muted">{#if className}{className}, {/if}{goalCount(sections.length)}, {weekNotes(weeks)}</p>
</section>

{#if sections.length === 0}
  <p class="muted">{IepReportText.NO_ENTRIES}</p>
{/if}
{#each sections as section (section.goal.goal_id)}
  <article class="card" aria-labelledby="report-goal-{section.goal.goal_id}">
    <header class="goal-head">
      <h3 id="report-goal-{section.goal.goal_id}">{section.goal.goal_text}</h3>
      <p class="tags">
        <Badge label="{IepReportText.SCORE} {section.latest.score} {IepReportText.SCORE_OF} {LIMITS.IEP_SCORE_MAX}" tone={BadgeTone.PRIMARY} />
        {#if section.goal.status === "ACHIEVED"}<Badge label={IepReportText.ACHIEVED} tone={BadgeTone.SUCCESS} />{/if}
      </p>
    </header>
    <dl>
      {#each lines(section.latest) as line (line.label)}
        <div><dt>{line.label}</dt><dd>{line.text}</dd></div>
      {/each}
    </dl>
    {#if section.earlier.length > 0}
      <details class="earlier">
        <summary>{IepReportText.EARLIER_WEEKS}</summary>
        {#each section.earlier as entry (entry.entry_id)}
          <div class="week">
            <p class="period" title={weekLabel(entry.week_starting)}>{weekShortLabel(entry.week_starting)}, {IepReportText.SCORE} {entry.score} {IepReportText.SCORE_OF} {LIMITS.IEP_SCORE_MAX}</p>
            <dl>
              {#each lines(entry) as line (line.label)}
                <div><dt>{line.label}</dt><dd>{line.text}</dd></div>
              {/each}
            </dl>
          </div>
        {/each}
      </details>
    {/if}
  </article>
{/each}

<style lang="scss">
  .summary {
    display: flex;
    flex-direction: column;
    gap: var(--space-1);
  }

  h2 {
    margin: 0;
    font-size: var(--text-lg);
  }

  .goal-head {
    display: flex;
    flex-wrap: wrap;
    align-items: flex-start;
    justify-content: space-between;
    gap: var(--space-3);
  }

  .tags {
    display: flex;
    gap: var(--space-2);
    margin: 0;
  }

  .earlier summary {
    cursor: pointer;
    font-size: var(--text-sm);
    font-weight: 600;
  }

  .week {
    display: flex;
    flex-direction: column;
    gap: var(--space-2);
    padding-top: var(--space-3);
  }

  .card {
    display: flex;
    flex-direction: column;
    gap: var(--space-2);
    padding: var(--space-4);
    border: 1px solid var(--color-border-subtle);
    border-radius: var(--radius-md);
    background: var(--color-surface-card);
  }

  h3 {
    margin: 0;
    font-size: var(--text-md);
    overflow-wrap: anywhere;
  }

  .period {
    margin: 0;
    color: var(--color-text-muted);
    font-size: var(--text-xs);
    font-weight: 600;
  }

  .muted {
    margin: 0;
    color: var(--color-text-muted);
    font-size: var(--text-sm);
  }

  dl {
    @include iep-detail-list;
  }
</style>
