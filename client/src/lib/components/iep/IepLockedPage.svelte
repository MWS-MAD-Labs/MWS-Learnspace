<script lang="ts">
  import IepJourney from "#lib/components/iep/IepJourney.svelte";
  import { EmptyState } from "#lib/components/ui/index.ts";
  import { IepJourneyText } from "#lib/constants/copy.ts";
  import { iepPlanRoute, iepJourney, planHasWeeks, planMonthName, withWeek } from "#lib/utils/iep.ts";
  import type { IepDesign, IepPlanItem } from "#lib/validation/iep.ts";

  // A page of the IEP that opens once the plan of the month is ready, shown before: what it is, why it waits, and where the plan stands, with
  // the way to the plan.
  // `plans` are the plans of the student: the months that are ready can be opened from here, in the page the person was on (`route`).
  let { design, name, week, plans = [], route = "" }: { design: IepDesign; name: string; week: string | null; plans?: IepPlanItem[]; route?: string } = $props();
  const others = $derived(plans.filter((plan) => planHasWeeks(plan.plan_status) && plan.id !== design.plan?.id));
</script>

<section class="locked">
  <EmptyState title="{name} {IepJourneyText.LOCKED_SUFFIX}" message={IepJourneyText.LOCKED_MESSAGE}>
    {#snippet action()}
      <a class="open" href={withWeek(iepPlanRoute(design.student.id), week)}>{IepJourneyText.OPEN_PLAN}</a>
    {/snippet}
  </EmptyState>
  {#if others.length > 0}
    <nav class="months" aria-label={IepJourneyText.OTHER_MONTHS}>
      <span class="label">{IepJourneyText.OTHER_MONTHS}</span>
      <ul>
        {#each others as plan (plan.id)}
          <li><a href={withWeek(route, plan.period_start)}>{planMonthName(plan)}</a></li>
        {/each}
      </ul>
    </nav>
  {/if}
  <IepJourney steps={iepJourney(design)} />
</section>

<style lang="scss">
  .locked {
    display: flex;
    flex-direction: column;
    gap: var(--space-4);
  }

  .months {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--space-2) var(--space-3);
    font-size: var(--text-sm);

    ul {
      display: flex;
      flex-wrap: wrap;
      gap: var(--space-2);
      margin: 0;
      padding: 0;
      list-style: none;
    }

    a {
      display: inline-block;
      padding: var(--space-1) var(--space-3);
      border: 1px solid var(--color-border-subtle);
      border-radius: var(--radius-lg);
      color: var(--color-primary);
      font-weight: 600;
    }
  }

  .label {
    color: var(--color-text-muted);
  }

  .open {
    color: var(--color-primary);
    font-size: var(--text-sm);
    font-weight: 600;
  }
</style>
