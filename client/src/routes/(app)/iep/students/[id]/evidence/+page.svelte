<script lang="ts">
  import { onMount } from "svelte";
  import { goto } from "$app/navigation";
  import IepEvidenceAttachments from "#lib/components/iep/IepEvidenceAttachments.svelte";
  import IepEvidenceGoal from "#lib/components/iep/IepEvidenceGoal.svelte";
  import IepEvidenceNotes from "#lib/components/iep/IepEvidenceNotes.svelte";
  import IepScoringGuide from "#lib/components/iep/IepScoringGuide.svelte";
  import IepEvidenceReopenDialog from "#lib/components/iep/IepEvidenceReopenDialog.svelte";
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
  const state = new IepEvidenceWeekState(student.planId ?? "", schoolToday, () => {
    student.markStale();
    void student.refreshIfStale();
  });
  const mayWrite = $derived(canWriteReports(session.user?.permissions ?? []));

  onMount(() => {
    student.markStale();
    if (allowed) {
      state.load();
      }
  });

  const evidence = $derived(state.evidence);
  const entryOf = (goalId: string) => evidence?.entries.find((entry) => entry.goal_id === goalId) ?? null;
  // Entries of goals that are no longer active, such as one achieved by this very week.
  const closedEntries = $derived(evidence ? evidence.entries.filter((entry) => !evidence.goals.some((goal) => goal.id === entry.goal_id)) : []);
  const summary = $derived(evidence ? evidenceSummary(evidence.goals, evidence.entries) : null);
  const locked = $derived(evidence?.state === IepEvidenceState.SUBMITTED);
</script>

{#if allowed}
  <section class="page">
    {#if state.status === LoadStatus.OK && evidence}
      <div class="bar">
        <div class="week">
          <!-- A plan of one week has no other week to choose: the weeks of the student are in the panel beside the page. -->
          {#if state.options.length > 1}
            <Select id="evidence-week" label={IepEvidenceText.WEEK_LABEL} options={state.options} value={state.week} onchange={(week) => state.selectWeek(week)} />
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
          {#if state.canManage}
            <Button label={IepEvidenceText.REOPEN} variant={ButtonVariant.OUTLINE} onclick={() => state.openReopen()} />
          {/if}
          {#if state.canDiscard}
            <Button label={IepGoalListText.DISCARD} variant={ButtonVariant.OUTLINE} onclick={() => state.discard()} />
          {/if}
          {#if state.open}
            <Button label={IepEvidenceText.SAVE} variant={ButtonVariant.OUTLINE} disabled={!state.canSave} loading={state.saving} onclick={() => state.save()} />
            <Button label={IepEvidenceText.SUBMIT} disabled={!state.canSubmit} loading={state.saving} onclick={() => state.submit()} />
          {/if}
        </div>
      </div>
      {#if state.notStarted}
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
              title={firstPoint(goal.goal_text)}
              goalRest={restPoints(goal.goal_text)}
              entry={entryOf(goal.id)}
              form={state.forms[goal.id]}
              note={!goal.can_write && mayWrite ? IepEvidenceText.NOT_YOURS : undefined}
              {state}
            />
          {/each}
          {#each closedEntries as entry (entry.id)}
            <IepEvidenceGoal goalId={entry.goal_id} title={firstPoint(entry.goal_text)} {entry} {state} />
          {/each}
        </div>
        <IepScoringGuide />
        </section>
        <IepEvidenceNotes {state} />
        </Card>
      {/if}
      {#if state.attachments.length > 0 || state.canAttach}
        <IepEvidenceAttachments {state} />
      {/if}
      <IepEvidenceReopenDialog {state} />
    {:else if state.status === LoadStatus.FORBIDDEN || state.status === LoadStatus.NOT_FOUND}
      <EmptyState title={IepEvidenceText.FAILED_TITLE} />
    {:else if state.status === LoadStatus.UNAVAILABLE}
      <ErrorState title={IepEvidenceText.FAILED_TITLE} onretry={() => state.load()} />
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

  strong {
    color: var(--color-primary);
    font-weight: 600;
  }
</style>
