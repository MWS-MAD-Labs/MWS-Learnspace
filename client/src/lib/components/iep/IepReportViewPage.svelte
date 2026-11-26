<script lang="ts">
  import { goto } from "$app/navigation";
  import { page } from "$app/state";
  import IepReportGuardianView from "./IepReportGuardianView.svelte";
  import IepReportSheetPage from "./IepReportSheetPage.svelte";
  import { SegmentedControl } from "#lib/components/ui/index.ts";
  import { IEP_VIEW_PARAM, IepViewMode } from "#lib/constants/iep.ts";
  import { IepViewText } from "#lib/constants/copy.ts";
  import { iepReportViewRoute } from "#lib/constants/routes.ts";

  // Where a report is looked at: the sheet as it is printed or saved as a PDF, or as the guardians read it. A toggle moves between the two, and
  // the address says which, so a link or a reload comes back to the same look.
  let { studentId, reportId }: { studentId: string; reportId: string } = $props();

  const mode = $derived(page.url.searchParams.get(IEP_VIEW_PARAM) === IepViewMode.GUARDIAN ? IepViewMode.GUARDIAN : IepViewMode.PDF);
  const options = [
    { value: IepViewMode.PDF, label: IepViewText.PDF },
    { value: IepViewMode.GUARDIAN, label: IepViewText.GUARDIAN },
  ];
</script>

<div class="view">
  <div class="mode">
    <SegmentedControl id="iep-view-mode" legend={IepViewText.MODE_LABEL} {options} value={mode} onchange={(value) => goto(iepReportViewRoute(studentId, reportId, value), { replaceState: true })} />
  </div>
  {#if mode === IepViewMode.GUARDIAN}
    <IepReportGuardianView {studentId} {reportId} />
  {:else}
    <IepReportSheetPage {studentId} {reportId} />
  {/if}
</div>

<style lang="scss">
  .view {
    display: flex;
    flex-direction: column;
    gap: var(--space-4);
  }

  .mode {
    display: flex;
    justify-content: flex-end;
  }
</style>
