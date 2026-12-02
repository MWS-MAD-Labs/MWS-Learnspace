<script lang="ts">
  import { ArrowLeft } from "@lucide/svelte";
  import { onDestroy, onMount, untrack } from "svelte";
  import { goto } from "$app/navigation";
  import IepReportPublication from "#lib/components/iep/IepReportPublication.svelte";
  import GuardianReportPage from "#lib/components/guardian/GuardianReportPage.svelte";
  import { Badge, ErrorState, IconLink, InlineLoader } from "#lib/components/ui/index.ts";
  import { iepAttachmentPath, iepReportGuardianPreviewPdfPath } from "#lib/constants/api.ts";
  import { IepDeliveryText, IepReportText } from "#lib/constants/copy.ts";
  import { Permission } from "#lib/constants/permissions.ts";
  import { iepWeeklyRoute, Route } from "#lib/constants/routes.ts";
  import { IepReportState } from "#lib/stores/iep-report.svelte.ts";
  import { useIepStudent } from "#lib/stores/iep-student-context.ts";
  import { session } from "#lib/stores/session.svelte.ts";
  import { guardianCopyOf } from "#lib/utils/guardian.ts";
  import { reportHomeRoute } from "#lib/utils/iep.ts";
  import { deliveryBadge } from "#lib/utils/iep-report-timeline.ts";
  import { reportTitle } from "#lib/utils/iep-report.ts";

  // What the guardians will read, as the sheet they get, before it goes: the same words, the same PDF, nothing to mark as read.
  let { studentId, reportId }: { studentId: string; reportId: string } = $props();

  // svelte-ignore state_referenced_locally
  const state = new IepReportState(reportId);
  const allowed = $derived(session.user?.permissions.includes(Permission.IEP_READ) ?? false);
  const student = useIepStudent();
  const copy = $derived(state.preview ? guardianCopyOf(state.reportId, state.preview) : null);
  const badge = $derived(state.report ? deliveryBadge(state.report) : null);

  $effect(() => {
    const shown = state.preview;
    if (shown && student) untrack(() => void student.showReport(shown.report_type, shown.period_start));
  });
  onDestroy(() => {
    if (student) student.reportType = null;
  });

  $effect(() => {
    if (session.user && !allowed) void goto(Route.HOME, { replaceState: true });
  });

  onMount(() => {
    if (!allowed) return;
    void state.loadPreview();
    void state.load();
  });
</script>

{#if allowed}
  <section class="page">
    {#if copy}
      <div class="layout">
        <div class="sheet">
          <GuardianReportPage report={copy} pdfPath={iepReportGuardianPreviewPdfPath(state.reportId)} photoPath={iepAttachmentPath} preview>
            {#snippet lead()}
              <div class="head">
                <IconLink href={reportHomeRoute(studentId, { id: state.reportId, report_type: copy.report_type, period_start: copy.period_start })} label={IepDeliveryText.BACK} icon={ArrowLeft} />
                <h1>{reportTitle(copy.report.report_type)}</h1>
                <span class="who">{copy.report.student.full_name}</span>
                {#if badge}<Badge label={badge.label} tone={badge.tone} />{/if}
                <p class="note" role="status">{IepDeliveryText.PREVIEW_NOTE}</p>
              </div>
            {/snippet}
          </GuardianReportPage>
        </div>
        <aside class="side" aria-label={IepDeliveryText.TITLE}><IepReportPublication {state} /></aside>
      </div>
    {:else if state.previewFailed}
      <IconLink href={iepWeeklyRoute(studentId)} label={IepDeliveryText.BACK} icon={ArrowLeft} />
      <ErrorState title={IepDeliveryText.PREVIEW_FAILED} onretry={() => state.loadPreview()} />
    {:else}
      <InlineLoader label={IepReportText.LOADING} />
    {/if}
  </section>
{/if}

<style lang="scss">
  .page {
    display: flex;
    flex-direction: column;
    gap: var(--space-4);
  }

  .head {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--space-3);

    h1 {
      margin: 0;
      font-size: var(--text-lg);
    }
  }

  .who {
    color: var(--color-text-muted);
  }

  // The sheet beside what is to be done with it: who gets it, where it stands, and the way to send it.
  .layout {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: var(--space-4);
    align-items: start;

    // Only where the sheet keeps the width of a sheet of paper beside it; narrower, the way it goes is above the sheet.
    @media (min-width: 96rem) {
      grid-template-columns: minmax(0, 1fr) 22rem;
    }
  }

  .side {
    order: -1;
    min-width: 0;

    @media (min-width: 96rem) {
      order: 0;
      position: sticky;
      top: var(--space-4);
    }
  }

  .sheet {
    min-width: 0;
  }

  // Said in a quiet voice under the title.
  .note {
    flex-basis: 100%;
    margin: 0;
    padding-inline-start: 2.25rem;
    color: var(--color-text-muted);
    font-size: var(--text-sm);
  }
</style>
