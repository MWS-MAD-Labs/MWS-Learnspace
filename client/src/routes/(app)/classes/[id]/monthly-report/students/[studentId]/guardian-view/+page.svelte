<script lang="ts">
  import { untrack } from "svelte";
  import { goto } from "$app/navigation";
  import { page } from "$app/state";
  import GuardianMonthlyReading from "#lib/components/guardian/GuardianMonthlyReading.svelte";
  import { EmptyState, ErrorState, InlineLoader } from "#lib/components/ui/index.ts";
  import { LoadStatus } from "#lib/constants/academic.ts";
  import { classReportPhotoPath, classReportSheetPdfPath } from "#lib/constants/api.ts";
  import { GuardianPreviewText } from "#lib/constants/class-report.ts";
  import { ReportSheetState } from "#lib/stores/class-report-sheet.svelte.ts";
  import { schoolYear } from "#lib/stores/school-year.svelte.ts";
  import { readMonth } from "#lib/utils/class-report.ts";
  import { monthlyMonth } from "#lib/utils/school-date.ts";

  // The monthly report of a student as the family sees it in the portal, shown before the report is shared or after.
  const classId = $derived(page.params.id ?? "");
  const studentId = $derived(page.params.studentId ?? "");
  // The preview reads a monthly report too, so it must skip months occupied by a period report.
  const requestedMonth = $derived(readMonth(page.url.searchParams.get("month")));
  const month = $derived(schoolYear.loaded ? monthlyMonth(requestedMonth, schoolYear.periodMonths) : "");
  const loaded = $derived(new ReportSheetState(classId, month, studentId));

  $effect(() => {
    const current = loaded;
    if (schoolYear.loaded) untrack(() => void current.load());
  });
  $effect(() => {
    if (!schoolYear.loaded || !month || requestedMonth === month) return;
    const params = new URLSearchParams(page.url.searchParams.toString());
    params.set("month", month);
    void goto(`${page.url.pathname}?${params.toString()}`, { replaceState: true });
  });
  $effect(() => {
    void schoolYear.load();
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
