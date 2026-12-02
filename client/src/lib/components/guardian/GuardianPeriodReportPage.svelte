<script lang="ts">
  import { PeriodKind } from "#lib/constants/class-report.ts";
  import { ArrowLeft } from "@lucide/svelte";
  import { onMount } from "svelte";
  import { page } from "$app/state";
  import MidSemesterSheet from "#lib/components/class-report/MidSemesterSheet.svelte";
  import GuardianSheetPage from "#lib/components/guardian/GuardianSheetPage.svelte";
  import { EmptyState, ErrorState, IconLink, InlineLoader } from "#lib/components/ui/index.ts";
  import { guardianMidReportPdfPath, guardianMidReportPhotoPath } from "#lib/constants/api.ts";
  import { LoadStatus } from "#lib/constants/academic.ts";
  import { GuardianText } from "#lib/constants/copy.ts";
  import { GuardianRoute } from "#lib/constants/routes.ts";
  import { GuardianMidReportState } from "#lib/stores/guardian-mid-report.svelte.ts";

  let { kind }: { kind: PeriodKind } = $props();

  // The Mid Semester or the Semester report of the class of a child: the sheet of the school in the page, with the PDF to download, in the page every report a guardian reads has.
  // svelte-ignore state_referenced_locally
  const loaded = new GuardianMidReportState(page.params.id ?? "", kind);

  onMount(() => {
    void loaded.load();
  });
</script>

<section class="page">
  <div class="back"><IconLink href={GuardianRoute.HOME} label={GuardianText.BACK} icon={ArrowLeft} /></div>
  {#if loaded.status === LoadStatus.OK && loaded.report}
    <GuardianSheetPage pdfPath={guardianMidReportPdfPath(loaded.id, kind)} canPrint={false} replaced={!loaded.report.is_current} acknowledgedAt={loaded.report.acknowledged_at} saving={loaded.saving} onmark={() => loaded.markAsRead()}>
      <MidSemesterSheet sheet={loaded.report.report} forFamily photoPath={(photo) => guardianMidReportPhotoPath(loaded.id, photo.id, kind)} />
    </GuardianSheetPage>
  {:else if loaded.status === LoadStatus.NOT_FOUND || loaded.status === LoadStatus.FORBIDDEN}
    <EmptyState title={GuardianText.NOT_FOUND_TITLE} message={GuardianText.NOT_FOUND_MESSAGE} />
  {:else if loaded.status === LoadStatus.UNAVAILABLE}
    <ErrorState title={GuardianText.LOAD_FAILED_TITLE} message={GuardianText.LOAD_FAILED_MESSAGE} onretry={() => loaded.load()} />
  {:else}
    <InlineLoader label={GuardianText.CHECKING} />
  {/if}
</section>

<style lang="scss">
  .back {
    align-self: flex-start;
  }

  .page {
    display: flex;
    flex-direction: column;
    gap: var(--space-4);
  }
</style>
