<script lang="ts">
  import { page } from "$app/state";
  import IepReportSheetPage from "#lib/components/iep/IepReportSheetPage.svelte";
</script>

<!-- The page is made again for each report, so moving to another week shows the report of that week. -->
{#key page.params.reportId}
  <IepReportSheetPage studentId={page.params.id ?? ""} reportId={page.params.reportId ?? ""} />
{/key}
