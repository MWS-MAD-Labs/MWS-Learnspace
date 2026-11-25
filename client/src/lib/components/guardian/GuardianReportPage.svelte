<script lang="ts">
  import { Download, Printer } from "@lucide/svelte";
  import type { Snippet } from "svelte";
  import { Button } from "#lib/components/ui/index.ts";
  import { SCHOOL_TIME_ZONE } from "#lib/constants/attendance.ts";
  import { GuardianPrintText, GuardianText } from "#lib/constants/copy.ts";
  import { ButtonVariant } from "#lib/constants/ui.ts";
  import type { GuardianReportState } from "#lib/stores/guardian-report.svelte.ts";
  import { downloadFromUrl } from "#lib/utils/download.ts";
  import { incompleteNote } from "#lib/utils/guardian.ts";
  import { PRINT_SHEET_STYLE } from "#lib/utils/print-style.ts";
  import { formatSchoolDateTime } from "#lib/utils/school-date.ts";
  import type { GuardianReport } from "#lib/validation/guardian.ts";
  import GuardianReportSheet from "./GuardianReportSheet.svelte";

  // The report as the sheet a guardian keeps: the same words in the page, in the PDF, and in print. `preview` is the staff looking at what
  // guardians will read, with nothing to mark as read. `pdfPath` is where the PDF of the same copy is.
  let { state, report, pdfPath, preview = false, lead }: { state?: GuardianReportState; report: GuardianReport; pdfPath: string; preview?: boolean; lead?: Snippet } = $props();

  const note = $derived(incompleteNote({ weeks_expected: report.report.snapshot.weeks_expected ?? null, weeks_written: report.report.snapshot.weeks_written ?? null }));
</script>

<svelte:head>
  {@html PRINT_SHEET_STYLE}
</svelte:head>

<div class="page">
  <div class="bar">
    {#if lead}<div class="lead">{@render lead()}</div>{/if}
    <div class="buttons">
    <Button label={GuardianPrintText.DOWNLOAD_PDF} icon={Download} onclick={() => downloadFromUrl(pdfPath)} />
    <Button label={GuardianPrintText.PRINT} icon={Printer} variant={ButtonVariant.OUTLINE} onclick={() => window.print()} />
    </div>
  </div>

  {#if !report.is_current}<p class="warning" role="status">{GuardianText.REPLACED}</p>{/if}
  {#if note}<p class="warning" role="status">{note}</p>{/if}

  <GuardianReportSheet {report} />

  {#if preview}
    <!-- Nothing to mark as read while the staff look. -->
  {:else if report.acknowledged_at}
    <p class="read" role="status">{GuardianText.READ_ON} {formatSchoolDateTime(report.acknowledged_at, SCHOOL_TIME_ZONE)}.</p>
  {:else if report.is_current}
    <div class="mark"><Button label={GuardianText.MARK_AS_READ} loading={state?.saving ?? false} onclick={() => state?.markAsRead()} /></div>
  {/if}
</div>

<style lang="scss">
  .page {
    display: flex;
    flex-direction: column;
    gap: var(--space-4);
  }

  // What the sheet is on the left, and what can be done with it on the right.
  .bar {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: flex-end;
    gap: var(--space-3);
  }

  .lead {
    flex: 1;
    min-width: 0;
  }

  .buttons {
    display: flex;
    flex-wrap: wrap;
    gap: var(--space-2);
  }

  .warning {
    margin: 0;
    padding: var(--space-3);
    border-radius: var(--radius-md);
    background: var(--color-surface-sunken);
  }

  .read {
    margin: 0;
    color: var(--color-text-muted);
    font-size: var(--text-sm);
  }

  .mark {
    display: flex;
    justify-content: flex-start;

    @include mobile {
      :global(button) {
        width: 100%;
      }
    }
  }
</style>
