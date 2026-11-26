<script lang="ts">
  import { onDestroy, untrack } from "svelte";
  import { ListPlus, WandSparkles } from "@lucide/svelte";
  import { ActionBar, IconButton, ErrorState, InlineLoader, SegmentedControl, Textarea, PointList } from "#lib/components/ui/index.ts";
  import { LoadStatus } from "#lib/constants/academic.ts";
  import { ButtonVariant, IconButtonSize } from "#lib/constants/ui.ts";
  import { IepEvidenceText, IepMonthSectionText, IepWeeklySectionText, IepWeeklyText } from "#lib/constants/copy.ts";
  import { schoolToday } from "#lib/stores/attendance-day.svelte.ts";
  import { IepMonthState } from "#lib/stores/iep-month.svelte.ts";
  import { IepReportState } from "#lib/stores/iep-report.svelte.ts";
  import { useIepStudent } from "#lib/stores/iep-student-context.ts";
  import { session } from "#lib/stores/session.svelte.ts";
  import { monthGoalRows, monthScore, monthSummary, monthWeekTabs, monthWeeks } from "#lib/utils/iep-month.ts";
  import { weekOfMonth, weekShortLabel } from "#lib/utils/iep-evidence.ts";
  import { MONTH_SECTION, monthSectionItems } from "#lib/utils/iep-sections.ts";
  import { canWriteReports, reportPeriodLabel, reportWeekNotes } from "#lib/utils/iep-report.ts";
  import { monthWeekRows } from "#lib/utils/iep-running.ts";
  import { monthYearLabel } from "#lib/utils/school-date.ts";
  import ClampedText from "./ClampedText.svelte";
  import IepDocSection from "./IepDocSection.svelte";
  import IepGoalReadList from "./IepGoalReadList.svelte";
  import IepGoalScoreTable from "./IepGoalScoreTable.svelte";
  import LongPointsInput from "./LongPointsInput.svelte";
  import IepMonthWeeks from "./IepMonthWeeks.svelte";
  import IepNarrativeInsert from "./IepNarrativeInsert.svelte";
  import IepReportPanel from "./IepReportPanel.svelte";
  import IepWeekReviewBar from "./IepWeekReviewBar.svelte";
  import { appendInline, appendNarrative } from "#lib/utils/iep-narrative.ts";
  import IepNarrativeNames from "./IepNarrativeNames.svelte";
  import { studentFacts, narrativeValues } from "#lib/utils/iep-narrative-tokens.ts";

  // One month of the IEP as a document of numbered sections, the same card as the week and the semester: the goals of the month gathered from its
  // weeks, each in a card with its score, its weeks and what was done; the notes of the weeks, a week at a time; what the SE teacher makes of the
  // month; its weeks and its report. What is done with the report is at the top, as on the page of the week.
  let { studentId, month }: { studentId: string; month: string } = $props();

  const student = useIepStudent();
  // svelte-ignore state_referenced_locally
  const monthState = new IepMonthState(studentId, () => canWriteReports(session.user?.permissions ?? []));
  const snapshot = $derived(monthState.report?.current.snapshot ?? null);
  const goals = $derived(snapshot ? monthGoalRows(snapshot) : []);
  const columns = $derived(monthWeeks(goals));
  const scoreRows = $derived(goals.map((goal) => ({ id: goal.id, number: goal.number, text: goal.text, scores: goal.byWeek, final: monthScore(goal) })));
  const weekColumns = $derived(columns.map((week) => ({ key: week, label: `${IepMonthSectionText.WEEK_PREFIX}${weekOfMonth(week)}`, title: weekShortLabel(week) })));
  const notes = $derived(snapshot ? reportWeekNotes(snapshot) : []);
  const tabs = $derived(monthWeekTabs(notes));
  const weeks = $derived(monthWeekRows(student.calendar, student.plans, month, schoolToday()));
  const summary = $derived(monthSummary(goals, weeks));
  const SECTION = MONTH_SECTION;
  const narrativeFilled = $derived((snapshot?.narrative ?? "").trim() !== "");
  const recommendations = $derived(snapshot?.recommendations ?? []);
  const facts = $derived(monthState.report ? studentFacts(monthState.report, reportPeriodLabel(monthState.report.period_start, monthState.report.period_end)) : []);
  const values = $derived(monthState.report ? narrativeValues(monthState.report, reportPeriodLabel(monthState.report.period_start, monthState.report.period_end)) : undefined);

  // The week whose notes are read: the last one until another is chosen, and the first again when the weeks change under it.
  let picked = $state<string | null>(null);
  const tab = $derived(tabs.find((item) => item.week === picked) ?? tabs.at(-1) ?? null);

  // The report of the month is read once here, for the bar at the top and for the panel at the end to tell the same.
  const reportState = $derived(monthState.report ? new IepReportState(monthState.report.id) : null);
  $effect(() => {
    const current = reportState;
    if (current) untrack(() => void current.load());
  });

  // Send to Coordinator of the report of the month is at the right of the row of tabs.
  $effect(() => {
    const current = reportState;
    if (!student.barHosted || !current?.report?.can_submit) return;
    student.claimActions("monthly", [{ key: "send", label: IepWeeklyText.SEND, primary: true, loading: current.saving, disabled: false, run: () => void current.submit() }]);
    return () => student.releaseActions("monthly");
  });

  $effect(() => {
    void monthState.load(month);
  });

  // The card of sections beside the page.
  $effect(() => {
    student.sections = monthSectionItems({ goals: goals.length, notes: notes.length, narrative: narrativeFilled, recommendations: recommendations.length > 0, weeksReported: weeks.some((row) => row.report !== null), reported: monthState.report !== null });
  });
  onDestroy(() => {
    student.sections = [];
  });
</script>

{#if monthState.status === LoadStatus.LOADING}
  <InlineLoader label={IepMonthSectionText.MONTHS} />
{:else if monthState.status !== LoadStatus.OK}
  <ErrorState title={IepMonthSectionText.FAILED} onretry={() => monthState.load(month)} />
{:else}
  <section class="document">
    <header class="bar">
      <div class="title">
        <h1>{IepMonthSectionText.TITLE}</h1>
        <p class="meta">
          <span class="item">{monthYearLabel(`${month}-01`)}</span>
          <span class="item"><strong>{summary.approved} / {summary.total}</strong> {IepMonthSectionText.WEEKS_APPROVED}</span>
          <span class="item"><strong>{summary.goals}</strong> {IepMonthSectionText.GOALS_COUNT}</span>
          <span class="item"><strong>{summary.achieved}</strong> {IepMonthSectionText.ACHIEVED_COUNT}</span>
        </p>
      </div>
      <IepWeekReviewBar state={reportState} {studentId} onrevise={() => reportState?.openRevision()} sendHosted={student.holdsActions("monthly")} />
    </header>

    <IepDocSection id={SECTION.GOALS} number={1} title={IepMonthSectionText.GOALS_PROGRESS}>
      {#if goals.length > 0}
        <IepGoalScoreTable rows={scoreRows} columns={weekColumns} caption={IepMonthSectionText.GOALS_PROGRESS} />
        <p class="muted">{IepMonthSectionText.SCORE_NOTE}</p>
        <IepGoalReadList {goals} />
      {:else}
        <p class="muted">{IepMonthSectionText.NO_GOALS}</p>
      {/if}
    </IepDocSection>

    <IepDocSection id={SECTION.NOTES} number={2} title={IepMonthSectionText.NOTES}>
      {#if tab}
        <SegmentedControl id="month-week" legend={IepMonthSectionText.WEEK_TABS} options={tabs.map((item) => ({ value: item.week, label: item.label }))} value={tab.week} onchange={(value) => (picked = value)} />
        <dl class="read">
          <div><dt>{IepMonthSectionText.STRENGTHS}</dt><dd>{#if tab.strengths.trim() !== ""}<ClampedText text={tab.strengths} />{:else}<span class="muted">{IepEvidenceText.NOT_WRITTEN}</span>{/if}</dd></div>
          <div><dt>{IepMonthSectionText.CHALLENGES}</dt><dd>{#if tab.challenges.trim() !== ""}<ClampedText text={tab.challenges} />{:else}<span class="muted">{IepEvidenceText.NOT_WRITTEN}</span>{/if}</dd></div>
          {#if tab.special_note && tab.special_note.trim() !== ""}<div><dt>{IepMonthSectionText.SPECIAL_NOTE}</dt><dd><ClampedText text={tab.special_note} /></dd></div>{/if}
          <div><dt>{IepMonthSectionText.HOME_SCHOOL}</dt><dd>{#if tab.home.length > 0}<PointList points={tab.home} />{:else}<span class="muted">{IepEvidenceText.NOT_WRITTEN}</span>{/if}</dd></div>
        </dl>
      {:else}
        <p class="muted">{IepEvidenceText.NOT_WRITTEN}</p>
      {/if}
    </IepDocSection>

    <IepDocSection
      id={SECTION.NARRATIVE}
      number={3}
      title={IepMonthSectionText.NARRATIVE}
      needed={monthState.canEdit && !narrativeFilled}
      editing={monthState.editing && monthState.part === "narrative"}
      canEdit={monthState.canEdit && !monthState.editing}
      formId="month-narrative-form"
      refusal={monthState.refusal}
      onedit={() => monthState.edit("narrative")}
      onsubmit={() => monthState.save()}
    >
      {#if monthState.editing && monthState.part === "narrative"}
        <div class="helpers">
          <IepNarrativeInsert snapshot={snapshot ?? undefined} {values} oninsert={(words) => (monthState.narrative = appendNarrative(monthState.narrative, words))} />
          <IepNarrativeNames {facts} oninsert={(name) => (monthState.narrative = appendInline(monthState.narrative, name))} />
          <IconButton label={IepMonthSectionText.DRAFT_FROM_WEEKS} icon={WandSparkles} variant={ButtonVariant.GHOST} size={IconButtonSize.COMPACT} onclick={() => void monthState.draftObservation()} />
        </div>
        <Textarea id="month-narrative" label={IepMonthSectionText.NARRATIVE_LABEL} required rows={8} maxlength={monthState.maxNarrative} bind:value={monthState.narrative} />
      {:else if narrativeFilled}
        <p class="text">{snapshot?.narrative}</p>
      {:else}
        <p class="muted">{monthState.report ? IepMonthSectionText.NARRATIVE_EMPTY : IepMonthSectionText.NO_REPORT}</p>
      {/if}
    </IepDocSection>

    <IepDocSection
      id={SECTION.RECOMMENDATIONS}
      number={4}
      title={IepMonthSectionText.RECOMMENDATIONS}
      editing={monthState.editing && monthState.part === "recommendations"}
      canEdit={monthState.canEdit && !monthState.editing}
      formId="month-recommendations-form"
      refusal={monthState.refusal}
      onedit={() => monthState.edit("recommendations")}
      onsubmit={() => monthState.save()}
    >
      {#if monthState.editing && monthState.part === "recommendations"}
        <div class="helpers">
          <IconButton label={IepMonthSectionText.FILL_FROM_WEEKS} icon={ListPlus} variant={ButtonVariant.GHOST} size={IconButtonSize.COMPACT} onclick={() => void monthState.fillRecommendations()} />
        </div>
        <LongPointsInput id="month-recommendations" label={IepMonthSectionText.RECOMMENDATIONS_LABEL} points={monthState.recommendations} pointMax={monthState.maxRecommendation} showTotal={false} plain onchange={(points) => (monthState.recommendations = points)} />
      {:else if recommendations.length > 0}
        <PointList points={recommendations} />
      {:else}
        <p class="muted">{monthState.report ? IepMonthSectionText.RECOMMENDATIONS_EMPTY : IepMonthSectionText.NO_REPORT}</p>
      {/if}
    </IepDocSection>

    <IepDocSection id={SECTION.WEEKS} number={5} title={IepMonthSectionText.WEEKS}>
      <IepMonthWeeks {studentId} rows={weeks} />
    </IepDocSection>

    <IepDocSection id={SECTION.REPORT} number={6} title={IepMonthSectionText.REPORT}>
      <IepReportPanel {studentId} state={reportState} empty={IepMonthSectionText.NO_REPORT} onchanged={() => monthState.load(month)} />
    </IepDocSection>

    {#if monthState.editing}
      <ActionBar label={IepMonthSectionText.NARRATIVE} cancelLabel={IepWeeklySectionText.CANCEL} saveLabel={IepWeeklySectionText.SAVE} form={monthState.part === "narrative" ? "month-narrative-form" : "month-recommendations-form"} saving={monthState.saving} disabled={!monthState.canSave} oncancel={() => monthState.cancel()}>
        {monthState.part === "narrative" ? IepMonthSectionText.NARRATIVE : IepMonthSectionText.RECOMMENDATIONS}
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

  .bar {
    display: flex;
    flex-wrap: wrap;
    align-items: flex-start;
    justify-content: space-between;
    gap: var(--space-4);
  }

  .title {
    display: flex;
    flex: 1 1 20rem;
    flex-direction: column;
    gap: var(--space-2);
    min-width: 0;

    h1 {
      margin: 0;
      font-size: var(--text-lg);
    }
  }

  .meta {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--space-2) var(--space-3);
    margin: 0;
    color: var(--color-text-muted);
    font-size: var(--text-sm);

    strong {
      color: var(--color-primary);
    }
  }

  .muted {
    margin: 0;
    color: var(--color-text-muted);
    font-size: var(--text-sm);
  }

  .helpers {
    display: flex;
    flex-wrap: wrap;
    justify-content: flex-end;
    gap: var(--space-1);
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
    margin: var(--space-3) 0 0;
    font-size: var(--text-sm);

    > div {
      display: grid;
      grid-template-columns: minmax(8rem, 12rem) minmax(0, 1fr);
      gap: var(--space-4);

      @include mobile {
        grid-template-columns: minmax(0, 1fr);
        gap: var(--space-1);
      }
    }

    dt {
      color: var(--color-text-muted);
      font-weight: 600;
    }

    dd {
      margin: 0;
      color: var(--color-primary);
    }
  }
</style>
