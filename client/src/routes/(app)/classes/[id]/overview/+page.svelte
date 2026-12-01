<script lang="ts">
  import ClassPeriodOverview from "#lib/components/class-report/ClassPeriodOverview.svelte";
  import { PeriodKind } from "#lib/constants/class-report.ts";
  import ClassMonthlyOverview from "#lib/components/class-report/ClassMonthlyOverview.svelte";
  import OverviewGroup from "#lib/components/classes/OverviewGroup.svelte";
  import ClassInterventionsOverview from "#lib/components/mtss/ClassInterventionsOverview.svelte";
  import ClassAttendanceOverview from "#lib/components/recap/ClassAttendanceOverview.svelte";
  import { ClassOverviewText } from "#lib/constants/copy.ts";
  import { session } from "#lib/stores/session.svelte.ts";
  import { OverviewSection, overviewSections } from "#lib/utils/class-overview.ts";

  // The Overview of a class: what the person has a say in, each part under a heading of its own; with one part only, without the heading.
  const sections = $derived(overviewSections(session.user?.permissions ?? []));
  const titled = $derived(sections.length > 1);
</script>

<div class="overview">
  {#each sections as section (section)}
    {#if section === OverviewSection.MONTHLY_REPORT}
      <OverviewGroup id="overview-monthly" title={ClassOverviewText.MONTHLY_REPORT} {titled}><ClassMonthlyOverview /></OverviewGroup>
    {:else if section === OverviewSection.MID_SEMESTER}
      <OverviewGroup id="overview-mid-semester" title={ClassOverviewText.MID_SEMESTER} {titled}><ClassPeriodOverview kind={PeriodKind.MID_SEMESTER} /></OverviewGroup>
    {:else if section === OverviewSection.SEMESTER}
      <OverviewGroup id="overview-semester" title={ClassOverviewText.SEMESTER} {titled}><ClassPeriodOverview kind={PeriodKind.SEMESTER} /></OverviewGroup>
    {:else if section === OverviewSection.ATTENDANCE}
      <OverviewGroup id="overview-attendance" title={ClassOverviewText.ATTENDANCE} {titled}><ClassAttendanceOverview /></OverviewGroup>
    {:else}
      <OverviewGroup id="overview-interventions" title={ClassOverviewText.INTERVENTIONS} {titled}><ClassInterventionsOverview /></OverviewGroup>
    {/if}
  {/each}
</div>

<style lang="scss">
  .overview {
    display: flex;
    flex-direction: column;
    gap: var(--space-8);
  }
</style>
