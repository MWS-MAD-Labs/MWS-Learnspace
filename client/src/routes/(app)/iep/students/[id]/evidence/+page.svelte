<script lang="ts">
  import { onDestroy, onMount, untrack, type Snippet } from "svelte";
  import { goto } from "$app/navigation";
  import IepDocSection from "#lib/components/iep/IepDocSection.svelte";
  import IepEvidenceAttachments from "#lib/components/iep/IepEvidenceAttachments.svelte";
  import IepEvidenceGoal from "#lib/components/iep/IepEvidenceGoal.svelte";
  import IepEvidenceNotes from "#lib/components/iep/IepEvidenceNotes.svelte";
  import IepEvidenceVersions from "#lib/components/iep/IepEvidenceVersions.svelte";
  import { ActionBar, Badge, Button, EmptyState, ErrorState, InlineLoader, Select } from "#lib/components/ui/index.ts";
  import { LoadStatus } from "#lib/constants/academic.ts";
  import { IepEvidenceText, IepGoalListText, IepPeriodText, IepRevisionText, IepWeeklySectionText } from "#lib/constants/copy.ts";
  import { IepEvidenceState } from "#lib/constants/iep.ts";
  import { Permission } from "#lib/constants/permissions.ts";
  import { Route } from "#lib/constants/routes.ts";
  import { ButtonSize, ButtonVariant } from "#lib/constants/ui.ts";
  import { schoolToday } from "#lib/stores/attendance-day.svelte.ts";
  import { useIepStudent } from "#lib/stores/iep-student-context.ts";
  import { IepEvidenceWeekState } from "#lib/stores/iep-evidence.svelte.ts";
  import type { IepRevisionDraftState } from "#lib/stores/iep-revision-draft.svelte.ts";
  import { provideRevision } from "#lib/utils/iep-revision-context.ts";
  import { session } from "#lib/stores/session.svelte.ts";
  import { EVIDENCE_STATE_LABEL, EVIDENCE_STATE_TONE, WEEKLY_SECTION_TITLE, WeeklySection, evidenceSummary, weekLabelParts, weeklySectionId, weeklySectionNumber } from "#lib/utils/iep-evidence.ts";
  import { goalsWritten, notesWritten, weeklySectionItems } from "#lib/utils/iep-sections.ts";
  import { firstPoint, restPoints } from "#lib/utils/points.ts";
  import { canWriteReports } from "#lib/utils/iep-report.ts";

  // The weekly report, which the page of the week adds as its last section.
  let { report, review, draft = null }: { report?: Snippet; review?: Snippet; draft?: IepRevisionDraftState | null } = $props();

  const allowed = $derived(session.user?.permissions.includes(Permission.IEP_READ) ?? false);

  $effect(() => {
    if (session.user && !allowed) void goto(Route.HOME, { replaceState: true });
  });

  // Submitting a week can achieve a goal, so the plan tab reads the plan again when it is opened.
  const student = useIepStudent();
  const makeState = () =>
    new IepEvidenceWeekState(student.planId ?? "", schoolToday, () => {
      student.markStale();
      void student.refreshIfStale();
    });
  // The week of the evidence follows the week looked at: another week is another plan, so it is another state, read from the start.
  let ws = $state.raw(makeState());

  $effect(() => {
    const planId = student.planId;
    untrack(() => {
      if (!planId || planId === ws.planId) return;
      ws.releasePreviews();
      ws = makeState();
      if (allowed) void ws.load(startWeek());
    });
  });

  // The week looked at is chosen beside the page, so the evidence follows it within the plan of the month.
  $effect(() => {
    const week = student.weekLooked;
    untrack(() => {
      if (student.plan && allowed && ws.planId === student.planId && ws.week !== week && ws.status === LoadStatus.OK) void ws.load(week);
    });
  });

  // The week looked at when the plans are known; else the week the state picks itself.
  const startWeek = () => (student.plan ? student.weekLooked : null);

  // Another week of the plan, kept as the week looked at so the card beside the page and the address follow.
  async function pickWeek(week: string) {
    await ws.selectWeek(week);
    if (student.plan && ws.week === week) student.week = week;
  }

  // The sections of the week, for the card beside the page: which hold something.
  $effect(() => {
    student.sections = weeklySectionItems({ evidence, attachments: ws.attachments.length, withReport: report !== undefined, reportMade });
  });
  onDestroy(() => {
    student.sections = [];
  });

  // Leaving the week with text that was not saved asks first, whatever moves away from it.
  student.leaveGuard = () => ws.confirmLeave();
  onDestroy(() => {
    student.leaveGuard = null;
  });
  const mayWrite = $derived(canWriteReports(session.user?.permissions ?? []));

  onMount(() => {
    student.markStale();
    if (allowed) void ws.load(startWeek());
  });

  // Each field of the week reads this to show the flag of the coordinator who reviews it, or the point of the revision the teacher puts right.
  provideRevision({
    get draft() {
      return draft;
    },
    get ws() {
      return ws;
    },
  });
  const reviewing = $derived(draft?.active === true);

  const evidence = $derived(ws.evidence);
  const entryOf = (goalId: string) => evidence?.entries.find((entry) => entry.goal_id === goalId) ?? null;
  // Entries of goals that are no longer active, such as one achieved by this very week.
  const closedEntries = $derived(evidence ? evidence.entries.filter((entry) => !evidence.goals.some((goal) => goal.id === entry.goal_id)) : []);
  const summary = $derived(evidence ? evidenceSummary(evidence.goals, evidence.entries) : null);
  const mayEdit = $derived(ws.open && !ws.notStarted && !reviewing);
  // What the week still lacks, for the border of a section and the tick in the list of sections.
  const goalsFilled = $derived(goalsWritten(evidence));
  const notesFilled = $derived(notesWritten(evidence));
  const reportMade = $derived(student.plan?.units.find((unit) => unit.week_starting === ws.week)?.report != null);
  const locked = $derived(evidence?.state === IepEvidenceState.SUBMITTED);
</script>

{#if allowed}
  <section class="page">
    {#if ws.status === LoadStatus.OK && evidence}
      <header class="bar">
        <div class="title">
          <h1>{IepWeeklySectionText.TITLE}</h1>
          <p class="meta">
            <Badge label={EVIDENCE_STATE_LABEL[evidence.state]} tone={EVIDENCE_STATE_TONE[evidence.state]} />
            {#each weekLabelParts(ws.week) as part (part)}<span class="item">{part}</span>{/each}
            {#if summary && summary.total > 0}
              <span class="item">{IepEvidenceText.GOALS_WRITTEN} <strong>{summary.written} / {summary.total}</strong></span>
              <span class="item">{IepEvidenceText.GOALS_ACHIEVED} <strong>{summary.achieved}</strong></span>
            {/if}
          </p>
          {#if ws.notStarted}<p class="hint">{IepEvidenceText.NOT_STARTED}</p>{/if}
          {#if locked}<p class="hint">{IepEvidenceText.LOCKED_NOTE}</p>{/if}
          {#if ws.openRevisionCount > 0}<p class="hint" role="status">{IepRevisionText.SUBMIT_BLOCKED}</p>{/if}
        </div>
        <!-- Inside a student the weeks are chosen in the card beside the page; the picker is for a page that stands alone. -->
        {#if ws.options.length > 1 && !student.plan}
          <div class="week"><Select id="evidence-week" label={IepEvidenceText.WEEK_LABEL} options={ws.options} value={ws.week} onchange={(week) => pickWeek(week)} /></div>
        {/if}
        <div class="actions">
          {#if review}{@render review()}{/if}
          {#if ws.open}
            <Button label={IepEvidenceText.SUBMIT} size={ButtonSize.COMPACT} disabled={!ws.canSubmit} loading={ws.saving} onclick={() => ws.submit()} />
          {/if}
          {#if ws.canDiscard}
            <Button label={IepGoalListText.DISCARD} variant={ButtonVariant.OUTLINE} size={ButtonSize.COMPACT} onclick={() => ws.discard()} />
          {/if}
        </div>
      </header>

      {#if evidence.revision && !reviewing}
        <section class="revision-banner" aria-label={IepRevisionText.BANNER_TITLE}>
          <h2>{IepRevisionText.BANNER_TITLE}</h2>
          <p class="meta">
            {IepRevisionText.BANNER_BY} {evidence.revision.requested_by}, {evidence.revision.items.length} {IepRevisionText.POINTS}, {evidence.revision.items.filter((item) => item.resolved).length} {IepRevisionText.FIXED_COUNT}
          </p>
          {#if evidence.revision.note}<p class="note">{evidence.revision.note}</p>{/if}
        </section>
      {/if}

      <div class="sections">
        <IepDocSection
          id={weeklySectionId(WeeklySection.GOALS)}
          number={weeklySectionNumber(WeeklySection.GOALS)}
          title={WEEKLY_SECTION_TITLE[WeeklySection.GOALS]}
          needed={ws.open && !goalsFilled}
          editing={ws.isEditingSection(WeeklySection.GOALS)}
          canEdit={mayEdit && !ws.isEditingSection(WeeklySection.GOALS)}
          refusal={ws.refusal}
          formId="weekly-form-goals"
          onedit={() => ws.editSection(WeeklySection.GOALS)}
          onsubmit={() => ws.saveSection()}
        >
          {#if evidence.no_school}
            <EmptyState title={IepPeriodText.NO_SCHOOL_TITLE} message="{IepPeriodText.NO_SCHOOL_MESSAGE} {evidence.holiday_names.join(', ')}" />
          {:else if evidence.goals.length === 0 && closedEntries.length === 0}
            <EmptyState title={IepEvidenceText.NO_GOALS} />
          {:else}
            <div class="goals">
              {#each evidence.goals as goal (goal.id)}
                <IepEvidenceGoal
                  goalId={goal.id}
                  number={goal.number}
                  title={firstPoint(goal.goal_text)}
                  goalRest={restPoints(goal.goal_text)}
                  entry={entryOf(goal.id)}
                  form={ws.forms[goal.id]}
                  note={!goal.can_write && mayWrite ? IepEvidenceText.NOT_YOURS : undefined}
                  state={ws}
                />
              {/each}
              {#each closedEntries as entry (entry.id)}
                <IepEvidenceGoal goalId={entry.goal_id} title={firstPoint(entry.goal_text)} {entry} state={ws} />
              {/each}
            </div>
          {/if}
        </IepDocSection>

        {#if !evidence.no_school}
          <IepDocSection
            id={weeklySectionId(WeeklySection.NOTES)}
            number={weeklySectionNumber(WeeklySection.NOTES)}
            title={WEEKLY_SECTION_TITLE[WeeklySection.NOTES]}
            needed={ws.open && !notesFilled}
            editing={ws.isEditingSection(WeeklySection.NOTES)}
            canEdit={mayEdit && !ws.isEditingSection(WeeklySection.NOTES)}
            refusal={ws.refusal}
            formId="weekly-form-notes"
            onedit={() => ws.editSection(WeeklySection.NOTES)}
            onsubmit={() => ws.saveSection()}
          >
            <IepEvidenceNotes state={ws} />
          </IepDocSection>
        {/if}

        <IepDocSection id={weeklySectionId(WeeklySection.ATTACHMENTS)} number={weeklySectionNumber(WeeklySection.ATTACHMENTS)} title={WEEKLY_SECTION_TITLE[WeeklySection.ATTACHMENTS]}>
          <IepEvidenceAttachments state={ws} />
        </IepDocSection>

        <IepDocSection id={weeklySectionId(WeeklySection.VERSIONS)} number={weeklySectionNumber(WeeklySection.VERSIONS)} title={WEEKLY_SECTION_TITLE[WeeklySection.VERSIONS]}>
          {#key `${ws.planId}:${ws.week}`}
            <IepEvidenceVersions state={ws} />
          {/key}
        </IepDocSection>

        {#if report}
          <IepDocSection id={weeklySectionId(WeeklySection.REPORT)} number={weeklySectionNumber(WeeklySection.REPORT)} title={WEEKLY_SECTION_TITLE[WeeklySection.REPORT]}>
            {@render report()}
          </IepDocSection>
        {/if}
      </div>

      {#if ws.anyEditing}
        <ActionBar label={IepWeeklySectionText.EDITING} cancelLabel={IepWeeklySectionText.CANCEL} saveLabel={IepEvidenceText.SAVE} form="weekly-form" onsave={() => ws.saveSection()} saving={ws.saving} disabled={!ws.canSave} oncancel={() => ws.cancelEdit()}>
          {IepWeeklySectionText.EDITING}
        </ActionBar>
      {/if}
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

  .revision-banner {
    display: flex;
    flex-direction: column;
    gap: var(--space-1);
    padding: var(--space-3) var(--space-4);
    border-inline-start: 4px solid var(--color-primary);
    border-radius: var(--radius-md);
    background: var(--color-primary-soft);

    h2 {
      margin: 0;
      color: var(--color-primary);
      font-size: var(--text-base);
    }

    p {
      margin: 0;
      font-size: var(--text-sm);
    }

    .meta {
      color: var(--color-text-muted);
    }

    .note {
      white-space: pre-wrap;
    }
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

  // The buttons as wide as the card of sections beside the page, so the two columns line up: one by itself the whole width.
  .actions {
    display: flex;
    flex-direction: column;
    gap: var(--space-2);
    width: 12rem;
  }

  .sections {
    display: flex;
    flex-direction: column;
    gap: var(--space-4);
    min-width: 0;
  }

  .goals {
    display: flex;
    flex-direction: column;
    gap: var(--space-5, var(--space-4));
  }

  .goals > :global(.goal + .goal) {
    padding-top: var(--space-5, var(--space-4));
    border-top: 1px solid var(--color-border-subtle);
  }

  // What the sections write inside them, with the same look as the sections of the semester.
  .sections :global {
    @include program-form;
  }

  strong {
    color: var(--color-primary);
    font-weight: 600;
  }
</style>
