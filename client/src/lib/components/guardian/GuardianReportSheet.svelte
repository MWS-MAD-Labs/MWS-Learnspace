<script lang="ts">
  import PrintReport from "#lib/components/iep/print/PrintReport.svelte";
  import { BrandLogo } from "#lib/components/ui/index.ts";
  import { guardianReportPhotoPath } from "#lib/constants/api.ts";
  import { GuardianText } from "#lib/constants/copy.ts";
  import { BrandMark } from "#lib/utils/brand.ts";
  import type { GuardianReport } from "#lib/validation/guardian.ts";

  // The report the family gets is the sheet the staff print, the same table for table. On screen it is a sheet of A4 on a tinted desk with the
  // mark of the school above, so it is more than a bare page. Printed, only the sheet is left (PRINT_SHEET_STYLE).
  let { report }: { report: GuardianReport } = $props();
</script>

<div class="stage">
  <div class="ribbon"><BrandLogo mark={BrandMark.LOGO} width={110} label={GuardianText.BRAND} /></div>
  <div class="print-sheet">
    <PrintReport forFamily report={report.report} photoPath={(photoId) => guardianReportPhotoPath(report.id, photoId)} />
  </div>
</div>

<style lang="scss">
  .stage {
    display: flex;
    flex-direction: column;
    gap: var(--space-3);
    padding: var(--space-4);
    border-radius: var(--radius-lg);
    background: var(--color-primary-soft);
  }

  .ribbon {
    display: flex;
    justify-content: center;
    padding-bottom: var(--space-2);
    border-bottom: 1px solid var(--color-border-subtle);
  }

  .print-sheet {
    box-sizing: border-box;
    width: 210mm;
    max-width: 100%;
    margin: 0 auto;
    padding: 16mm;
    background: var(--color-surface-card);
    box-shadow: var(--shadow-sm, 0 1px 4px rgb(0 0 0 / 15%));

    @media (max-width: 40rem) {
      padding: var(--space-4);
    }
  }
</style>
