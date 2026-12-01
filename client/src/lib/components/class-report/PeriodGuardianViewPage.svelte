<script lang="ts">
  import { PeriodKind } from "#lib/constants/class-report.ts";
  import { untrack } from "svelte";
  import { page } from "$app/state";
  import GuardianSheetPage from "#lib/components/guardian/GuardianSheetPage.svelte";
  import { EmptyState, ErrorState, InlineLoader } from "#lib/components/ui/index.ts";
  import { LoadStatus } from "#lib/constants/academic.ts";
  import { midReportGuardianPdfPath, midReportGuardianPreviewPath } from "#lib/constants/api.ts";
  import { GuardianPreviewText } from "#lib/constants/class-report.ts";
  import { MidSheetState } from "#lib/stores/mid-sheet.svelte.ts";

  // The Mid Semester report of a student as the family sees it: the PDF of the school, never marked a draft, shown before the report is shared or after.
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
  {#if loaded.status === LoadStatus.OK && loaded.student}
    <GuardianSheetPage pdfPath={midReportGuardianPdfPath(classId, semesterId, studentId, kind)} preview canPrint={false} replaced={false} acknowledgedAt={null}>
      {#snippet lead()}
        <div class="lead">
          <h2>{loaded.student!.student.full_name}</h2>
          <span class="state">{GuardianPreviewText.NOTE}</span>
        </div>
      {/snippet}
      <iframe class="frame" title={GuardianPreviewText.FRAME} src={midReportGuardianPreviewPath(classId, semesterId, studentId, kind)}></iframe>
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

  .frame {
    width: 100%;
    height: calc(100vh - 12rem);
    min-height: 28rem;
    border: 0;
    background: transparent;
  }
</style>
