<script lang="ts">
  import { ArrowLeft } from "@lucide/svelte";
  import { onMount } from "svelte";
  import { goto } from "$app/navigation";
  import { page } from "$app/state";
  import IepGoalCard from "#lib/components/iep/IepGoalCard.svelte";
  import IepGoalDialog from "#lib/components/iep/IepGoalDialog.svelte";
  import IepHistoryDialog from "#lib/components/iep/IepHistoryDialog.svelte";
  import IepLearningContext from "#lib/components/iep/IepLearningContext.svelte";
  import IepReopenDialog from "#lib/components/iep/IepReopenDialog.svelte";
  import { Badge, Button, EmptyState, ErrorState, IconLink, InlineLoader, PageHeader } from "#lib/components/ui/index.ts";
  import { LoadStatus } from "#lib/constants/academic.ts";
  import { IepEvidenceText, IepReportText, IepText } from "#lib/constants/copy.ts";
  import { IepPlanStatus, IepReadiness } from "#lib/constants/iep.ts";
  import { Permission } from "#lib/constants/permissions.ts";
  import { iepEvidenceRoute, iepStudentReportsRoute, Route } from "#lib/constants/routes.ts";
  import { ButtonVariant } from "#lib/constants/ui.ts";
  import { IepDesignState } from "#lib/stores/iep-design.svelte.ts";
  import { session } from "#lib/stores/session.svelte.ts";
  import { schoolToday } from "#lib/stores/attendance-day.svelte.ts";
  import { PLAN_STATUS_LABEL, PLAN_STATUS_TONE } from "#lib/utils/iep.ts";

  const allowed = $derived(session.user?.permissions.includes(Permission.IEP_READ) ?? false);
  const state = new IepDesignState(page.params.id ?? "", schoolToday);

  $effect(() => {
    if (session.user && !allowed) void goto(Route.HOME, { replaceState: true });
  });

  onMount(() => {
    if (allowed) state.load();
  });

  const design = $derived(state.design);
  const status = $derived(design?.plan_status ?? IepPlanStatus.NOT_STARTED);
</script>

{#snippet back()}
  <IconLink href={Route.IEP} label={IepText.BACK} icon={ArrowLeft} />
{/snippet}

{#if allowed}
  <section class="page">
    {#if state.status === LoadStatus.OK && design}
      <PageHeader title={design.student.full_name} action={back} />
      <div class="bar">
        <span class="state">
          {#if design.student.class}<span>{design.student.class.name}</span>{/if}
          {IepText.PLAN_LABEL} <Badge label={PLAN_STATUS_LABEL[status]} tone={PLAN_STATUS_TONE[status]} />
        </span>
        <div class="actions">
          {#if status === IepPlanStatus.READY}
            <Button label={IepEvidenceText.OPEN} variant={ButtonVariant.OUTLINE} onclick={() => goto(iepEvidenceRoute(design.student.id))} />
            <Button label={IepReportText.OPEN} variant={ButtonVariant.OUTLINE} onclick={() => goto(iepStudentReportsRoute(design.student.id))} />
          {/if}
          {#if design.can_manage && status === IepPlanStatus.DRAFT}
            <Button label={IepText.MARK_READY} variant={ButtonVariant.OUTLINE} loading={state.saving} onclick={() => state.setReadiness(IepReadiness.READY)} />
          {:else if design.can_manage && status === IepPlanStatus.READY}
            <Button label={IepText.BACK_TO_DRAFT} variant={ButtonVariant.OUTLINE} loading={state.saving} onclick={() => state.setReadiness(IepReadiness.DRAFT)} />
          {/if}
          {#if design.can_write}
            <Button label={IepText.ADD_GOAL} onclick={() => state.openAdd()} />
          {/if}
        </div>
      </div>
      <IepLearningContext student={design.student} hasSupportTeacher={design.supports.length > 0} />
      {#if design.goals.length === 0}
        <EmptyState title={IepText.NO_PLAN} message={design.can_write ? IepText.NO_PLAN_MESSAGE : undefined} />
      {:else}
        <div class="goals">
          {#each design.goals as goal (goal.id)}
            <IepGoalCard {goal} {state} canWrite={design.can_write} canManage={design.can_manage} />
          {/each}
        </div>
      {/if}
      <IepGoalDialog {state} />
      <IepReopenDialog {state} />
      <IepHistoryDialog {state} />
    {:else if state.status === LoadStatus.FORBIDDEN || state.status === LoadStatus.NOT_FOUND}
      <PageHeader title={IepText.TITLE} action={back} />
      <EmptyState title={IepText.FAILED_TITLE} />
    {:else if state.status === LoadStatus.UNAVAILABLE}
      <ErrorState title={IepText.FAILED_TITLE} onretry={() => state.load()} />
    {:else}
      <InlineLoader label={IepText.LOADING} />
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
    align-items: center;
    justify-content: space-between;
    gap: var(--space-3);
  }

  .state {
    display: inline-flex;
    align-items: center;
    gap: var(--space-2);
    color: var(--color-text-muted);
    font-size: var(--text-sm);
  }

  .actions {
    display: flex;
    flex-wrap: wrap;
    gap: var(--space-2);
  }

  .goals {
    display: flex;
    flex-direction: column;
    gap: var(--space-4);
  }
</style>
