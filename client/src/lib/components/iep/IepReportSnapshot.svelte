<script lang="ts">
  import { PointList } from "#lib/components/ui/index.ts";
  import { IepReportText } from "#lib/constants/copy.ts";
  import { EvidenceSection, sectionTitle, weekLabel, weekShortLabel } from "#lib/utils/iep-evidence.ts";
  import { firstPoint, restPoints } from "#lib/utils/points.ts";
  import { goalCount, goalScores, reportGoalGroups, reportGoalSections, reportWeekNotes, reportWeeksWritten, weekNotes, type ReportWeekNotes } from "#lib/utils/iep-report.ts";
  import type { IepReportSnapshot } from "#lib/validation/iep-report.ts";
  import ClampedText from "./ClampedText.svelte";
  import IepScoringGuide from "./IepScoringGuide.svelte";
  import GoalScore from "./GoalScore.svelte";
  import GoalStatus from "./GoalStatus.svelte";
  import GoalTag from "./GoalTag.svelte";
  import ScoreStrip from "./ScoreStrip.svelte";

  let { snapshot }: { snapshot: IepReportSnapshot } = $props();

  const sections = $derived(reportGoalSections(snapshot));
  const groups = $derived(reportGoalGroups(sections));
  const weeks = $derived(reportWeeksWritten(snapshot));
  const notes = $derived(reportWeekNotes(snapshot));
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
  <GoalScore {value} />
{/snippet}

{#snippet weekNotesBlock(week: ReportWeekNotes)}
  <div class="columns">
    {#each parts(week) as part (part.id)}
      <section class="part">
        <h4>{part.title}</h4>
        <ClampedText text={part.text} />
        {#if part.id === "challenges" && week.special_note}
          <h4 class="special">{IepReportText.SPECIAL_NOTE}</h4>
          <ClampedText text={week.special_note} />
        {/if}
      </section>
    {/each}
    {#if week.home_school_points.length > 0}
      <section class="part">
        <h4>{sectionTitle(EvidenceSection.HOME_SCHOOL)}</h4>
        <PointList points={week.home_school_points} />
      </section>
    {/if}
  </div>
{/snippet}

<div class="report">
  {#each groups as group (group.long?.id ?? "other")}
    <section class="long" aria-label={group.long ? `${IepReportText.LONG_GOAL} ${group.long.number}` : IepReportText.OTHER_GOALS}>
      {#if groups.length > 1 || group.long}
        <header class="long-head">
          <h3>{group.long ? `${IepReportText.LONG_GOAL} ${group.long.number}` : IepReportText.OTHER_GOALS}{#if group.long}<span class="area">{group.long.area}</span>{/if}</h3>
          {#if group.long}<p>{group.long.statement}</p>{/if}
        </header>
      {/if}
      {#each group.sections as section (section.goal.goal_id)}
      <article class="goal" aria-labelledby="report-goal-{section.goal.goal_id}">
        <header class="goal-head">
          <div class="goal-title">
            <GoalTag number={section.number} />
              {#if section.goal.short_goal}<span class="from">{IepReportText.FROM_SHORT} {section.goal.short_goal.number}</span>{/if}
            <h3 id="report-goal-{section.goal.goal_id}">{firstPoint(section.goal.goal_text)}</h3>
            <PointList points={restPoints(section.goal.goal_text)} />
          </div>
          <GoalStatus label={section.goal.status === "ACHIEVED" ? IepReportText.ACHIEVED : IepReportText.ACTIVE} achieved={section.goal.status === "ACHIEVED"} />
        </header>
        <dl class="rows">
          <div>
            <dt>{IepReportText.SCORE_LABEL}</dt>
            <dd class="score">
              {@render score(section.latest.score)}
              {#if section.earlier.length > 0}
                <span class="strip-label">{IepReportText.SCORES_BY_WEEK}</span>
                <ScoreStrip scores={goalScores(snapshot, section.goal.goal_id)} />
              {/if}
            </dd>
          </div>
          <div>
            <dt>{IepReportText.STRATEGY_USED}</dt>
            <dd><ClampedText text={section.latest.strategy_support} /></dd>
          </div>
          <div>
            <dt>{IepReportText.HOW_IT_WENT}</dt>
            <dd><ClampedText text={section.latest.response_outcome} /></dd>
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
                  <dd><ClampedText text={entry.response_outcome} /></dd>
                </div>
              </dl>
            {/each}
          </details>
        {/if}
      </article>
      {/each}
    </section>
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

  .long {
    display: flex;
    flex-direction: column;
    gap: var(--space-5, var(--space-4));
  }

  .long + .long,
  .long + .notes,
  .long + .guide {
    padding-top: var(--space-5, var(--space-4));
    border-top: 1px solid var(--color-border-subtle);
  }

  // The long term goal over the goals under it: a heading and its sentence, set apart from the goals by a rail on the left.
  .long-head {
    display: flex;
    flex-direction: column;
    gap: var(--space-1);

    h3 {
      display: flex;
      flex-wrap: wrap;
      align-items: baseline;
      gap: var(--space-3);
      margin: 0;
      font-size: var(--text-md);
    }

    p {
      margin: 0;
      color: var(--color-text-muted);
    }
  }

  .area {
    color: var(--color-text-muted);
    font-size: var(--text-sm);
    font-weight: 400;
  }

  .from {
    color: var(--color-text-muted);
    font-size: var(--text-xs);
  }

  .goal,
  .notes,
  .guide {
    display: flex;
    flex-direction: column;
    gap: var(--space-3);
  }

  .goal + .goal,
  .notes + .guide {
    padding-top: var(--space-5, var(--space-4));
    border-top: 1px solid var(--color-border-subtle);
  }

  // The goal comes first and largest: it is what the whole report is about.
  .goal-head {
    display: flex;
    flex-wrap: wrap;
    align-items: flex-start;
    justify-content: space-between;
    gap: var(--space-3);
    padding: var(--space-4);
    border-inline-start: 4px solid var(--color-primary);
    border-radius: var(--radius-md);
    background: var(--color-primary-soft);
  }


  .strip-label {
    color: var(--color-text-muted);
  }

  .goal-title {
    display: flex;
    flex: 1 1 14rem;
    flex-direction: column;
    gap: var(--space-2);
    min-width: 0;
  }

  .goal-title h3 {
    @include goal-sentence;
  }

  .goal-title :global(ul) {
    max-width: none;
    color: var(--color-primary);
    font-size: var(--text-sm);
    font-weight: 500;
    line-height: 1.5;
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

  .score {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--space-4);
  }

  // The three parts of the notes of a week side by side, so none of them runs down the page.
  .columns {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: var(--space-5, var(--space-4));

    @include below-desktop {
      grid-template-columns: minmax(0, 1fr);
    }
  }

  .special {
    margin-top: var(--space-2);
  }

  .part {
    display: flex;
    flex-direction: column;
    gap: var(--space-1);
    min-width: 0;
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
