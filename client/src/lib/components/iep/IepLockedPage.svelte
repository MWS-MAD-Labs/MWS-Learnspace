<script lang="ts">
  import IepJourney from "#lib/components/iep/IepJourney.svelte";
  import IepReadyMonths from "#lib/components/iep/IepReadyMonths.svelte";
  import { EmptyState } from "#lib/components/ui/index.ts";
  import { IepJourneyText } from "#lib/constants/copy.ts";
  import { iepPlanIepRoute } from "#lib/constants/routes.ts";
  import { iepJourney } from "#lib/utils/iep.ts";
  import type { IepDesign, IepPlanItem } from "#lib/validation/iep.ts";

  // A page of the IEP that opens once the plan is ready, shown before: what it is, why it waits, and where the plan stands, with
  // the way to the Plan IEP.
  // `plans` are the plans of the student: the months that are ready can be opened from here, in the page the person was on (`route`).
  // `semester` is the one the week looked at waits for, while the plan of the year is ready: only its Plan IEP is missing.
  let { design, name, semester = null, plans = [], route = "", onpick }: { design: IepDesign; name: string; semester?: string | null; plans?: IepPlanItem[]; route?: string; onpick?: (week: string) => void } = $props();
</script>

<section class="locked">
  <EmptyState title="{name} {IepJourneyText.LOCKED_SUFFIX}" message={semester ? `${IepJourneyText.SEMESTER_WAITS_BEFORE} ${semester} ${IepJourneyText.SEMESTER_WAITS_AFTER}` : IepJourneyText.LOCKED_MESSAGE}>
    {#snippet action()}
      <a class="open" href={iepPlanIepRoute(design.student.id)}>{IepJourneyText.OPEN_PLAN}</a>
    {/snippet}
  </EmptyState>
  {#if !semester}
    <IepReadyMonths {plans} {route} exceptId={design.plan?.id} {onpick} />
    <IepJourney steps={iepJourney(design)} />
  {/if}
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
