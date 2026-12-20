<script lang="ts">
  import { PeriodKind } from "#lib/constants/class-report.ts";
  import { untrack } from "svelte";
  import { page } from "$app/state";
  import MidSemesterSheet from "#lib/components/class-report/MidSemesterSheet.svelte";
  import GuardianSheetPage from "#lib/components/guardian/GuardianSheetPage.svelte";
  import { EmptyState, ErrorState, InlineLoader } from "#lib/components/ui/index.ts";
  import { LoadStatus } from "#lib/constants/academic.ts";
  import { midReportGuardianPdfPath, midReportMainPhotoPath, midReportEventPhotoPath, midReportPhotoPath } from "#lib/constants/api.ts";
  import { GuardianPreviewText } from "#lib/constants/class-report.ts";
  import { MidSheetState } from "#lib/stores/mid-sheet.svelte.ts";

  // The Mid Semester report of a student as the family sees it: the sheet of the school, never marked a draft, shown before the report is shared or after.
  // Which of the two reports of a semester the page is of.
  let { kind }: { kind: PeriodKind } = $props();

  const classId = $derived(page.params.id ?? "");
  const studentId = $derived(page.params.studentId ?? "");
  const semesterId = $derived(page.url.searchParams.get("semester") ?? "");
  const loaded = $derived(new MidSheetState(classId, semesterId, studentId, kind));

  $effect(() => {
    const current = loaded;
    if (semesterId) untrack(() => void current.load());
  });
</script>

<svelte:head>
  <title>{GuardianPreviewText.TITLE}</title>
</svelte:head>

<section class="screen">
  {#if loaded.status === LoadStatus.OK && loaded.sheet}
    <GuardianSheetPage pdfPath={midReportGuardianPdfPath(classId, semesterId, studentId, kind)} preview canPrint={false} replaced={false} acknowledgedAt={null}>
      {#snippet lead()}
        <h2 class="lead">{loaded.sheet!.student.full_name}</h2>
      {/snippet}
      <MidSemesterSheet sheet={loaded.sheet} forFamily photoPath={(photo, part) => ("slot" in part ? midReportMainPhotoPath(classId, semesterId, studentId, part.slot, kind) : "eventId" in part ? midReportEventPhotoPath(classId, semesterId, studentId, part.eventId, photo.id, kind) : midReportPhotoPath(classId, semesterId, studentId, part.subjectId, photo.id, kind))} />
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
    width: 100%;
    max-width: 72rem;
    margin-inline: auto;
  }

  .lead {
    margin: 0;
    font-size: var(--text-lg);
  }
</style>
