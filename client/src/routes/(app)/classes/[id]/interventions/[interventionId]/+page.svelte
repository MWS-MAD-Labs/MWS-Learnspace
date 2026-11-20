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
  import { ActionsMenu, Button, Card, EmptyState, ErrorState, IconLink, InlineLoader } from "#lib/components/ui/index.ts";
  import { LoadStatus } from "#lib/constants/academic.ts";
  import { ArrowLeft } from "@lucide/svelte";
  import { CheckInText, ClassText, InterventionActionText, InterventionDetailText } from "#lib/constants/copy.ts";
  import { Permission } from "#lib/constants/permissions.ts";
  import { classInterventionsRoute, classRoute } from "#lib/constants/routes.ts";
  import { schoolToday } from "#lib/stores/attendance-day.svelte.ts";
  import { MtssInterventionState } from "#lib/stores/mtss-intervention-detail.svelte.ts";
  import { session } from "#lib/stores/session.svelte.ts";
  import { chartSummary } from "#lib/utils/mtss-chart.ts";
  import { hasActions, interventionActions } from "#lib/utils/mtss-action.ts";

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
    <div class="page">
      <header class="head">
        <IconLink href={classInterventionsRoute(classId)} label={InterventionDetailText.BACK} icon={ArrowLeft} />
        <h2>{intervention.student.full_name}</h2>
        {#if intervention.can_check_in}
          <Button label={CheckInText.ADD} onclick={() => state.openAdd(today)} />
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
      <Card>
        <InterventionFacts {intervention} {today} />
      </Card>
      <Card>
        {#snippet header()}<h3>{InterventionDetailText.CHART_TITLE}</h3>{/snippet}
        {#if state.hasProgress}
          <InterventionChart data={state.chart} summary={chartSummary(intervention)} start={intervention.started_on} review={intervention.review_on} />
        {:else}
          <p class="muted">{InterventionDetailText.CHART_NONE}</p>
        {/if}
      </Card>
      <Card>
        {#snippet header()}<h3>{InterventionDetailText.HISTORY}</h3>{/snippet}
        <CheckInTable {intervention} checkIns={state.checkIns} onedit={(checkIn) => state.openEdit(checkIn, today)} />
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
    gap: var(--space-4);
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
