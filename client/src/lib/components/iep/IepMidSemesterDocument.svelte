<script lang="ts">
  import { onDestroy, untrack } from "svelte";
  import { page } from "$app/state";
  import { ListPlus, Pencil, WandSparkles } from "@lucide/svelte";
  import { ActionBar, ErrorState, IconButton, InlineLoader, PointList, Textarea } from "#lib/components/ui/index.ts";
  import { LoadStatus } from "#lib/constants/academic.ts";
  import { IepMidText, IepMonthSectionText, IepWeeklySectionText, IepWeeklyText } from "#lib/constants/copy.ts";
  import { iepProgramViewRoute } from "#lib/constants/routes.ts";
  import { ButtonVariant, IconButtonSize } from "#lib/constants/ui.ts";
  import { IepMidSemesterState } from "#lib/stores/iep-mid-semester.svelte.ts";
  import { IepReportState } from "#lib/stores/iep-report.svelte.ts";
  import { useIepStudent } from "#lib/stores/iep-student-context.ts";
  import { appendInline, appendNarrative } from "#lib/utils/iep-narrative.ts";
  import { narrativeValues, studentFacts } from "#lib/utils/iep-narrative-tokens.ts";
  import { goalTitle, midApproved, midGoalRows, midMonthRows, midMonths } from "#lib/utils/iep-mid.ts";
  import { reportPeriodLabel } from "#lib/utils/iep-report.ts";
  import { MID_SECTION, midSectionItems } from "#lib/utils/iep-sections.ts";
  import { monthYearLabel, shortMonthLabel } from "#lib/utils/school-date.ts";
  import GoalTag from "./GoalTag.svelte";
  import IepDocSection from "./IepDocSection.svelte";
  import IepMidMonths from "./IepMidMonths.svelte";
  import IepGoalReadList from "./IepGoalReadList.svelte";
  import IepNarrativeInsert from "./IepNarrativeInsert.svelte";
  import IepNarrativeNames from "./IepNarrativeNames.svelte";
  import IepReportPanel from "./IepReportPanel.svelte";
  import IepWeekReviewBar from "./IepWeekReviewBar.svelte";
  import LongPointsInput from "./LongPointsInput.svelte";

  // The middle of the semester as a document of numbered sections, the same card as the month: the goals with their score in each month, what the
  // SE teacher says of each goal, what the parents are asked to do, the months it sums up, and its report. What is done with the report is at the top.
  let { studentId }: { studentId: string } = $props();

  const student = useIepStudent();
  // svelte-ignore state_referenced_locally
  const mid = new IepMidSemesterState(studentId);
  const SECTION = MID_SECTION;
  const snapshot = $derived(mid.report?.current.snapshot ?? null);
  const goals = $derived(snapshot ? midGoalRows(snapshot) : []);
  const columns = $derived(midMonths(goals));
  const months = $derived(snapshot ? midMonthRows(student.calendar, mid.items, snapshot.period_start, snapshot.period_end) : []);
  const summary = $derived(midApproved(months));
  const recommendations = $derived(snapshot?.recommendations ?? []);
  const said = $derived(goals.filter((goal) => mid.noteOf(goal.id).trim() !== "").length);
  const period = $derived(mid.report ? reportPeriodLabel(mid.report.period_start, mid.report.period_end) : "");
  const facts = $derived(mid.report ? studentFacts(mid.report, period) : []);
  const values = $derived(mid.report ? narrativeValues(mid.report, period) : undefined);
  const writingGoal = $derived(mid.part?.kind === "goal");
  const monthColumns = $derived(columns.map((key) => ({ key, label: shortMonthLabel(`${key}-01`), title: monthYearLabel(`${key}-01`) })));

  // The report is read once here, for the bar at the top and for the panel at the end to tell the same.
  const reportState = $derived(mid.report ? new IepReportState(mid.report.id) : null);
  $effect(() => {
    const current = reportState;
    if (current) untrack(() => void current.load());
  });

  // Send to Coordinator is at the right of the row of tabs.
  $effect(() => {
    const current = reportState;
    if (!student.barHosted || !current?.report?.can_submit) return;
    student.claimActions("mid-semester", [{ key: "send", label: IepWeeklyText.SEND, primary: true, loading: current.saving, disabled: false, run: () => void current.submit() }]);
    return () => student.releaseActions("mid-semester");
  });

  // The report chosen beside the page, or the latest; the page reads it again when another is chosen.
  $effect(() => {
    void mid.load(page.url.searchParams.get("report"));
  });

  $effect(() => {
    student.sections = midSectionItems({ goals: goals.length, achievement: goals.length > 0 && said === goals.length, recommendations: recommendations.length > 0, monthsReported: summary.total > 0 && summary.approved === summary.total, reported: mid.report !== null });
  });
  onDestroy(() => {
    student.sections = [];
  });
</script>

{#if mid.status === LoadStatus.LOADING}
  <InlineLoader label={IepMidText.MONTHS} />
{:else if mid.status !== LoadStatus.OK}
  <ErrorState title={IepMidText.FAILED} onretry={() => mid.load()} />
{:else if !mid.report}
  <p class="muted">{IepMidText.NO_REPORT}</p>
{:else}
  <section class="document">
    <header class="bar">
      <div class="title">
        <h1>{IepMidText.TITLE}</h1>
        <p class="meta">
          <span class="item">{period}</span>
          <span class="item"><strong>{summary.approved} / {summary.total}</strong> {IepMidText.MONTHS_APPROVED}</span>
          <span class="item"><strong>{goals.length}</strong> {IepMonthSectionText.GOALS_COUNT}</span>
        </p>
      </div>
      <IepWeekReviewBar state={reportState} {studentId} sheet={{ href: iepProgramViewRoute(studentId) }} onrevise={() => reportState?.openRevision()} sendHosted={student.holdsActions("mid-semester")} />
    </header>
    {#if mid.report.can_submit === false && mid.report.status === "GENERATED" && summary.approved < summary.total}<p class="muted">{IepMidText.NEEDS_MONTHS}</p>{/if}

    <IepDocSection plain id={SECTION.TARGETS} number={1} title={IepMidText.GOALS}>
      {#if goals.length > 0}
        <IepGoalReadList {goals} details={false} />
      {:else}
        <p class="muted">{IepMonthSectionText.NO_GOALS}</p>
      {/if}
    </IepDocSection>

    <IepDocSection plain id={SECTION.GOALS} number={2} title={IepMonthSectionText.GOALS_PROGRESS}>
      {#if goals.length > 0}
        <IepGoalReadList {goals} columns={monthColumns} scoreOf={(goal) => goal.byMonth} scoresLabel={IepMidText.SCORES_BY_MONTH} final={IepMidText.SCORE} />
      {:else}
        <p class="muted">{IepMonthSectionText.NO_GOALS}</p>
      {/if}
    </IepDocSection>

    <IepDocSection plain id={SECTION.ACHIEVEMENT} number={3} title={IepMidText.ACHIEVEMENT} needed={mid.canEdit && said < goals.length} editing={writingGoal} formId="mid-achievement-form" refusal={mid.refusal} onsubmit={() => mid.save()}>
      {#each goals as goal (goal.id)}
        <div class="achievement">
          <div class="head">
            <div class="who"><GoalTag number={goal.number} /><strong>{goalTitle(goal)}</strong></div>
            {#if mid.canEdit && !mid.editing}
              <IconButton label="{IepMidText.EDIT_ACHIEVEMENT}: {goal.number}" icon={Pencil} variant={ButtonVariant.GHOST} size={IconButtonSize.COMPACT} onclick={() => mid.edit({ kind: "goal", goalId: goal.id })} />
            {/if}
          </div>
          {#if mid.isWriting(goal.id)}
            <div class="helpers">
              <IepNarrativeInsert snapshot={snapshot ?? undefined} {values} oninsert={(words) => (mid.note = appendNarrative(mid.note, words))} />
              <IepNarrativeNames {facts} oninsert={(name) => (mid.note = appendInline(mid.note, name))} />
              <IconButton label={IepMidText.DRAFT_FROM_MONTHS} icon={WandSparkles} variant={ButtonVariant.GHOST} size={IconButtonSize.COMPACT} onclick={() => void mid.draftNote()} />
            </div>
            <Textarea id="mid-goal-{goal.id}" label={IepMidText.ACHIEVEMENT_LABEL} required rows={8} maxlength={mid.maxNote} bind:value={mid.note} />
          {:else if mid.noteOf(goal.id).trim() !== ""}
            <p class="text">{mid.noteOf(goal.id)}</p>
          {:else}
            <p class="muted">{IepMidText.ACHIEVEMENT_EMPTY}</p>
          {/if}
        </div>
      {/each}
    </IepDocSection>

    <IepDocSection
      plain
      id={SECTION.RECOMMENDATIONS}
      number={4}
      title={IepMonthSectionText.RECOMMENDATIONS}
      editing={mid.part?.kind === "recommendations"}
      canEdit={mid.canEdit && !mid.editing}
      formId="mid-recommendations-form"
      refusal={mid.refusal}
      onedit={() => mid.edit({ kind: "recommendations" })}
      onsubmit={() => mid.save()}
    >
      {#if mid.part?.kind === "recommendations"}
        <div class="helpers">
          <IconButton label={IepMonthSectionText.FILL_FROM_WEEKS} icon={ListPlus} variant={ButtonVariant.GHOST} size={IconButtonSize.COMPACT} onclick={() => void mid.fillRecommendations()} />
        </div>
        <LongPointsInput id="mid-recommendations" label={IepMonthSectionText.RECOMMENDATIONS_LABEL} points={mid.recommendations} pointMax={mid.maxRecommendation} showTotal={false} plain onchange={(points) => (mid.recommendations = points)} />
      {:else if recommendations.length > 0}
        <PointList points={recommendations} />
      {:else}
        <p class="muted">{IepMonthSectionText.RECOMMENDATIONS_EMPTY}</p>
      {/if}
    </IepDocSection>

    <IepDocSection plain id={SECTION.MONTHS} number={5} title={IepMidText.MONTHS}>
      <IepMidMonths {studentId} rows={months} />
    </IepDocSection>

    <IepDocSection plain id={SECTION.REPORT} number={6} title={IepMidText.REPORT}>
      <IepReportPanel {studentId} state={reportState} empty={IepMidText.NO_REPORT} onchanged={() => mid.load()} />
    </IepDocSection>

    {#if mid.editing}
      <ActionBar label={IepMidText.ACHIEVEMENT} cancelLabel={IepWeeklySectionText.CANCEL} saveLabel={IepWeeklySectionText.SAVE} form={writingGoal ? "mid-achievement-form" : "mid-recommendations-form"} saving={mid.saving} disabled={!mid.canSave} oncancel={() => mid.cancel()}>
        {writingGoal ? IepMidText.ACHIEVEMENT : IepMonthSectionText.RECOMMENDATIONS}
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

  .achievement {
    display: flex;
    flex-direction: column;
    gap: var(--space-2);
    padding-block: var(--space-3);

    & + & {
      border-top: 1px solid var(--color-border-subtle);
    }
  }

  .head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-3);
  }

  .who {
    display: flex;
    align-items: center;
    gap: var(--space-2);
    min-width: 0;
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
    color: var(--color-text);
    font-size: var(--text-sm);
    line-height: 1.6;
    white-space: pre-wrap;
    overflow-wrap: anywhere;
  }

  // A dot between the parts of the line, not a comma.
  .item + .item::before {
    content: "";
    display: inline-block;
    width: 3px;
    height: 3px;
    margin-inline-end: var(--space-3);
    vertical-align: middle;
    background: var(--color-border-strong);
    border-radius: 50%;
  }
</style>
