<script lang="ts">
  import { Badge, PointList, ScoreMeter } from "#lib/components/ui/index.ts";
  import { IepReportText } from "#lib/constants/copy.ts";
  import { LIMITS } from "#lib/constants/limits.ts";
  import { BadgeTone } from "#lib/constants/ui.ts";
  import { EvidenceSection, scoreName, sectionTitle, weekLabel, weekShortLabel } from "#lib/utils/iep-evidence.ts";
  import { firstPoint, restPoints } from "#lib/utils/points.ts";
  import { goalCount, reportGoalSections, reportWeekNotes, reportWeeksWritten, weekNotes, type ReportWeekNotes } from "#lib/utils/iep-report.ts";
  import type { IepReportSnapshot } from "#lib/validation/iep-report.ts";
  import IepScoringGuide from "./IepScoringGuide.svelte";

  let { snapshot }: { snapshot: IepReportSnapshot } = $props();

  const sections = $derived(reportGoalSections(snapshot));
  const weeks = $derived(reportWeeksWritten(snapshot));
  const notes = $derived(reportWeekNotes(snapshot));
  const scoreText = (score: number) => `${score} ${IepReportText.SCORE_OF} ${LIMITS.IEP_SCORE_MAX}`;
  const scoreLabel = (score: number) => `${IepReportText.SCORE} ${scoreText(score)}`;
  // The parts of the notes of a week, in the order and under the letters of the weekly evidence.
  const parts = (week: ReportWeekNotes) =>
    [
      { id: "strengths", title: sectionTitle(EvidenceSection.STRENGTHS), text: week.strengths },
      { id: "challenges", title: sectionTitle(EvidenceSection.CHALLENGES), text: week.challenges },
    ].filter((part) => part.text.trim() !== "");
</script>

<p class="count">{goalCount(sections.length)}, {weekNotes(weeks)}</p>

{#if sections.length === 0}
  <p class="muted">{IepReportText.NO_ENTRIES}</p>
{/if}

{#snippet score(value: number)}
  <ScoreMeter {value} max={LIMITS.IEP_SCORE_MAX} label={scoreLabel(value)} text="{scoreText(value)}, {scoreName(value)}" />
{/snippet}

{#snippet weekNotesBlock(week: ReportWeekNotes)}
  {#each parts(week) as part (part.id)}
    <section class="part">
      <h4>{part.title}</h4>
      <p class="text">{part.text}</p>
    </section>
  {/each}
  {#if week.home_school_points.length > 0}
    <section class="part">
      <h4>{sectionTitle(EvidenceSection.HOME_SCHOOL)}</h4>
      <PointList points={week.home_school_points} />
    </section>
  {/if}
  {#if week.special_note}
    <section class="part">
      <h4>{IepReportText.SPECIAL_NOTE}</h4>
      <p class="text">{week.special_note}</p>
    </section>
  {/if}
{/snippet}

<div class="report">
  {#each sections as section (section.goal.goal_id)}
    <article class="goal" aria-labelledby="report-goal-{section.goal.goal_id}">
      <header class="goal-head">
        <div class="goal-title">
          <h3 id="report-goal-{section.goal.goal_id}">{firstPoint(section.goal.goal_text)}</h3>
          <PointList points={restPoints(section.goal.goal_text)} />
        </div>
        {#if section.goal.status === "ACHIEVED"}<Badge label={IepReportText.ACHIEVED} tone={BadgeTone.SUCCESS} />{/if}
      </header>
      <dl class="rows">
        <div>
          <dt>{IepReportText.SCORE_LABEL}</dt>
          <dd>{@render score(section.latest.score)}</dd>
        </div>
        <div>
          <dt>{IepReportText.STRATEGY_USED}</dt>
          <dd class="long">{section.latest.strategy_support}</dd>
        </div>
        <div>
          <dt>{IepReportText.HOW_IT_WENT}</dt>
          <dd class="long">{section.latest.response_outcome}</dd>
        </div>
      </dl>
      {#if section.earlier.length > 0}
        <details class="earlier">
          <summary>{IepReportText.EARLIER_WEEKS}</summary>
          {#each section.earlier as entry (entry.entry_id)}
            <dl class="rows week">
              <div>
                <dt title={weekLabel(entry.week_starting)}>{weekShortLabel(entry.week_starting)}</dt>
                <dd>{@render score(entry.score)}</dd>
              </div>
              <div>
                <dt>{IepReportText.HOW_IT_WENT}</dt>
                <dd class="long">{entry.response_outcome}</dd>
              </div>
            </dl>
          {/each}
        </details>
      {/if}
    </article>
  {/each}

  {#if notes.length > 0}
    <article class="notes" aria-labelledby="report-week-notes">
      <h3 id="report-week-notes">{IepReportText.WEEK_NOTES_TITLE}</h3>
      <p class="period" title={weekLabel(notes[0]!.week_starting)}>{weekShortLabel(notes[0]!.week_starting)}</p>
      {@render weekNotesBlock(notes[0]!)}
      {#if notes.length > 1}
        <details class="earlier">
          <summary>{IepReportText.EARLIER_WEEKS}</summary>
          {#each notes.slice(1) as week (week.week_starting)}
            <div class="week-notes">
              <p class="period" title={weekLabel(week.week_starting)}>{weekShortLabel(week.week_starting)}</p>
              {@render weekNotesBlock(week)}
            </div>
          {/each}
        </details>
      {/if}
    </article>
  {/if}

  <details class="guide">
    <summary>{IepReportText.SCORING_GUIDE}</summary>
    <IepScoringGuide titled={false} />
  </details>
</div>

<style lang="scss">
  .count,
  .muted {
    margin: 0;
    color: var(--color-primary);
    font-size: var(--text-sm);
  }

  // One page with its parts apart by a line, all in the one size, with a line of text no longer than one can read at a glance.
  .report {
    display: flex;
    flex-direction: column;
    gap: var(--space-5, var(--space-4));
    padding: var(--space-5, var(--space-4));
    border: 1px solid var(--color-border-subtle);
    border-radius: var(--radius-lg);
    background: var(--color-surface-card);
    font-size: var(--text-sm);
  }

  .goal,
  .notes,
  .guide {
    display: flex;
    flex-direction: column;
    gap: var(--space-3);
  }

  .goal + .goal,
  .goal + .notes,
  .notes + .guide,
  .goal + .guide {
    padding-top: var(--space-5, var(--space-4));
    border-top: 1px solid var(--color-border-subtle);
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

  h4 {
    margin: 0;
    font-size: var(--text-sm);
    font-weight: 700;
  }

  .rows {
    @include iep-detail-list(12rem);
  }

  .rows dd {
    color: var(--color-primary);
    line-height: 1.6;
  }

  .long {
    max-width: 70ch;
    white-space: pre-line;
    overflow-wrap: anywhere;
  }

  .part {
    display: flex;
    flex-direction: column;
    gap: var(--space-1);
    max-width: 70ch;
  }

  .text {
    margin: 0;
    color: var(--color-primary);
    line-height: 1.6;
    white-space: pre-line;
    overflow-wrap: anywhere;
  }

  .part :global(ul),
  .part :global(li) {
    color: var(--color-primary);
    line-height: 1.6;
  }

  .period {
    margin: 0;
    color: var(--color-primary);
    font-weight: 600;
  }

  .earlier summary,
  .guide summary {
    color: var(--color-primary);
    font-weight: 600;
    cursor: pointer;
  }

  .earlier {
    display: flex;
    flex-direction: column;
    gap: var(--space-3);
  }

  .week,
  .week-notes {
    display: flex;
    flex-direction: column;
    gap: var(--space-2);
    padding-top: var(--space-3);
  }
</style>
