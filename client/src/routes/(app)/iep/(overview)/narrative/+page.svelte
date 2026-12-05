<script lang="ts">
  import { goto } from "$app/navigation";
  import { page } from "$app/state";
  import IepPeriodReports from "#lib/components/iep/IepPeriodReports.svelte";
  import IepReviewQueue from "#lib/components/iep/IepReviewQueue.svelte";
  import { Button, SegmentedControl } from "#lib/components/ui/index.ts";
  import { IepPeriodListText } from "#lib/constants/copy.ts";
  import { IepNarrativeText } from "#lib/constants/iep-report-narrative.ts";
  import { Route, iepNarrativeListRoute } from "#lib/constants/routes.ts";
  import { ButtonVariant } from "#lib/constants/ui.ts";
  import { session } from "#lib/stores/session.svelte.ts";
  import { REPORT_TYPE_OPTIONS } from "#lib/utils/iep-report.ts";
  import { canOpenNarrativeTexts } from "#lib/utils/iep-tabs.ts";
  import { canReviewReports } from "#lib/utils/iep-report.ts";
  import { NARRATIVE_VIEW_OPTIONS, NarrativeView, VIEW_PARAM, parseKind, parseView } from "#lib/utils/iep-period-reports.ts";

  // The narrative of all the students of the SE teacher: the kind of report, then the period, then a row for each student that opens its cards.
  const kind = $derived(parseKind(page.url.searchParams.get("kind")));
  const reviewer = $derived(canReviewReports(session.user?.permissions ?? []));
  const view = $derived(parseView(page.url.searchParams.get(VIEW_PARAM), reviewer));
  const texts = $derived(canOpenNarrativeTexts(session.user?.permissions ?? []));
</script>

<section class="page">
  {#if reviewer}
    <SegmentedControl id="iep-narrative-view" legend={IepPeriodListText.VIEW} options={NARRATIVE_VIEW_OPTIONS} value={view} onchange={(value) => void goto(value === NarrativeView.AWAITING ? `${iepNarrativeListRoute()}?${VIEW_PARAM}=${value}` : iepNarrativeListRoute(), { replaceState: true })} />
  {/if}
  {#if view === NarrativeView.AWAITING}
    <IepReviewQueue />
  {:else}
    <div class="bar">
      <SegmentedControl id="iep-narrative-kind" legend={IepNarrativeText.KIND} options={[...REPORT_TYPE_OPTIONS]} value={kind} onchange={(value) => void goto(iepNarrativeListRoute(value), { replaceState: true })} />
      {#if texts}<Button label={IepPeriodListText.NARRATIVE_TEXTS} variant={ButtonVariant.OUTLINE} onclick={() => goto(Route.NARRATIVE_TEXTS_IEP)} />{/if}
    </div>
    {#key kind}<IepPeriodReports type={kind} narrative />{/key}
  {/if}
</section>

<style lang="scss">
  .page {
    display: flex;
    flex-direction: column;
    gap: var(--space-4);
  }

  .bar {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-3);
  }
</style>
