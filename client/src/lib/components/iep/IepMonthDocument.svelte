<script lang="ts">
  import { onDestroy } from "svelte";
  import { ActionBar, ErrorState, InlineLoader, PointList, Textarea } from "#lib/components/ui/index.ts";
  import { LoadStatus } from "#lib/constants/academic.ts";
  import { IepEvidenceFormText, IepEvidenceText, IepMonthSectionText, IepReportText, IepWeeklySectionText } from "#lib/constants/copy.ts";
  import { schoolToday } from "#lib/stores/attendance-day.svelte.ts";
  import { IepMonthState } from "#lib/stores/iep-month.svelte.ts";
  import { useIepStudent } from "#lib/stores/iep-student-context.ts";
  import { session } from "#lib/stores/session.svelte.ts";
  import { monthGoalRows, monthParentPoints, monthScore, monthWeeks } from "#lib/utils/iep-month.ts";
  import { MONTH_SECTION, monthSectionItems } from "#lib/utils/iep-sections.ts";
  import { canWriteReports, reportWeekNotes } from "#lib/utils/iep-report.ts";
  import { monthWeekRows } from "#lib/utils/iep-running.ts";
  import { weekOfMonth, weekShortLabel } from "#lib/utils/iep-evidence.ts";
  import { firstPoint, restPoints } from "#lib/utils/points.ts";
  import ClampedText from "./ClampedText.svelte";
  import GoalScore from "./GoalScore.svelte";
  import GoalStatus from "./GoalStatus.svelte";
  import GoalTag from "./GoalTag.svelte";
  import IepDocSection from "./IepDocSection.svelte";
  import IepMonthWeeks from "./IepMonthWeeks.svelte";
  import IepNarrativeInsert from "./IepNarrativeInsert.svelte";
  import IepReportPanel from "./IepReportPanel.svelte";
  import { appendNarrative } from "#lib/utils/iep-narrative.ts";
  import IepScoringGuide from "./IepScoringGuide.svelte";

  // One month of the IEP as a document of numbered sections, the same card as the week and the semester: the goals of the month gathered from
  // its weeks, their scores, what was done and how it went, the strengths and challenges, what is for the parents, what the SE teacher makes
  // of the month, its weeks and its report.
  let { studentId, month }: { studentId: string; month: string } = $props();

  const student = useIepStudent();
  // svelte-ignore state_referenced_locally
  const state = new IepMonthState(studentId, () => canWriteReports(session.user?.permissions ?? []));
  const snapshot = $derived(state.report?.current.snapshot ?? null);
  const goals = $derived(snapshot ? monthGoalRows(snapshot) : []);
  const notes = $derived(snapshot ? reportWeekNotes(snapshot) : []);
  const parentPoints = $derived(monthParentPoints(notes));
  const weekColumns = $derived(monthWeeks(goals));
  const weeks = $derived(monthWeekRows(student.calendar, student.plans, month, schoolToday()));
  const SECTION = MONTH_SECTION;
  const narrativeFilled = $derived((snapshot?.narrative ?? "").trim() !== "");

  $effect(() => {
    void state.load(month);
  });

  // The card of sections beside the page.
  $effect(() => {
    student.sections = monthSectionItems({ goals: goals.length, notes: notes.length, parents: parentPoints.length, narrative: narrativeFilled, weeksReported: weeks.some((row) => row.report !== null), reported: state.report !== null });
  });
  onDestroy(() => {
    student.sections = [];
  });
</script>

{#snippet goalHead(goal: (typeof goals)[number])}
  <header class="goal-head">
    <GoalTag number={goal.number} />
    <GoalStatus label={goal.achieved ? IepReportText.ACHIEVED : IepReportText.ACTIVE} achieved={goal.achieved} />
  </header>
  <div class="words">
    <span class="title">{firstPoint(goal.text)}</span>
    <PointList points={restPoints(goal.text)} />
  </div>
{/snippet}

{#if state.status === LoadStatus.LOADING}
  <InlineLoader label={IepMonthSectionText.MONTHS} />
{:else if state.status !== LoadStatus.OK}
  <ErrorState title={IepMonthSectionText.FAILED} onretry={() => state.load(month)} />
{:else}
  <section class="document">
    <IepDocSection id={SECTION.GOALS} number={1} title={IepMonthSectionText.GOALS}>
      {#each goals as goal (goal.id)}
        <article class="goal">{@render goalHead(goal)}</article>
      {:else}
        <p class="muted">{IepMonthSectionText.NO_GOALS}</p>
      {/each}
    </IepDocSection>

    <IepDocSection id={SECTION.PROGRESS} number={2} title={IepMonthSectionText.PROGRESS}>
      {#if goals.length > 0}
        <div class="scroll">
          <table class="scores" aria-label={IepMonthSectionText.PROGRESS}>
            <thead>
              <tr>
                <th scope="col">{IepReportText.GOAL}</th>
                {#each weekColumns as week (week)}<th scope="col" title={weekShortLabel(week)}>{IepMonthSectionText.WEEK_PREFIX}{weekOfMonth(week)}</th>{/each}
                <th scope="col" class="month">{IepMonthSectionText.MONTH_SCORE}</th>
              </tr>
            </thead>
            <tbody>
              {#each goals as goal (goal.id)}
                <tr>
                  <th scope="row"><GoalTag number={goal.number} /></th>
                  {#each weekColumns as week (week)}
                    <td>{goal.byWeek[week] ?? IepMonthSectionText.NO_SCORE}</td>
                  {/each}
                  <td class="month"><GoalScore value={monthScore(goal)} /></td>
                </tr>
              {/each}
            </tbody>
          </table>
        </div>
        <p class="muted">{IepMonthSectionText.SCORE_NOTE}</p>
        <details class="guide">
          <summary>{IepEvidenceFormText.SCORING_GUIDE_TITLE}</summary>
          <IepScoringGuide titled={false} />
        </details>
      {:else}
        <p class="muted">{IepMonthSectionText.NO_GOALS}</p>
      {/if}
    </IepDocSection>

    <IepDocSection id={SECTION.STRATEGY} number={3} title={IepMonthSectionText.STRATEGY_OUTCOME}>
      {#each goals as goal (goal.id)}
        <article class="goal">
          {@render goalHead(goal)}
          <dl class="read">
            <div><dt>{IepMonthSectionText.STRATEGY}</dt><dd><ClampedText text={goal.latest.strategy_support} /></dd></div>
            <div><dt>{IepMonthSectionText.FIRST_WEEK}</dt><dd><ClampedText text={goal.first.response_outcome} /></dd></div>
            <div><dt>{IepMonthSectionText.LATEST_WEEK}</dt><dd><ClampedText text={goal.latest.response_outcome} /></dd></div>
          </dl>
        </article>
      {:else}
        <p class="muted">{IepMonthSectionText.NO_GOALS}</p>
      {/each}
    </IepDocSection>

    <IepDocSection id={SECTION.NOTES} number={4} title={IepMonthSectionText.STRENGTHS_CHALLENGES}>
      {#each [...notes].reverse() as week (week.week_starting)}
        <dl class="read">
          <div><dt>{weekShortLabel(week.week_starting)}</dt><dd></dd></div>
          {#if week.strengths.trim() !== ""}<div><dt>{IepMonthSectionText.STRENGTHS}</dt><dd><ClampedText text={week.strengths} /></dd></div>{/if}
          {#if week.challenges.trim() !== ""}<div><dt>{IepMonthSectionText.CHALLENGES}</dt><dd><ClampedText text={week.challenges} /></dd></div>{/if}
        </dl>
      {:else}
        <p class="muted">{IepEvidenceText.NOT_WRITTEN}</p>
      {/each}
    </IepDocSection>

    <IepDocSection id={SECTION.HOME} number={5} title={IepMonthSectionText.HOME_SCHOOL}>
      {#each parentPoints as week (week.week_starting)}
        <dl class="read">
          <div><dt>{weekShortLabel(week.week_starting)}</dt><dd><PointList points={week.home_school_points} /></dd></div>
        </dl>
      {:else}
        <p class="muted">{IepEvidenceText.NOT_WRITTEN}</p>
      {/each}
    </IepDocSection>

    <IepDocSection
      id={SECTION.NARRATIVE}
      number={6}
      title={IepMonthSectionText.NARRATIVE}
      needed={state.canEdit && !narrativeFilled}
      editing={state.editing}
      canEdit={state.canEdit && !state.editing}
      formId="month-narrative-form"
      refusal={state.refusal}
      onedit={() => state.edit()}
      onsubmit={() => state.save()}
    >
      {#if state.editing}
        <IepNarrativeInsert snapshot={snapshot ?? undefined} oninsert={(words) => (state.narrative = appendNarrative(state.narrative, words))} />
        <Textarea id="month-narrative" label={IepMonthSectionText.NARRATIVE_LABEL} required rows={8} maxlength={state.maxNarrative} bind:value={state.narrative} />
      {:else if narrativeFilled}
        <p class="text">{snapshot?.narrative}</p>
      {:else}
        <p class="muted">{state.report ? IepMonthSectionText.NARRATIVE_EMPTY : IepMonthSectionText.NO_REPORT}</p>
      {/if}
    </IepDocSection>

    <IepDocSection id={SECTION.WEEKS} number={7} title={IepMonthSectionText.WEEKS}>
      <IepMonthWeeks {studentId} rows={weeks} />
    </IepDocSection>

    <IepDocSection id={SECTION.REPORT} number={8} title={IepMonthSectionText.REPORT}>
      <IepReportPanel {studentId} report={state.report ? { id: state.report.id, status: state.report.status } : null} empty={IepMonthSectionText.NO_REPORT} onchanged={() => state.load(month)} />
    </IepDocSection>

    {#if state.editing}
      <ActionBar label={IepMonthSectionText.NARRATIVE} cancelLabel={IepWeeklySectionText.CANCEL} saveLabel={IepWeeklySectionText.SAVE} form="month-narrative-form" saving={state.saving} disabled={!state.canSave} oncancel={() => state.cancel()}>
        {IepMonthSectionText.NARRATIVE}
      </ActionBar>
    {/if}
  </section>
{/if}

<style lang="scss">
  .document {
    display: flex;
    flex-direction: column;
    gap: var(--space-4);
  }

  .goal {
    display: flex;
    flex-direction: column;
    gap: var(--space-3);
  }

  .goal + .goal {
    padding-top: var(--space-4);
    border-top: 1px solid var(--color-border-subtle);
  }

  .goal-head {
    display: flex;
    align-items: center;
    gap: var(--space-3);
  }

  .words {
    display: flex;
    flex-direction: column;
    gap: var(--space-2);
    padding: var(--space-3) var(--space-4);
    border-inline-start: 4px solid var(--color-primary);
    border-radius: var(--radius-md);
    background: var(--color-primary-soft);
  }

  .title {
    color: var(--color-primary);
    font-weight: 600;
  }

  .muted {
    color: var(--color-text-muted);
    font-size: var(--text-sm);
  }

  .muted {
    margin: 0;
  }

  .text {
    margin: 0;
    color: var(--color-primary);
    white-space: pre-wrap;
    overflow-wrap: anywhere;
  }

  .scroll {
    overflow-x: auto;
  }

  .scores {
    width: 100%;
    border-collapse: collapse;
    font-size: var(--text-sm);

    th,
    td {
      padding: var(--space-2) var(--space-3);
      border-bottom: 1px solid var(--color-border-subtle);
      text-align: center;
      white-space: nowrap;
    }

    thead th {
      color: var(--color-text-muted);
      font-weight: 600;
    }

    th:first-child {
      text-align: start;
    }

    .month {
      border-inline-start: 1px solid var(--color-border-subtle);
    }

    td.month {
      text-align: start;
    }
  }

  .guide summary {
    color: var(--color-primary);
    cursor: pointer;
    font-size: var(--text-sm);
    font-weight: 600;
  }

  .read {
    display: flex;
    flex-direction: column;
    gap: var(--space-3);
    margin: 0;
    font-size: var(--text-sm);

    > div {
      display: grid;
      grid-template-columns: minmax(8rem, 12rem) minmax(0, 1fr);
      gap: var(--space-4);
    }

    dt {
      color: var(--color-text-muted);
    }

    dd {
      margin: 0;
      color: var(--color-primary);
    }
  }
</style>
