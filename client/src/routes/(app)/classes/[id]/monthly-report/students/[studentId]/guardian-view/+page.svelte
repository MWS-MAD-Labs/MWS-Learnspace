<script lang="ts">
  import { untrack } from "svelte";
  import { page } from "$app/state";
  import GuardianMonthlyReading from "#lib/components/guardian/GuardianMonthlyReading.svelte";
  import { EmptyState, ErrorState, InlineLoader } from "#lib/components/ui/index.ts";
  import { LoadStatus } from "#lib/constants/academic.ts";
  import { classReportPhotoPath, classReportSheetPdfPath } from "#lib/constants/api.ts";
  import { GuardianPreviewText } from "#lib/constants/class-report.ts";
  import { ReportSheetState } from "#lib/stores/class-report-sheet.svelte.ts";
  import { readMonth } from "#lib/utils/class-report.ts";

  // The monthly report of a student as the family sees it in the portal, shown before the report is shared or after.
  const classId = $derived(page.params.id ?? "");
  const studentId = $derived(page.params.studentId ?? "");
  const month = $derived(readMonth(page.url.searchParams.get("month")));
  const loaded = $derived(new ReportSheetState(classId, month, studentId));

  $effect(() => {
    const current = loaded;
    untrack(() => void current.load());
  });
</script>

<svelte:head>
  <title>{GuardianPreviewText.TITLE}</title>
</svelte:head>

<section class="screen">
  {#if loaded.status === LoadStatus.OK && loaded.sheet}
    <GuardianMonthlyReading sheet={loaded.sheet} pdfPath={classReportSheetPdfPath(classId, month, studentId)} photoPath={(photoId) => classReportPhotoPath(classId, month, studentId, photoId)} preview />
  {:else if loaded.status === LoadStatus.FORBIDDEN || loaded.status === LoadStatus.NOT_FOUND}
    <EmptyState title={GuardianPreviewText.FAILED} />
  {:else if loaded.status === LoadStatus.UNAVAILABLE}
    <ErrorState title={GuardianPreviewText.FAILED} onretry={() => loaded.load()} />
  {:else}
    <InlineLoader label={GuardianPreviewText.LOADING} />
  {/if}
</section>

<style lang="scss">
  .screen {
    display: flex;
    flex-direction: column;
    gap: var(--space-4);
  }

</style>
