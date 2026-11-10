<script lang="ts">
  import { ArrowLeft } from "@lucide/svelte";
  import { onMount } from "svelte";
  import { goto } from "$app/navigation";
  import { page } from "$app/state";
  import IepReportPublication from "#lib/components/iep/IepReportPublication.svelte";
  import IepReportRevisionDialog from "#lib/components/iep/IepReportRevisionDialog.svelte";
  import IepReportSnapshot from "#lib/components/iep/IepReportSnapshot.svelte";
  import IepReportTrail from "#lib/components/iep/IepReportTrail.svelte";
  import { Badge, Button, EmptyState, ErrorState, IconLink, InlineLoader } from "#lib/components/ui/index.ts";
  import { LoadStatus } from "#lib/constants/academic.ts";
  import { IepGoalListText, IepReportText } from "#lib/constants/copy.ts";
  import { IepReportStatus, IepReportType } from "#lib/constants/iep.ts";
  import { Permission } from "#lib/constants/permissions.ts";
  import { Route } from "#lib/constants/routes.ts";
  import { ButtonVariant } from "#lib/constants/ui.ts";
  import { IepReportState } from "#lib/stores/iep-report.svelte.ts";
  import { session } from "#lib/stores/session.svelte.ts";
  import { REPORT_STATUS_LABEL, REPORT_STATUS_TONE, REPORT_TYPE_LABEL, reportPeriodLabel, reportsListHref } from "#lib/utils/iep-report.ts";

  const studentId = page.params.id ?? "";
  const state = new IepReportState(page.params.reportId ?? "");
  const allowed = $derived(session.user?.permissions.includes(Permission.IEP_READ) ?? false);
  const report = $derived(state.report);

  $effect(() => {
    if (session.user && !allowed) void goto(Route.HOME, { replaceState: true });
  });

  // A report removed by mistake takes the person back to the list it was in.
  async function leave() {
    if (await state.remove()) void goto(reportsListHref(studentId, report?.report_type ?? IepReportType.WEEKLY));
  }

  onMount(() => {
    if (allowed) state.load();
  });
</script>

{#snippet back()}
  <IconLink href={reportsListHref(studentId, report?.report_type ?? IepReportType.WEEKLY)} label={IepReportText.BACK_TO_REPORTS} icon={ArrowLeft} />
{/snippet}

{#if allowed}
  <section class="page">
    {#if state.status === LoadStatus.OK && report}
      <div class="bar">
        <span class="state">
          {@render back()}
          {REPORT_TYPE_LABEL[report.report_type]}: {reportPeriodLabel(report.report_type, report.period_start, report.period_end)}
          <Badge label={REPORT_STATUS_LABEL[report.status]} tone={REPORT_STATUS_TONE[report.status]} />
          <span class="muted">{IepReportText.VERSION} {report.current.version_number}, {IepReportText.GENERATED_BY} {report.current.generated_by}</span>
        </span>
        <div class="actions">
          {#if report.can_review}
            <Button label={IepReportText.REQUEST_REVISION} variant={ButtonVariant.OUTLINE} disabled={state.saving} onclick={() => state.openRevision()} />
            <Button label={IepReportText.APPROVE} loading={state.saving} onclick={() => state.approve()} />
          {/if}
          {#if report.can_generate && report.is_stale}
            <Button label={IepReportText.GENERATE_AGAIN} variant={ButtonVariant.OUTLINE} loading={state.saving} onclick={() => state.generateAgain()} />
          {/if}
          {#if report.can_generate && report.status === IepReportStatus.GENERATED}
            <Button label={IepGoalListText.DELETE_REPORT} variant={ButtonVariant.GHOST} disabled={state.saving} onclick={() => leave()} />
          {/if}
          {#if report.can_submit}
            <Button label={IepReportText.SUBMIT} loading={state.saving} onclick={() => state.submit()} />
          {/if}
        </div>
      </div>
      {#if report.is_stale}
        <p class="warning" role="status">{IepReportText.STALE_REPORT}</p>
      {/if}
      <IepReportSnapshot snapshot={report.current.snapshot} />
      <IepReportPublication {state} />
      <IepReportTrail reviews={report.reviews} />
      <IepReportRevisionDialog {state} />
    {:else if state.status === LoadStatus.FORBIDDEN || state.status === LoadStatus.NOT_FOUND}
      {@render back()}
      <EmptyState title={IepReportText.FAILED_TITLE} />
    {:else if state.status === LoadStatus.UNAVAILABLE}
      <ErrorState title={IepReportText.FAILED_TITLE} onretry={() => state.load()} />
    {:else}
      <InlineLoader label={IepReportText.LOADING} />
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
    flex-wrap: wrap;
    align-items: center;
    gap: var(--space-2);
    font-size: var(--text-sm);
  }

  .muted {
    color: var(--color-text-muted);
  }

  .actions {
    display: flex;
    flex-wrap: wrap;
    gap: var(--space-2);
  }

  .warning {
    margin: 0;
    padding: var(--space-3);
    border: 1px solid var(--color-warning);
    border-radius: var(--radius-md);
    color: var(--color-text);
    font-size: var(--text-sm);
  }
</style>
