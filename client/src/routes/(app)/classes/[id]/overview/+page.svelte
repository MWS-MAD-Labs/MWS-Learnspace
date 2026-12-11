<script lang="ts">
  import ClassAttentionOverview from "#lib/components/classes/ClassAttentionOverview.svelte";
  import ClassReportsOverview from "#lib/components/class-report/ClassReportsOverview.svelte";
  import ClassMonthlyOverview from "#lib/components/class-report/ClassMonthlyOverview.svelte";
  import ClassInterventionsOverview from "#lib/components/mtss/ClassInterventionsOverview.svelte";
  import ClassAttendanceOverview from "#lib/components/recap/ClassAttendanceOverview.svelte";
  import { session } from "#lib/stores/session.svelte.ts";
  import { OverviewSection, overviewColumns, overviewSections } from "#lib/utils/class-overview.ts";
  import { canReadAttendanceTab } from "#lib/utils/class-tabs.ts";

  // The Overview of a class: a card for each part the person has a say in, the wide ones on the left and the short ones on the right.
  const permissions = $derived(session.user?.permissions ?? []);
  const columns = $derived(overviewColumns(overviewSections(permissions)));
</script>

{#snippet card(section: OverviewSection)}
  {#if section === OverviewSection.ATTENTION}
    <ClassAttentionOverview />
  {:else if section === OverviewSection.MONTHLY_REPORT}
    <ClassMonthlyOverview />
  {:else if section === OverviewSection.REPORTS}
    <ClassReportsOverview />
  {:else if section === OverviewSection.ATTENDANCE}
    <ClassAttendanceOverview recapHref={canReadAttendanceTab(permissions)} />
  {:else}
    <ClassInterventionsOverview />
  {/if}
{/snippet}

<div class="overview" class:single={columns.main.length === 0}>
  {#if columns.main.length > 0}
    <div class="column">
      {#each columns.main as section (section)}{@render card(section)}{/each}
    </div>
  {/if}
  <div class="column">
    {#each columns.side as section (section)}{@render card(section)}{/each}
  </div>
</div>

<style lang="scss">
  .overview {
    display: grid;
    grid-template-columns: minmax(0, 2fr) minmax(0, 1fr);
    align-items: start;
    gap: var(--space-4);

    &.single {
      grid-template-columns: minmax(0, 1fr);
      max-width: 32rem;
    }

    @include below-desktop {
      grid-template-columns: minmax(0, 1fr);
    }
  }

  .column {
    display: flex;
    flex-direction: column;
    gap: var(--space-4);
    min-width: 0;
  }
</style>
