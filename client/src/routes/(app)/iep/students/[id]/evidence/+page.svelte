<script lang="ts">
  import { onDestroy, onMount, untrack } from "svelte";
  import { goto } from "$app/navigation";
  import IepEvidenceAttachments from "#lib/components/iep/IepEvidenceAttachments.svelte";
  import IepEvidenceGoal from "#lib/components/iep/IepEvidenceGoal.svelte";
  import IepEvidenceNotes from "#lib/components/iep/IepEvidenceNotes.svelte";
  import IepEvidenceReopenDialog from "#lib/components/iep/IepEvidenceReopenDialog.svelte";
  import IepEvidenceVersions from "#lib/components/iep/IepEvidenceVersions.svelte";
  import { Badge, Button, Card, EmptyState, ErrorState, InlineLoader, Select } from "#lib/components/ui/index.ts";
  import { LoadStatus } from "#lib/constants/academic.ts";
  import { IepEvidenceText, IepGoalListText, IepPeriodText } from "#lib/constants/copy.ts";
  import { IepEvidenceState } from "#lib/constants/iep.ts";
  import { Permission } from "#lib/constants/permissions.ts";
  import { Route } from "#lib/constants/routes.ts";
  import { ButtonVariant } from "#lib/constants/ui.ts";
  import { schoolToday } from "#lib/stores/attendance-day.svelte.ts";
  import { useIepStudent } from "#lib/stores/iep-student-context.ts";
  import { IepEvidenceWeekState } from "#lib/stores/iep-evidence.svelte.ts";
  import { session } from "#lib/stores/session.svelte.ts";
  import { EVIDENCE_STATE_LABEL, EVIDENCE_STATE_TONE, EvidenceSection, evidenceSummary, sectionTitle } from "#lib/utils/iep-evidence.ts";
  import { firstPoint, restPoints } from "#lib/utils/points.ts";
  import { canWriteReports } from "#lib/utils/iep-report.ts";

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

  const evidence = $derived(ws.evidence);
  const entryOf = (goalId: string) => evidence?.entries.find((entry) => entry.goal_id === goalId) ?? null;
  // Entries of goals that are no longer active, such as one achieved by this very week.
  const closedEntries = $derived(evidence ? evidence.entries.filter((entry) => !evidence.goals.some((goal) => goal.id === entry.goal_id)) : []);
  const summary = $derived(evidence ? evidenceSummary(evidence.goals, evidence.entries) : null);
  const locked = $derived(evidence?.state === IepEvidenceState.SUBMITTED);
</script>

{#if allowed}
  <section class="page">
    {#if ws.status === LoadStatus.OK && evidence}
      <div class="bar">
        <div class="week">
          <!-- A plan of one week has no other week to choose; the weeks of the student are also in the card beside the page. -->
          {#if ws.options.length > 1}
            <Select id="evidence-week" label={IepEvidenceText.WEEK_LABEL} options={ws.options} value={ws.week} onchange={(week) => pickWeek(week)} />
          {/if}
          <span class="state">
            {IepEvidenceText.STATE_LABEL}
            <Badge label={EVIDENCE_STATE_LABEL[evidence.state]} tone={EVIDENCE_STATE_TONE[evidence.state]} />
          </span>
          {#if summary && summary.total > 0}
            <span class="state">{IepEvidenceText.GOALS_WRITTEN} <strong>{summary.written} / {summary.total}</strong></span>
            <span class="state">{IepEvidenceText.GOALS_ACHIEVED} <strong>{summary.achieved}</strong></span>
          {/if}
        </div>
        <div class="actions">
          {#if ws.canManage}
            <Button label={IepEvidenceText.REOPEN} variant={ButtonVariant.OUTLINE} onclick={() => ws.openReopen()} />
          {/if}
          {#if ws.canDiscard}
            <Button label={IepGoalListText.DISCARD} variant={ButtonVariant.OUTLINE} onclick={() => ws.discard()} />
          {/if}
          {#if ws.open}
            <Button label={IepEvidenceText.SAVE} variant={ButtonVariant.OUTLINE} disabled={!ws.canSave} loading={ws.saving} onclick={() => ws.save()} />
            <Button label={IepEvidenceText.SUBMIT} disabled={!ws.canSubmit} loading={ws.saving} onclick={() => ws.submit()} />
          {/if}
        </div>
      </div>
      {#if ws.notStarted}
        <p class="note">{IepEvidenceText.NOT_STARTED}</p>
      {/if}
      {#if locked}
        <p class="note">{evidence.can_manage ? IepEvidenceText.LOCKED_MANAGER_NOTE : IepEvidenceText.LOCKED_NOTE}</p>
      {/if}
      {#if evidence.no_school}
        <EmptyState title={IepPeriodText.NO_SCHOOL_TITLE} message="{IepPeriodText.NO_SCHOOL_MESSAGE} {evidence.holiday_names.join(', ')}" />
      {:else if evidence.goals.length === 0 && closedEntries.length === 0}
        <EmptyState title={IepEvidenceText.NO_GOALS} />
      {:else}
        <Card>
        <section class="progress" aria-labelledby="evidence-progress-title">
        <h2 id="evidence-progress-title">{sectionTitle(EvidenceSection.PROGRESS)}</h2>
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
        </section>
        <IepEvidenceNotes state={ws} />
        </Card>
      {/if}
      {#if ws.attachments.length > 0 || ws.canAttach}
        <IepEvidenceAttachments state={ws} />
      {/if}
      {#key `${ws.planId}:${ws.week}`}
        <IepEvidenceVersions state={ws} />
      {/key}
      <IepEvidenceReopenDialog state={ws} />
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
    gap: var(--space-6);
  }

  .bar {
    display: flex;
    flex-wrap: wrap;
    align-items: flex-end;
    justify-content: space-between;
    gap: var(--space-3);
  }

  .week {
    display: flex;
    flex-wrap: wrap;
    align-items: flex-end;
    gap: var(--space-4);
  }

  .state {
    display: inline-flex;
    align-items: center;
    gap: var(--space-2);
    min-height: var(--control-height);
    color: var(--color-text-muted);
    font-size: var(--text-sm);
  }

  .actions {
    display: flex;
    flex-wrap: wrap;
    gap: var(--space-2);
  }

  .note {
    margin: 0;
    color: var(--color-text-muted);
    font-size: var(--text-sm);
  }

  .progress {
    display: flex;
    flex-direction: column;
    gap: var(--space-4);
  }

  h2 {
    margin: 0;
    font-size: var(--text-base);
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

  strong {
    color: var(--color-primary);
    font-weight: 600;
  }
</style>
