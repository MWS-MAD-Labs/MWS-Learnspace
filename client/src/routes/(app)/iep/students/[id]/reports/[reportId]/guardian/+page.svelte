<script lang="ts">
  import { ArrowLeft } from "@lucide/svelte";
  import { onDestroy, onMount, untrack } from "svelte";
  import { goto } from "$app/navigation";
  import { page } from "$app/state";
  import GuardianReportPage from "#lib/components/guardian/GuardianReportPage.svelte";
  import { ErrorState, IconLink, InlineLoader } from "#lib/components/ui/index.ts";
  import { iepReportGuardianPreviewPdfPath } from "#lib/constants/api.ts";
  import { IepDeliveryText, IepReportText } from "#lib/constants/copy.ts";
  import { Permission } from "#lib/constants/permissions.ts";
  import { iepReportRoute, Route } from "#lib/constants/routes.ts";
  import { IepReportState } from "#lib/stores/iep-report.svelte.ts";
  import { useIepStudent } from "#lib/stores/iep-student-context.ts";
  import { session } from "#lib/stores/session.svelte.ts";
  import { guardianCopyOf } from "#lib/utils/guardian.ts";

  // What the guardians will read, as the sheet they get, before it goes: the same words, the same PDF, nothing to mark as read.
  const state = new IepReportState(page.params.reportId ?? "");
  const allowed = $derived(session.user?.permissions.includes(Permission.IEP_READ) ?? false);
  const student = useIepStudent();
  const copy = $derived(state.preview ? guardianCopyOf(state.reportId, state.preview) : null);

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
    if (allowed) void state.loadPreview();
  });
</script>

{#if allowed}
  <section class="page">
    <div class="back"><IconLink href={iepReportRoute(page.params.id ?? "", state.reportId)} label={IepDeliveryText.BACK} icon={ArrowLeft} /></div>
    <p class="note" role="status">{IepDeliveryText.PREVIEW_NOTE}</p>
    {#if copy}
      <GuardianReportPage report={copy} pdfPath={iepReportGuardianPreviewPdfPath(state.reportId)} preview />
    {:else if state.previewFailed}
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

  .back {
    align-self: flex-start;
  }

  .note {
    margin: 0;
    padding: var(--space-2) var(--space-3);
    border-radius: var(--radius-md);
    background: var(--color-surface-sunken);
    color: var(--color-text-muted);
    font-size: var(--text-sm);
  }
</style>
