<script lang="ts">
  import { goto } from "$app/navigation";
  import { page } from "$app/state";
  import IepPeriodReports from "#lib/components/iep/IepPeriodReports.svelte";
  import { SegmentedControl } from "#lib/components/ui/index.ts";
  import { IepPeriodListText } from "#lib/constants/copy.ts";
  import { iepReportsListRoute } from "#lib/constants/routes.ts";
  import { parseKind } from "#lib/utils/iep-period-reports.ts";
  import { REPORT_TYPE_OPTIONS } from "#lib/utils/iep-report.ts";

  // The reports of all the students: the kind of report, then the period, then a row for each student that opens its document.
  const kind = $derived(parseKind(page.url.searchParams.get("kind")));
</script>

<section class="page">
  <SegmentedControl id="iep-reports-kind" legend={IepPeriodListText.KIND} options={[...REPORT_TYPE_OPTIONS]} value={kind} onchange={(value) => void goto(iepReportsListRoute(value), { replaceState: true })} />
  {#key kind}<IepPeriodReports type={kind} />{/key}
</section>

<style lang="scss">
  .page {
    display: flex;
    flex-direction: column;
    gap: var(--space-4);
  }
</style>
