<script lang="ts">
  import { onMount } from "svelte";
  import { goto } from "$app/navigation";
  import { page } from "$app/state";
  import IepReportPublication from "#lib/components/iep/IepReportPublication.svelte";
  import IepReportRevisionDialog from "#lib/components/iep/IepReportRevisionDialog.svelte";
  import IepReportSnapshot from "#lib/components/iep/IepReportSnapshot.svelte";
  import IepReportTrail from "#lib/components/iep/IepReportTrail.svelte";
  import { Badge, Button, EmptyState, ErrorState, InlineLoader } from "#lib/components/ui/index.ts";
  import { LoadStatus } from "#lib/constants/academic.ts";
  import { IepGoalListText, IepReportText } from "#lib/constants/copy.ts";
  import { IepReportStatus, IepReportType } from "#lib/constants/iep.ts";
  import { Permission } from "#lib/constants/permissions.ts";
  import { Route } from "#lib/constants/routes.ts";
  import { ButtonVariant } from "#lib/constants/ui.ts";
  import { useIepStudent } from "#lib/stores/iep-student-context.ts";
  import { IepReportState } from "#lib/stores/iep-report.svelte.ts";
  import { session } from "#lib/stores/session.svelte.ts";
  import { REPORT_STATUS_LABEL, REPORT_STATUS_TONE, preparedLine, reportPeriodLabel, reportSubtitle, reportTitle, reportsListHref } from "#lib/utils/iep-report.ts";

  const studentId = page.params.id ?? "";
  const student = useIepStudent();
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

{#if allowed}
  <section class="page">
    {#if state.status === LoadStatus.OK && report}
      <div class="bar">
        <div class="title">
          <h1 title={reportPeriodLabel(report.report_type, report.period_start, report.period_end)}>
            {reportTitle(report.report_type)}
            <Badge label={REPORT_STATUS_LABEL[report.status]} tone={REPORT_STATUS_TONE[report.status]} />
          </h1>
          <p class="subtitle">{reportSubtitle(report.report_type, report.period_start, report.period_end)}</p>
          <p class="muted">{preparedLine(report.current.generated_by, report.current.generated_at, report.current.version_number)}</p>
        </div>
        <div class="actions">
          {#if report.can_review}
            <Button label={IepReportText.REQUEST_REVISION} variant={ButtonVariant.OUTLINE} disabled={state.saving} onclick={() => state.openRevision()} />
            <Button label={IepReportText.APPROVE} loading={state.saving} onclick={() => state.approve()} />
          {/if}
          {#if report.can_generate}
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
      <IepReportSnapshot snapshot={report.current.snapshot} className={student.design?.student.class?.name ?? null} />
      <IepReportPublication {state} />
      <IepReportTrail reviews={report.reviews} />
      <IepReportRevisionDialog {state} />
    {:else if state.status === LoadStatus.FORBIDDEN || state.status === LoadStatus.NOT_FOUND}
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

  .title {
    display: flex;
    flex-direction: column;
    gap: var(--space-1);
  }

  h1 {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--space-3);
    margin: 0;
    font-size: var(--text-xl);
  }

  .subtitle {
    margin: 0;
    font-size: var(--text-md);
  }

  .muted {
    margin: 0;
    color: var(--color-text-muted);
    font-size: var(--text-sm);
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
