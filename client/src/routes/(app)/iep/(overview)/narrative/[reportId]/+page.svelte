<script lang="ts">
  import { ArrowLeft } from "@lucide/svelte";
  import { page } from "$app/state";
  import IepNarrativeCards from "#lib/components/iep/IepNarrativeCards.svelte";
  import { IconLink } from "#lib/components/ui/index.ts";
  import { IepPeriodListText } from "#lib/constants/copy.ts";
  import { iepNarrativeListRoute } from "#lib/constants/routes.ts";

  // The cards of the narrative of one report, reached from the row of a student in the Narrative tab.
  const reportId = $derived(page.params.reportId ?? "");
</script>

<section class="page">
  <div><IconLink href={iepNarrativeListRoute()} label={IepPeriodListText.BACK} icon={ArrowLeft} /></div>
  {#key reportId}<IepNarrativeCards {reportId} />{/key}
</section>

<style lang="scss">
  .page {
    display: flex;
    flex-direction: column;
    gap: var(--space-4);
  }
</style>
