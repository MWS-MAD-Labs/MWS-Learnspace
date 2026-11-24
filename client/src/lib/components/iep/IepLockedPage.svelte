<script lang="ts">
  import IepJourney from "#lib/components/iep/IepJourney.svelte";
  import { EmptyState } from "#lib/components/ui/index.ts";
  import { IepJourneyText } from "#lib/constants/copy.ts";
  import { iepPlanRoute, iepJourney, withWeek } from "#lib/utils/iep.ts";
  import type { IepDesign } from "#lib/validation/iep.ts";

  // A page of the IEP that opens once the plan of the month is ready, shown before: what it is, why it waits, and where the plan stands, with
  // the way to the plan.
  let { design, name, week }: { design: IepDesign; name: string; week: string | null } = $props();
</script>

<section class="locked">
  <EmptyState title="{name} {IepJourneyText.LOCKED_SUFFIX}" message={IepJourneyText.LOCKED_MESSAGE}>
    {#snippet action()}
      <a class="open" href={withWeek(iepPlanRoute(design.student.id), week)}>{IepJourneyText.OPEN_PLAN}</a>
    {/snippet}
  </EmptyState>
  <IepJourney steps={iepJourney(design)} />
</section>

<style lang="scss">
  .locked {
    display: flex;
    flex-direction: column;
    gap: var(--space-4);
  }

  .open {
    color: var(--color-primary);
    font-size: var(--text-sm);
    font-weight: 600;
  }
</style>
