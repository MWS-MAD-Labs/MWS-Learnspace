<script lang="ts">
  import { untrack } from "svelte";
  import { goto } from "$app/navigation";
  import { page } from "$app/state";
  import InterventionEditDialog from "#lib/components/mtss/InterventionEditDialog.svelte";
  import InterventionActionDialogs from "#lib/components/mtss/InterventionActionDialogs.svelte";
  import CheckInDialog from "#lib/components/mtss/CheckInDialog.svelte";
  import CheckInTable from "#lib/components/mtss/CheckInTable.svelte";
  import InterventionChart from "#lib/components/mtss/InterventionChart.svelte";
  import InterventionFacts from "#lib/components/mtss/InterventionFacts.svelte";
  import InterventionHistory from "#lib/components/mtss/InterventionHistory.svelte";
  import InterventionSafety from "#lib/components/mtss/InterventionSafety.svelte";
  import InterventionStrategies from "#lib/components/mtss/InterventionStrategies.svelte";
  import InterventionStudent from "#lib/components/mtss/InterventionStudent.svelte";
  import { ActionsMenu, Badge, Button, Card, EmptyState, ErrorState, IconLink, InlineLoader } from "#lib/components/ui/index.ts";
  import { LoadStatus } from "#lib/constants/academic.ts";
  import { ArrowLeft } from "@lucide/svelte";
  import { CheckInText, ClassText, InterventionActionText, InterventionDetailText, InterventionHistoryText, InterventionStepText } from "#lib/constants/copy.ts";
  import { Permission } from "#lib/constants/permissions.ts";
  import { classInterventionsRoute, classRoute } from "#lib/constants/routes.ts";
  import { schoolToday } from "#lib/stores/attendance-day.svelte.ts";
  import { MtssInterventionState } from "#lib/stores/mtss-intervention-detail.svelte.ts";
  import { session } from "#lib/stores/session.svelte.ts";
  import { chartSummary } from "#lib/utils/mtss-chart.ts";
  import { hasActions, interventionActions } from "#lib/utils/mtss-action.ts";
  import { canAddCheckIn, notDueNote } from "#lib/utils/mtss-check-in.ts";
  import { STATUS_LABEL, STATUS_TONE, TIER_LABEL, TIER_TONE } from "#lib/utils/mtss-intervention.ts";

  const classId = $derived(page.params.id ?? "");
  const state = $derived(new MtssInterventionState(page.params.interventionId ?? ""));
  const allowed = $derived(session.user?.permissions.includes(Permission.MTSS_READ) ?? false);
  const today = $derived(schoolToday());
  const permissions = $derived(session.user?.permissions ?? []);

  // Someone who may not read MTSS has no such page: this address goes back to the students.
  $effect(() => {
    if (session.user && !allowed) void goto(classRoute(classId), { replaceState: true });
  });

  $effect(() => {
    const current = state;
    if (!allowed) return;
    untrack(() => void current.load());
  });
</script>

{#if allowed}
  {#if state.status === LoadStatus.OK && state.intervention && state.chart}
    {@const intervention = state.intervention}
    {@const actions = interventionActions(intervention, permissions)}
    {@const canAdd = canAddCheckIn(intervention, today)}
    <div class="page">
      <header class="head">
        <IconLink href={classInterventionsRoute(classId)} label={InterventionDetailText.BACK} icon={ArrowLeft} />
        <h2>{intervention.student.full_name}</h2>
        {#if intervention.can_check_in}
          {#if !canAdd}
            <span class="due">{notDueNote(intervention)}</span>
          {/if}
          <Button label={CheckInText.ADD} disabled={!canAdd} onclick={() => state.openAdd(today)} />
        {/if}
        {#if hasActions(actions)}
          <ActionsMenu
            id="intervention-actions"
            label={InterventionActionText.MORE}
            items={[
              ...(actions.resume ? [{ label: InterventionActionText.RESUME, action: () => void state.actions.resume() }] : []),
              ...(actions.pause ? [{ label: InterventionActionText.PAUSE, action: () => state.actions.openPause() }] : []),
              ...(actions.edit ? [{ label: InterventionActionText.EDIT, action: () => void state.edit.open() }] : []),
              ...(actions.end ? [{ label: InterventionActionText.END, action: () => state.actions.openEnd() }] : []),
              ...(actions.owner ? [{ label: InterventionActionText.OWNER, action: () => state.actions.openOwner() }] : []),
            ]}
          />
        {/if}
      </header>
      <div class="summary" role="group" aria-label={InterventionDetailText.SUMMARY}>
        <span>{intervention.focus_area.name}</span>
        <Badge label={TIER_LABEL[intervention.tier]} tone={TIER_TONE[intervention.tier]} />
        <Badge label={STATUS_LABEL[intervention.status]} tone={STATUS_TONE[intervention.status]} />
      </div>
      <Card>
        <div class="sections">
          <section class="section" aria-labelledby="intervention-student">
            <h3 id="intervention-student">{InterventionDetailText.STUDENT}</h3>
            <InterventionStudent {intervention} />
          </section>
          <section class="section" aria-labelledby="intervention-details">
            <h3 id="intervention-details">{InterventionDetailText.PLAN}</h3>
            <InterventionFacts {intervention} {today} />
          </section>
          <section class="section" aria-labelledby="intervention-strategies">
            <h3 id="intervention-strategies">{InterventionDetailText.STRATEGIES}</h3>
            <InterventionStrategies {intervention} />
          </section>
          {#if intervention.safety}
            <section class="section" aria-labelledby="intervention-safety">
              <h3 id="intervention-safety">{InterventionStepText.SAFETY}</h3>
              <InterventionSafety safety={intervention.safety} />
            </section>
          {/if}
          <section class="section" aria-labelledby="intervention-progress">
            <h3 id="intervention-progress">{InterventionDetailText.CHART_TITLE}</h3>
            {#if state.hasProgress}
              <InterventionChart data={state.chart} summary={chartSummary(intervention)} start={intervention.started_on} review={intervention.review_on} />
            {:else}
              <p class="muted">{InterventionDetailText.CHART_NONE}</p>
            {/if}
          </section>
          <section class="section" aria-labelledby="intervention-check-ins">
            <h3 id="intervention-check-ins">{InterventionDetailText.HISTORY}</h3>
            <CheckInTable {intervention} checkIns={state.checkIns} {today} onedit={(checkIn) => state.openEdit(checkIn, today)} />
          </section>
          <section class="section" aria-labelledby="intervention-history">
            <h3 id="intervention-history">{InterventionHistoryText.TITLE}</h3>
            <InterventionHistory history={intervention.history ?? []} />
          </section>
        </div>
      </Card>
    </div>
    <CheckInDialog {state} {today} />
    <InterventionActionDialogs actions={state.actions} />
    <InterventionEditDialog edit={state.edit} />
  {:else if state.status === LoadStatus.NOT_FOUND || state.status === LoadStatus.FORBIDDEN}
    <EmptyState title={ClassText.NOT_FOUND_TITLE} message={ClassText.NOT_FOUND_MESSAGE} />
  {:else if state.status === LoadStatus.UNAVAILABLE}
    <ErrorState title={InterventionDetailText.FAILED_TITLE} onretry={() => state.load()} />
  {:else}
    <InlineLoader label={InterventionDetailText.LOADING} />
  {/if}
{/if}

<style lang="scss">
  .page {
    display: flex;
    flex-direction: column;
    gap: var(--space-3);
  }

  .head {
    display: flex;
    align-items: center;
    gap: var(--space-3);

    h2 {
      flex: 1;
      margin: 0;
      font-size: var(--text-lg);
    }
  }

  .due {
    color: var(--color-text-muted);
    font-size: var(--text-sm);
  }

  .summary {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--space-3);
    padding-left: calc(3rem + var(--space-3));
  }

  .sections {
    display: flex;
    flex-direction: column;
  }

  .section {
    display: flex;
    flex-direction: column;
    gap: var(--space-4);
    padding: var(--space-5) 0;
    border-top: 1px solid var(--color-border-subtle);

    &:first-child {
      padding-top: 0;
      border-top: 0;
    }

    &:last-child {
      padding-bottom: 0;
    }
  }

  h3 {
    margin: 0;
    font-size: var(--text-md);
  }

  .muted {
    margin: 0;
    color: var(--color-text-muted);
    font-size: var(--text-sm);
  }
</style>
