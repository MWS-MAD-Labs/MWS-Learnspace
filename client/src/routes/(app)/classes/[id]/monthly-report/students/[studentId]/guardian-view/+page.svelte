<script lang="ts">
  import { untrack } from "svelte";
  import { goto } from "$app/navigation";
  import { page } from "$app/state";
  import ClassReportSheet from "#lib/components/class-report/ClassReportSheet.svelte";
  import GuardianSheetPage from "#lib/components/guardian/GuardianSheetPage.svelte";
  import GuardianSheetStage from "#lib/components/guardian/GuardianSheetStage.svelte";
  import { Button, EmptyState, ErrorState, InlineLoader } from "#lib/components/ui/index.ts";
  import { LoadStatus } from "#lib/constants/academic.ts";
  import { classReportPhotoPath, classReportSheetPdfPath } from "#lib/constants/api.ts";
  import { GuardianPreviewText } from "#lib/constants/class-report.ts";
  import { classMonthlyReportStudentRoute } from "#lib/constants/routes.ts";
  import { ButtonVariant } from "#lib/constants/ui.ts";
  import { ReportSheetState } from "#lib/stores/class-report-sheet.svelte.ts";
  import { readMonth } from "#lib/utils/class-report.ts";

  // The monthly report of a student as the family sees it: the sheet with the Kop, never marked a draft, shown before the report is shared or after.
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
    <GuardianSheetPage pdfPath={classReportSheetPdfPath(classId, month, studentId)} preview replaced={false} acknowledgedAt={null}>
      {#snippet lead()}
        <div class="lead">
          <h2>{loaded.sheet!.student.full_name}</h2>
          <span class="state">{GuardianPreviewText.NOTE}</span>
          <Button label={GuardianPreviewText.BACK} variant={ButtonVariant.OUTLINE} onclick={() => goto(classMonthlyReportStudentRoute(classId, studentId, month))} />
        </div>
      {/snippet}
      <GuardianSheetStage>
        <ClassReportSheet sheet={loaded.sheet!} forFamily photoPath={(photoId) => classReportPhotoPath(classId, month, studentId, photoId)} />
      </GuardianSheetStage>
    </GuardianSheetPage>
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

  .lead {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--space-3);

    h2 {
      margin: 0;
      font-size: var(--text-lg);
    }
  }

  .state {
    color: var(--color-text-muted);
    font-size: var(--text-sm);
  }

</style>
