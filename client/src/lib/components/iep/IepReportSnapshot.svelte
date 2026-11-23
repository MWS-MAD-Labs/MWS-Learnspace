<script lang="ts">
  import { Badge, PointList, ScoreMeter } from "#lib/components/ui/index.ts";
  import { IepReportText } from "#lib/constants/copy.ts";
  import { LIMITS } from "#lib/constants/limits.ts";
  import { BadgeTone } from "#lib/constants/ui.ts";
  import { weekLabel, weekShortLabel } from "#lib/utils/iep-evidence.ts";
  import { firstPoint, restPoints } from "#lib/utils/points.ts";
  import { goalCount, reportGoalSections, reportWeekNotes, reportWeeksWritten, weekNotes, type ReportWeekNotes } from "#lib/utils/iep-report.ts";
  import type { IepReportSnapshot } from "#lib/validation/iep-report.ts";

  let { snapshot }: { snapshot: IepReportSnapshot } = $props();

  const sections = $derived(reportGoalSections(snapshot));
  const weeks = $derived(reportWeeksWritten(snapshot));
  const scoreText = (score: number) => `${score} ${IepReportText.SCORE_OF} ${LIMITS.IEP_SCORE_MAX}`;
  const scoreLabel = (score: number) => `${IepReportText.SCORE} ${scoreText(score)}`;
  const notes = $derived(reportWeekNotes(snapshot));
  // What went well, what needs support, and what to do at home. A point nobody wrote is left out.
  const points = (week: ReportWeekNotes) =>
    [
      { label: IepReportText.WENT_WELL, text: week.strengths },
      { label: IepReportText.NEEDS_SUPPORT, text: week.challenges },
    ].filter((point) => point.text.trim() !== "");
</script>

<p class="count">{goalCount(sections.length)}, {weekNotes(weeks)}</p>

{#if sections.length === 0}
  <p class="muted">{IepReportText.NO_ENTRIES}</p>
{/if}
{#each sections as section (section.goal.goal_id)}
  <article class="card" aria-labelledby="report-goal-{section.goal.goal_id}">
    <header class="goal-head">
      <div class="goal-title">
        <h3 id="report-goal-{section.goal.goal_id}">{firstPoint(section.goal.goal_text)}</h3>
        <PointList points={restPoints(section.goal.goal_text)} />
      </div>
      {#if section.goal.status === "ACHIEVED"}<Badge label={IepReportText.ACHIEVED} tone={BadgeTone.SUCCESS} />{/if}
    </header>
    <ScoreMeter value={section.latest.score} max={LIMITS.IEP_SCORE_MAX} label={scoreLabel(section.latest.score)} text={scoreText(section.latest.score)} />
    <div class="story">
      <p class="label">{IepReportText.HOW_IT_WENT}</p>
      <p class="narrative">{section.latest.response_outcome}</p>
    </div>
    {#if section.earlier.length > 0}
      <details class="earlier">
        <summary>{IepReportText.EARLIER_WEEKS}</summary>
        {#each section.earlier as entry (entry.entry_id)}
          <div class="week">
            <p class="period" title={weekLabel(entry.week_starting)}>{weekShortLabel(entry.week_starting)}</p>
            <ScoreMeter value={entry.score} max={LIMITS.IEP_SCORE_MAX} label={scoreLabel(entry.score)} text={scoreText(entry.score)} compact />
            <p class="narrative">{entry.response_outcome}</p>
          </div>
        {/each}
      </details>
    {/if}
  </article>
{/each}

{#if notes.length > 0}
  <article class="card" aria-labelledby="report-week-notes">
    <header class="goal-head"><h3 id="report-week-notes">{IepReportText.WEEK_NOTES_TITLE}</h3></header>
    {#each notes as week, index (week.week_starting)}
      <div class="week">
        <p class="period" title={weekLabel(week.week_starting)}>{weekShortLabel(week.week_starting)}</p>
        <ul class="points">
          {#each points(week) as point (point.label)}
            <li>
              <p class="label">{point.label}</p>
              <p class="text">{point.text}</p>
            </li>
          {/each}
          {#if week.home_school_points.length > 0}
            <li>
              <p class="label">{IepReportText.AT_HOME}</p>
              <PointList points={week.home_school_points} />
            </li>
          {/if}
          {#if week.special_note}
            <li>
              <p class="label">{IepReportText.SPECIAL_NOTE}</p>
              <p class="text">{week.special_note}</p>
            </li>
          {/if}
        </ul>
        {#if index === 0 && notes.length > 1}<p class="label">{IepReportText.EARLIER_WEEKS}</p>{/if}
      </div>
    {/each}
  </article>
{/if}

<style lang="scss">
  .count,
  .muted {
    margin: 0;
    color: var(--color-primary);
    font-size: var(--text-sm);
  }

  .card {
    display: flex;
    flex-direction: column;
    gap: var(--space-4);
    padding: var(--space-5, var(--space-4));
    border: 1px solid var(--color-border-subtle);
    border-radius: var(--radius-md);
    background: var(--color-surface-card);
  }

  .goal-head {
    display: flex;
    flex-wrap: wrap;
    align-items: flex-start;
    justify-content: space-between;
    gap: var(--space-3);
  }

  .goal-title {
    display: flex;
    flex: 1 1 14rem;
    flex-direction: column;
    gap: var(--space-2);
    min-width: 0;
  }

  h3 {
    margin: 0;
    color: var(--color-primary);
    font-size: var(--text-sm);
    font-weight: 700;
    overflow-wrap: anywhere;
  }

  .story {
    display: flex;
    flex-direction: column;
    gap: var(--space-1);
    max-width: 48rem;
  }

  .label {
    display: flex;
    align-items: center;
    gap: var(--space-1);
    margin: 0;
    color: var(--color-text-muted);
    font-size: var(--text-sm);
    font-weight: 600;
  }

  .narrative {
    margin: 0;
    color: var(--color-primary);
    font-size: var(--text-sm);
    line-height: 1.5;
    overflow-wrap: anywhere;
  }

  .points {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: var(--space-4);
    margin: 0;
    padding: 0;
    list-style: none;

    @include mobile {
      grid-template-columns: minmax(0, 1fr);
    }
  }

  .points li {
    display: flex;
    flex-direction: column;
    gap: var(--space-1);
    padding-top: var(--space-3);
    border-top: 1px solid var(--color-border-subtle);
  }

  .text {
    margin: 0;
    color: var(--color-primary);
    font-size: var(--text-sm);
    line-height: 1.5;
    overflow-wrap: anywhere;
  }

  .earlier summary {
    color: var(--color-primary);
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

  .period {
    margin: 0;
    color: var(--color-primary);
    font-size: var(--text-sm);
    font-weight: 600;
  }

</style>
