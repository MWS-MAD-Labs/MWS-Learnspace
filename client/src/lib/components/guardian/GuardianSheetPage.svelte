<script lang="ts">
  import { Download, Printer } from "@lucide/svelte";
  import type { Snippet } from "svelte";
  import { Button } from "#lib/components/ui/index.ts";
  import { SCHOOL_TIME_ZONE } from "#lib/constants/attendance.ts";
  import { GuardianPrintText, GuardianText } from "#lib/constants/copy.ts";
  import { ButtonVariant } from "#lib/constants/ui.ts";
  import { downloadFromUrl } from "#lib/utils/download.ts";
  import { PRINT_SHEET_STYLE } from "#lib/utils/print-style.ts";
  import { formatSchoolDateTime } from "#lib/utils/school-date.ts";

  // A report as the sheet a guardian keeps: the same words in the page, in the PDF, and in print, with what can be done with it: download, print, and say
  // it was read. The same page for every report a guardian reads; the sheet is the child. `preview` is the staff looking at what guardians will read, with
  // nothing to mark as read. `pdfPath` is where the PDF of the same copy is.
  type Props = {
    pdfPath: string;
    preview?: boolean;
    // The sheet can be printed from the page; not a PDF shown in a frame, which the viewer prints itself.
    canPrint?: boolean;
    lead?: Snippet;
    // The report was replaced by a newer one.
    replaced: boolean;
    // Lines that warn, such as a report made before every week was written.
    notes?: string[];
    acknowledgedAt: string | null;
    saving?: boolean;
    onmark?: () => void;
    children: Snippet;
  };

  let { pdfPath, preview = false, canPrint = true, lead, replaced, notes = [], acknowledgedAt, saving = false, onmark, children }: Props = $props();
</script>

<svelte:head>
  {@html PRINT_SHEET_STYLE}
</svelte:head>

<div class="page">
  <div class="bar">
    {#if lead}<div class="lead">{@render lead()}</div>{/if}
    <div class="buttons">
      <Button label={GuardianPrintText.DOWNLOAD_PDF} icon={Download} onclick={() => downloadFromUrl(pdfPath)} />
      {#if canPrint}<Button label={GuardianPrintText.PRINT} icon={Printer} variant={ButtonVariant.OUTLINE} onclick={() => window.print()} />{/if}
    </div>
  </div>

  {#if replaced}<p class="warning" role="status">{GuardianText.REPLACED}</p>{/if}
  {#each notes as note (note)}<p class="warning" role="status">{note}</p>{/each}

  {@render children()}

  {#if preview}
    <!-- Nothing to mark as read while the staff look. -->
  {:else if acknowledgedAt}
    <p class="read" role="status">{GuardianText.READ_ON} {formatSchoolDateTime(acknowledgedAt, SCHOOL_TIME_ZONE)}.</p>
  {:else if !replaced}
    <div class="mark"><Button label={GuardianText.MARK_AS_READ} loading={saving} onclick={onmark} /></div>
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
