<script lang="ts">
  import { ArrowLeft } from "@lucide/svelte";
  import { onMount } from "svelte";
  import { page } from "$app/state";
  import GuardianMonthlyReading from "#lib/components/guardian/GuardianMonthlyReading.svelte";
  import { EmptyState, ErrorState, IconLink, InlineLoader } from "#lib/components/ui/index.ts";
  import { guardianMonthlyPhotoPath, guardianMonthlyReportPdfPath } from "#lib/constants/api.ts";
  import { LoadStatus } from "#lib/constants/academic.ts";
  import { GuardianText } from "#lib/constants/copy.ts";
  import { GuardianRoute } from "#lib/constants/routes.ts";
  import { GuardianMonthlyReportState } from "#lib/stores/guardian-monthly-report.svelte.ts";

  // The monthly report of the class of a child, as a page to read on a screen; the PDF keeps the sheet of the school.
  const state = new GuardianMonthlyReportState(page.params.id ?? "");

  onMount(() => {
    void state.load();
  });
</script>

<section class="page">
  <div class="back"><IconLink href={GuardianRoute.HOME} label={GuardianText.BACK} icon={ArrowLeft} /></div>
  {#if state.status === LoadStatus.OK && state.report}
    <GuardianMonthlyReading
      sheet={state.report.report}
      pdfPath={guardianMonthlyReportPdfPath(state.id)}
      photoPath={(photoId) => guardianMonthlyPhotoPath(state.id, photoId)}
      replaced={!state.report.is_current}
      acknowledgedAt={state.report.acknowledged_at}
      saving={state.saving}
      onmark={() => state.markAsRead()}
    />
  {:else if state.status === LoadStatus.NOT_FOUND || state.status === LoadStatus.FORBIDDEN}
    <EmptyState title={GuardianText.NOT_FOUND_TITLE} message={GuardianText.NOT_FOUND_MESSAGE} />
  {:else if state.status === LoadStatus.UNAVAILABLE}
    <ErrorState title={GuardianText.LOAD_FAILED_TITLE} message={GuardianText.LOAD_FAILED_MESSAGE} onretry={() => state.load()} />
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
