<script lang="ts">
  import { onDestroy } from "svelte";
  import { ActionBar, ErrorState, InlineLoader, PointList, Textarea } from "#lib/components/ui/index.ts";
  import { LoadStatus } from "#lib/constants/academic.ts";
  import { IepEvidenceText, IepMonthSectionText, IepReportText, IepWeeklySectionText } from "#lib/constants/copy.ts";
  import { schoolToday } from "#lib/stores/attendance-day.svelte.ts";
  import { IepMonthState } from "#lib/stores/iep-month.svelte.ts";
  import { useIepStudent } from "#lib/stores/iep-student-context.ts";
  import { session } from "#lib/stores/session.svelte.ts";
  import { monthGoalRows } from "#lib/utils/iep-month.ts";
  import { canWriteReports, reportWeekNotes } from "#lib/utils/iep-report.ts";
  import { monthWeekRows } from "#lib/utils/iep-running.ts";
  import { weekShortLabel } from "#lib/utils/iep-evidence.ts";
  import { firstPoint, restPoints } from "#lib/utils/points.ts";
  import ClampedText from "./ClampedText.svelte";
  import GoalScore from "./GoalScore.svelte";
  import GoalStatus from "./GoalStatus.svelte";
  import GoalTag from "./GoalTag.svelte";
  import IepDocSection from "./IepDocSection.svelte";
  import IepMonthWeeks from "./IepMonthWeeks.svelte";
  import IepWeeklyReport from "./IepWeeklyReport.svelte";
  import ScoreStrip from "./ScoreStrip.svelte";

  // One month of the IEP as a document of numbered sections, the same card as the IEP of the semester: how each goal began, what was done,
  // where it stands, the strengths and challenges, what the SE teacher makes of the month, its weeks and its report.
  let { studentId, month }: { studentId: string; month: string } = $props();

  const student = useIepStudent();
  // svelte-ignore state_referenced_locally
  const state = new IepMonthState(studentId, () => canWriteReports(session.user?.permissions ?? []));
  const snapshot = $derived(state.report?.current.snapshot ?? null);
  const goals = $derived(snapshot ? monthGoalRows(snapshot) : []);
  const notes = $derived(snapshot ? reportWeekNotes(snapshot) : []);
  const weeks = $derived(monthWeekRows(student.calendar, student.plans, month, schoolToday()));
  const SECTION = { INITIAL: "month-initial", INTERVENTION: "month-intervention", OUTPUT: "month-output", NOTES: "month-notes", NARRATIVE: "month-narrative", WEEKS: "month-weeks", REPORT: "month-report" } as const;
  const narrativeFilled = $derived((snapshot?.narrative ?? "").trim() !== "");

  $effect(() => {
    void state.load(month);
  });

  // The card of sections beside the page.
  $effect(() => {
    const filled = goals.length > 0;
    const list: [string, string, boolean][] = [
      [SECTION.INITIAL, IepMonthSectionText.INITIAL, filled],
      [SECTION.INTERVENTION, IepMonthSectionText.INTERVENTION, filled],
      [SECTION.OUTPUT, IepMonthSectionText.OUTPUT, filled],
      [SECTION.NOTES, IepMonthSectionText.STRENGTHS_CHALLENGES, notes.length > 0],
      [SECTION.NARRATIVE, IepMonthSectionText.NARRATIVE, narrativeFilled],
      [SECTION.WEEKS, IepMonthSectionText.WEEKS, weeks.some((row) => row.report !== null)],
      [SECTION.REPORT, IepMonthSectionText.REPORT, state.report !== null],
    ];
    student.sections = list.map(([id, label, done], index) => ({ id, number: index + 1, label, filled: done }));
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
    <IepDocSection id={SECTION.INITIAL} number={1} title={IepMonthSectionText.INITIAL}>
      {#each goals as goal (goal.id)}
        <article class="goal">
          {@render goalHead(goal)}
          <dl class="read">
            <div><dt>{IepMonthSectionText.FIRST_WEEK}</dt><dd class="score"><GoalScore value={goal.first.score} /><span class="when">{weekShortLabel(goal.first.week_starting)}</span></dd></div>
            <div><dt>{IepReportText.HOW_IT_WENT}</dt><dd><ClampedText text={goal.first.response_outcome} /></dd></div>
          </dl>
        </article>
      {:else}
        <p class="muted">{IepMonthSectionText.NO_GOALS}</p>
      {/each}
    </IepDocSection>

    <IepDocSection id={SECTION.INTERVENTION} number={2} title={IepMonthSectionText.INTERVENTION}>
      {#each goals as goal (goal.id)}
        <article class="goal">
          {@render goalHead(goal)}
          <dl class="read">
            <div><dt>{IepMonthSectionText.STRATEGY}</dt><dd><ClampedText text={goal.latest.strategy_support} /></dd></div>
          </dl>
        </article>
      {:else}
        <p class="muted">{IepMonthSectionText.NO_GOALS}</p>
      {/each}
    </IepDocSection>

    <IepDocSection id={SECTION.OUTPUT} number={3} title={IepMonthSectionText.OUTPUT}>
      {#each goals as goal (goal.id)}
        <article class="goal">
          {@render goalHead(goal)}
          <dl class="read">
            <div>
              <dt>{IepMonthSectionText.LATEST_WEEK}</dt>
              <dd class="score"><GoalScore value={goal.latest.score} /><ScoreStrip scores={goal.scores} /></dd>
            </div>
            <div><dt>{IepReportText.HOW_IT_WENT}</dt><dd><ClampedText text={goal.latest.response_outcome} /></dd></div>
          </dl>
        </article>
      {:else}
        <p class="muted">{IepMonthSectionText.NO_GOALS}</p>
      {/each}
    </IepDocSection>

    <IepDocSection id={SECTION.NOTES} number={4} title={IepMonthSectionText.STRENGTHS_CHALLENGES}>
      {#each notes as week (week.week_starting)}
        <dl class="read">
          <div><dt>{weekShortLabel(week.week_starting)}</dt><dd></dd></div>
          {#if week.strengths.trim() !== ""}<div><dt>{IepMonthSectionText.STRENGTHS}</dt><dd><ClampedText text={week.strengths} /></dd></div>{/if}
          {#if week.challenges.trim() !== ""}<div><dt>{IepMonthSectionText.CHALLENGES}</dt><dd><ClampedText text={week.challenges} /></dd></div>{/if}
        </dl>
      {:else}
        <p class="muted">{IepEvidenceText.NOT_WRITTEN}</p>
      {/each}
    </IepDocSection>

    <IepDocSection
      id={SECTION.NARRATIVE}
      number={5}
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
        <Textarea id="month-narrative" label={IepMonthSectionText.NARRATIVE_LABEL} required rows={8} maxlength={state.maxNarrative} bind:value={state.narrative} />
      {:else if narrativeFilled}
        <p class="text">{snapshot?.narrative}</p>
      {:else}
        <p class="muted">{state.report ? IepMonthSectionText.NARRATIVE_EMPTY : IepMonthSectionText.NO_REPORT}</p>
      {/if}
      <p class="muted">{IepMonthSectionText.NARRATIVE_HINT}</p>
    </IepDocSection>

    <IepDocSection id={SECTION.WEEKS} number={6} title={IepMonthSectionText.WEEKS}>
      <IepMonthWeeks {studentId} rows={weeks} />
    </IepDocSection>

    <IepDocSection id={SECTION.REPORT} number={7} title={IepMonthSectionText.REPORT}>
      <IepWeeklyReport {studentId} report={state.report ? { id: state.report.id, status: state.report.status } : null} empty={IepMonthSectionText.NO_REPORT} onsent={() => state.load(month)} />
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

  .score {
    display: flex;
    align-items: center;
    gap: var(--space-3);
  }

  .when,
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
