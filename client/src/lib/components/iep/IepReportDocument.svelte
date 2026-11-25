<script lang="ts">
  import type { Snippet } from "svelte";
  import { PointList } from "#lib/components/ui/index.ts";
  import { iepAttachmentPath } from "#lib/constants/api.ts";
  import { IepReportText } from "#lib/constants/copy.ts";
  import { iepProgramRoute } from "#lib/constants/routes.ts";
  import { iepPlanRoute } from "#lib/utils/iep.ts";
  import { IepReportType } from "#lib/constants/iep.ts";
  import { EvidenceSection, SCORING_GUIDE, sectionTitle, weekLabel, weekShortLabel } from "#lib/utils/iep-evidence.ts";
  import { goalScores, groupWeeksByMonth, reportGoalGroups, reportGoalSections, reportPhotos, reportSectionNumbers, reportWeekNotes, type ReportWeekNotes } from "#lib/utils/iep-report.ts";
  import { firstPoint, restPoints } from "#lib/utils/points.ts";
  import type { IepReportSnapshot } from "#lib/validation/iep-report.ts";
  import ClampedText from "./ClampedText.svelte";
  import GoalScore from "./GoalScore.svelte";
  import GoalStatus from "./GoalStatus.svelte";
  import GoalTag from "./GoalTag.svelte";
  import IepReportSection from "./IepReportSection.svelte";
  import ScoreStrip from "./ScoreStrip.svelte";

  // What a report holds, as numbered sections like the IEP of the semester: each goal under its long term goal as rows of a label and its
  // words, the notes of the weeks, and how the scores are read.
  // `narrative` is what the SE teacher makes of a month or a semester; shown with `withNarrative`, it is a section of its own after the progress.
  let { snapshot, narrative, withNarrative = false }: { snapshot: IepReportSnapshot; narrative?: Snippet; withNarrative?: boolean } = $props();

  const sections = $derived(reportGoalSections(snapshot));
  const groups = $derived(reportGoalGroups(sections));
  const weekly = $derived(snapshot.report_type === IepReportType.WEEKLY);
  // A week says its notes as they are; a month or a semester tells them from its first month on, under the months.
  const notes = $derived(weekly ? reportWeekNotes(snapshot) : [...reportWeekNotes(snapshot)].reverse());
  const noteGroups = $derived(weekly ? [{ month: "", title: "", items: notes }] : groupWeeksByMonth(notes));
  const numbers = $derived(reportSectionNumbers(snapshot, withNarrative && narrative !== undefined));
  // Every week of a goal in a month or a semester, the first month first; for a week, the weeks before it.
  const progressOf = (section: (typeof sections)[number]) => (weekly ? [{ month: "", title: "", items: section.earlier }] : groupWeeksByMonth([section.latest, ...section.earlier]));
  const photos = $derived(reportPhotos(snapshot));
  const plain = (title: string) => title.replace(/^[A-Z]\.\s*/, "");
  // The parts of the notes of a week that were written.
  const parts = (week: ReportWeekNotes) =>
    [
      { id: "strengths", title: plain(sectionTitle(EvidenceSection.STRENGTHS)), text: week.strengths },
      { id: "challenges", title: plain(sectionTitle(EvidenceSection.CHALLENGES)), text: week.challenges },
      { id: "special", title: IepReportText.SPECIAL_NOTE, text: week.special_note ?? "" },
    ].filter((part) => part.text.trim() !== "");
</script>

<IepReportSection number={numbers.progress} title={IepReportText.PROGRESS} id="report-progress">
  {#if sections.length === 0}<p class="muted">{IepReportText.NO_ENTRIES}</p>{/if}
  {#each groups as group (group.long?.id ?? "other")}
    <div class="group">
      {#if groups.length > 1 || group.long}
        <div class="long">
          <p class="sub">{group.long ? `${IepReportText.LONG_GOAL} ${group.long.number}` : IepReportText.OTHER_GOALS}{#if group.long}<span class="area">{group.long.area}</span>{/if}</p>
          {#if group.long}<p class="muted">{group.long.statement}</p>{/if}
        </div>
      {/if}
      {#each group.sections as section (section.goal.goal_id)}
        <article class="goal" aria-labelledby="report-goal-{section.goal.goal_id}">
          <header class="goal-head">
            <GoalTag number={section.number} />
            {#if section.goal.short_goal}<span class="from">{IepReportText.FROM_SHORT} {section.goal.short_goal.number}</span>{/if}
            <GoalStatus label={section.goal.status === "ACHIEVED" ? IepReportText.ACHIEVED : IepReportText.ACTIVE} achieved={section.goal.status === "ACHIEVED"} />
            <!-- An active goal goes on: it is carried on and given a new version in the plan, and its short term goal is in the IEP. -->
            {#if section.goal.status === "ACTIVE"}
              <span class="goal-links">
                <a href={iepPlanRoute(snapshot.student.id)}>{IepReportText.OPEN_PLAN}</a>
                {#if section.goal.short_goal}<a href={iepProgramRoute(snapshot.student.id)}>{IepReportText.OPEN_IEP}</a>{/if}
              </span>
            {/if}
          </header>
          <dl class="read">
            <div>
              <dt>{IepReportText.GOAL}</dt>
              <dd>
                <span id="report-goal-{section.goal.goal_id}" class="words">{firstPoint(section.goal.goal_text)}</span>
                <PointList points={restPoints(section.goal.goal_text)} />
              </dd>
            </div>
            <div>
              <dt>{IepReportText.SCORE_LABEL}</dt>
              <dd class="score">
                <GoalScore value={section.latest.score} />
                {#if section.earlier.length > 0}<ScoreStrip scores={goalScores(snapshot, section.goal.goal_id)} />{/if}
              </dd>
            </div>
            <div><dt>{IepReportText.STRATEGY_USED}</dt><dd><ClampedText text={section.latest.strategy_support} /></dd></div>
            <div><dt>{IepReportText.HOW_IT_WENT}</dt><dd><ClampedText text={section.latest.response_outcome} /></dd></div>
          </dl>
          {#if section.earlier.length > 0}
            <details class="earlier" open={!weekly}>
              <summary>{weekly ? IepReportText.EARLIER_WEEKS : IepReportText.PROGRESS_BY_WEEK}</summary>
              {#each progressOf(section) as group (group.month)}
                {#if group.title}<p class="month" id="report-month-{group.month}-{section.goal.goal_id}">{group.title}</p>{/if}
                {#each group.items as entry (entry.entry_id)}
                  <dl class="read week">
                    <div><dt title={weekLabel(entry.week_starting)}>{weekShortLabel(entry.week_starting)}</dt><dd class="score"><GoalScore value={entry.score} /></dd></div>
                    <div><dt>{IepReportText.HOW_IT_WENT}</dt><dd><ClampedText text={entry.response_outcome} /></dd></div>
                  </dl>
                {/each}
              {/each}
            </details>
          {/if}
        </article>
      {/each}
    </div>
  {/each}
</IepReportSection>

{#if withNarrative && narrative}
  <IepReportSection number={numbers.narrative ?? 0} title={IepReportText.NARRATIVE_TITLE} id="report-narrative">
    {@render narrative()}
  </IepReportSection>
{/if}

{#if notes.length > 0}
  <IepReportSection number={numbers.notes ?? 0} title={IepReportText.WEEK_NOTES_TITLE} id="report-notes">
    {#each noteGroups as group (group.month)}
      {#if group.title}<p class="month" id="report-month-{group.month}">{group.title}</p>{/if}
      {#each group.items as week (week.week_starting)}
        <div class="week-notes">
          {#if notes.length > 1}<p class="sub" title={weekLabel(week.week_starting)}>{weekShortLabel(week.week_starting)}</p>{/if}
          <dl class="read">
            {#each parts(week) as part (part.id)}
              <div><dt>{part.title}</dt><dd><ClampedText text={part.text} /></dd></div>
            {/each}
            {#if week.home_school_points.length > 0}
              <div><dt>{plain(sectionTitle(EvidenceSection.HOME_SCHOOL))}</dt><dd><PointList points={week.home_school_points} /></dd></div>
            {/if}
          </dl>
        </div>
      {/each}
    {/each}
  </IepReportSection>
{/if}

{#if photos.length > 0}
  <IepReportSection number={numbers.photos ?? 0} title={IepReportText.DOCUMENTATION_TITLE} id="report-documentation">
    <ul class="photos">
      {#each photos as photo (photo.attachment_id)}
        <li>
          <img src={iepAttachmentPath(photo.attachment_id)} alt="{IepReportText.PHOTO_OF} {weekLabel(photo.week_starting)}: {photo.name}" loading="lazy" />
          <span class="caption" title={photo.name}>{weekShortLabel(photo.week_starting)}, {photo.name}</span>
        </li>
      {/each}
    </ul>
  </IepReportSection>
{/if}

<IepReportSection number={numbers.guide} title={IepReportText.SCORING_GUIDE} id="report-guide">
  <dl class="read">
    {#each SCORING_GUIDE as level (level.score)}
      <div><dt>{level.score} = {level.name}</dt><dd>{level.meaning}</dd></div>
    {/each}
  </dl>
</IepReportSection>

<style lang="scss">
  // Every photo is 4:3, two to a row, with the week and the name under it.
  .photos {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: var(--space-3);
    margin: 0;
    padding: 0;
    list-style: none;

    @include mobile {
      grid-template-columns: minmax(0, 1fr);
    }
  }

  .photos li {
    display: flex;
    flex-direction: column;
    gap: var(--space-1);
    min-width: 0;
  }

  .photos img {
    display: block;
    width: 100%;
    aspect-ratio: 4 / 3;
    object-fit: cover;
    border-radius: var(--radius-md);
    background: var(--color-surface-sunken);
  }

  .caption {
    overflow: hidden;
    color: var(--color-text-muted);
    font-size: var(--text-xs);
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .group,
  .goal,
  .week-notes {
    display: flex;
    flex-direction: column;
    gap: var(--space-3);
  }

  .group + .group {
    padding-top: var(--space-4);
    border-top: 1px solid var(--color-border-subtle);
  }

  .long .sub,
  .week-notes .sub {
    margin: 0;
    font-weight: 600;
  }

  .area {
    margin-inline-start: var(--space-3);
    color: var(--color-text-muted);
    font-size: var(--text-sm);
    font-weight: 400;
  }

  .muted {
    margin: 0;
    color: var(--color-text-muted);
    font-size: var(--text-sm);
  }

  .goal + .goal {
    padding-top: var(--space-3);
    border-top: 1px solid var(--color-border-subtle);
  }

  .goal-head {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--space-3);
  }

  .from {
    color: var(--color-text-muted);
    font-size: var(--text-xs);
  }

  .words {
    font-weight: 600;
  }

  .score {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--space-3);
  }

  .earlier summary {
    cursor: pointer;
    color: var(--color-primary);
    font-size: var(--text-sm);
    font-weight: 600;
  }

  .goal-links {
    display: inline-flex;
    gap: var(--space-3);
    margin-inline-start: auto;
    font-size: var(--text-sm);
    font-weight: 600;

    a {
      color: var(--color-primary);
    }
  }

  // The name of a month in a long report: the first month is at the top, each under its own.
  .month {
    margin: var(--space-3) 0 0;
    scroll-margin-top: var(--space-4);
    color: var(--color-primary);
    font-weight: 700;
  }

  .earlier .week {
    margin-top: var(--space-3);
  }
</style>
