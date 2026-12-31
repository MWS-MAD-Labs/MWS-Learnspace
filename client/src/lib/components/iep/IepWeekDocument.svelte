<script lang="ts">
  import { onDestroy, onMount, untrack, type Snippet } from "svelte";
  import { goto } from "$app/navigation";
  import IepDocSection from "./IepDocSection.svelte";
  import IepEvidenceAttachments from "./IepEvidenceAttachments.svelte";
  import IepWeekDecision from "./IepWeekDecision.svelte";
  import IepWeekForm from "./IepWeekForm.svelte";
  import IepWeekGoals from "./IepWeekGoals.svelte";
  import IepWeeklyTables from "./IepWeeklyTables.svelte";
  import { Badge, EmptyState, ErrorState, InlineLoader, Select } from "#lib/components/ui/index.ts";
  import { LoadStatus } from "#lib/constants/academic.ts";
  import { IepEvidenceText, IepPeriodText, IepWeekSendText, IepWeeklySectionText } from "#lib/constants/copy.ts";
  import { Permission } from "#lib/constants/permissions.ts";
  import { Route, iepPlanIepRoute } from "#lib/constants/routes.ts";
  import { schoolToday } from "#lib/stores/attendance-day.svelte.ts";
  import { useIepStudent } from "#lib/stores/iep-student-context.ts";
  import { IepEvidenceWeekState } from "#lib/stores/iep-evidence.svelte.ts";
  import { IepWeekDecisionState } from "#lib/stores/iep-week-decision.svelte.ts";
  import { IepWeekFormState } from "#lib/stores/iep-week-form.svelte.ts";
  import { IepWeekGoalsState } from "#lib/stores/iep-week-goals.svelte.ts";
  import { session } from "#lib/stores/session.svelte.ts";
  import { WEEKLY_SECTION_TITLE, WeeklySection, evidenceSummary, weekLabelParts, weekProgress, weeklySectionId, weeklySectionNumber } from "#lib/utils/iep-evidence.ts";
  import { weeklySectionItems } from "#lib/utils/iep-sections.ts";

  // The week as it was written, to read: how far it went in review, its goals and notes as tables, its photos, and the weekly report
  // the page of the week adds as its last section. Nothing is written here.
  let { report, review }: { report?: Snippet; review?: Snippet } = $props();

  const allowed = $derived(session.user?.permissions.includes(Permission.IEP_READ) ?? false);

  $effect(() => {
    if (session.user && !allowed) void goto(Route.HOME, { replace: true });
  });

  const student = useIepStudent();
  // The week of the evidence follows the week looked at: another week is another plan, so it is another state, read from the start.
  let ws = $state.raw(new IepEvidenceWeekState(student.planId ?? "", schoolToday));

  $effect(() => {
    const planId = student.planId;
    untrack(() => {
      if (!planId || planId === ws.planId) return;
      ws.releasePreviews();
      ws = new IepEvidenceWeekState(planId, schoolToday);
      if (allowed) void ws.load(startWeek());
    });
  });

  $effect(() => {
    const week = student.weekLooked;
    untrack(() => {
      if (student.plan && allowed && ws.planId === student.planId && ws.week !== week && ws.status === LoadStatus.OK) void ws.load(week);
    });
  });

  // The goals of the week are picked by the teacher of the student, from the goals the coordinator approved.
  const pickerKey = $derived(student.design?.can_write === true && student.planId && ws.evidence && !ws.evidence.no_school ? `${student.planId}|${ws.week}` : null);
  let picker = $state.raw<IepWeekGoalsState | null>(null);

  // A new state for each plan and week, so what was ticked for one is not carried to another.
  $effect(() => {
    const key = pickerKey;
    untrack(() => {
      if (!key) {
        picker = null;
        return;
      }
      const [planId, week] = key.split("|") as [string, string];
      picker = new IepWeekGoalsState(planId, week, () => void ws.load(ws.week));
      void picker.load();
    });
  });

  // The form follows the evidence read: a week read again after a save or a pick is a fresh form.
  let form = $state.raw<IepWeekFormState | null>(null);

  $effect(() => {
    const current = ws.evidence;
    const planId = student.planId;
    untrack(() => {
      const open = current && planId && current.can_write && !current.no_school && current.goals.length > 0;
      if (!open) form = null;
      else if (form && form.planId === planId && form.evidence.week_starting === current.week_starting) form.refresh(current);
      else form = new IepWeekFormState(current, planId, () => void ws.load(ws.week));
    });
  });

  const startWeek = () => (student.plan ? student.weekLooked : null);

  async function pickWeek(week: string) {
    await ws.selectWeek(week);
    if (student.plan && ws.week === week) student.week = week;
  }

  $effect(() => {
    student.sections = weeklySectionItems({ evidence, attachments: ws.attachments.length, withReport: report !== undefined, reportMade });
  });
  onDestroy(() => {
    student.sections = [];
  });

  // Decided, the week and the report it makes are read again.
  const decision = new IepWeekDecisionState(async () => {
    await ws.load(ws.week);
    student.markStale();
    await student.refreshIfStale();
  });

  onMount(() => {
    student.markStale();
    if (allowed) void ws.load(startWeek());
  });

  const evidence = $derived(ws.evidence);
  const summary = $derived(evidence ? evidenceSummary(evidence.goals, evidence.entries) : null);
  const progress = $derived(evidence ? weekProgress(evidence) : null);
  const reportMade = $derived(student.plan?.units.find((unit) => unit.week_starting === ws.week)?.report != null);
</script>

{#if allowed}
  <section class="page">
    {#if ws.status === LoadStatus.OK && evidence && progress}
      <header class="bar">
        <div class="title">
          <h1>{IepWeeklySectionText.TITLE}</h1>
          <p class="meta">
            <Badge label={progress.label} tone={progress.tone} />
            {#each weekLabelParts(ws.week) as part (part)}<span class="item">{part}</span>{/each}
            {#if summary && summary.total > 0}
              <span class="item">{IepEvidenceText.GOALS_WRITTEN} <strong>{summary.written} / {summary.total}</strong></span>
              <span class="item">{IepEvidenceText.GOALS_ACHIEVED} <strong>{summary.achieved}</strong></span>
            {/if}
          </p>
          {#if evidence.review_status === "REVISION_REQUESTED" && evidence.review_note}<p class="hint">{IepWeeklySectionText.REVISION_NOTE}: {evidence.review_note}</p>{/if}
          {#if evidence.review_blocked}<p class="hint" role="note">{IepWeekSendText.REVIEW_BLOCKED}</p>{/if}
        </div>
        {#if ws.options.length > 1 && !student.plan}
          <div class="week"><Select id="evidence-week" label={IepEvidenceText.WEEK_LABEL} options={ws.options} value={ws.week} onchange={(week) => pickWeek(week)} /></div>
        {/if}
        {#if review || evidence.can_review}
          <div class="actions">
            {#if review}{@render review()}{/if}
            {#if evidence.can_review}<IepWeekDecision {decision} {evidence} />{/if}
          </div>
        {/if}
      </header>

      {#if picker}
        <IepWeekGoals state={picker} planGoalCount={student.design?.goals.length ?? 0} planIepHref={iepPlanIepRoute(student.studentId)} />
      {/if}

      <div class="sections">
        <IepDocSection id={weeklySectionId(WeeklySection.GOALS)} number={weeklySectionNumber(WeeklySection.GOALS)} title={WEEKLY_SECTION_TITLE[WeeklySection.GOALS]}>
          {#if evidence.no_school}
            <EmptyState title={IepPeriodText.NO_SCHOOL_TITLE} message="{IepPeriodText.NO_SCHOOL_MESSAGE} {evidence.holiday_names.join(', ')}" />
          {:else if evidence.goals.length === 0 && evidence.entries.length === 0}
            <EmptyState title={IepEvidenceText.NO_GOALS} />
          {:else if form}
            <IepWeekForm state={form} part="goals" />
          {:else}
            <IepWeeklyTables {evidence} />
          {/if}
        </IepDocSection>

        {#if form}
          <IepDocSection id={weeklySectionId(WeeklySection.NOTES)} number={weeklySectionNumber(WeeklySection.NOTES)} title={WEEKLY_SECTION_TITLE[WeeklySection.NOTES]}>
            <IepWeekForm state={form} part="notes" />
          </IepDocSection>
        {/if}

        <IepDocSection id={weeklySectionId(WeeklySection.ATTACHMENTS)} number={weeklySectionNumber(WeeklySection.ATTACHMENTS)} title={WEEKLY_SECTION_TITLE[WeeklySection.ATTACHMENTS]}>
          <IepEvidenceAttachments state={ws} />
        </IepDocSection>

        {#if report}
          <IepDocSection id={weeklySectionId(WeeklySection.REPORT)} number={weeklySectionNumber(WeeklySection.REPORT)} title={WEEKLY_SECTION_TITLE[WeeklySection.REPORT]}>
            {@render report()}
          </IepDocSection>
        {/if}
      </div>
    {:else if ws.status === LoadStatus.FORBIDDEN || ws.status === LoadStatus.NOT_FOUND}
      <EmptyState title={IepEvidenceText.FAILED_TITLE} />
    {:else if ws.status === LoadStatus.UNAVAILABLE}
      <ErrorState title={IepEvidenceText.FAILED_TITLE} onretry={() => ws.load()} />
    {:else}
      <InlineLoader label={IepEvidenceText.LOADING} />
    {/if}
  </section>
{/if}

<style lang="scss">
  .page {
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
  }

  h1 {
    margin: 0;
    font-size: var(--text-lg);
  }

  .meta,
  .hint {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--space-3);
    margin: 0;
    color: var(--color-text-muted);
    font-size: var(--text-sm);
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
  }

  .actions {
    display: flex;
    flex-direction: column;
    gap: var(--space-2);
    align-items: flex-end;
  }

  .sections {
    display: flex;
    flex-direction: column;
    gap: var(--space-4);
    min-width: 0;
  }

  strong {
    color: var(--color-primary);
    font-weight: 600;
  }
</style>
