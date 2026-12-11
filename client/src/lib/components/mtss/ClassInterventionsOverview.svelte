<script lang="ts">
  import { untrack } from "svelte";
  import { page } from "$app/state";
  import { EmptyState, ErrorState, InlineLoader, Panel } from "#lib/components/ui/index.ts";
  import { LoadStatus } from "#lib/constants/academic.ts";
  import { ClassOverviewText, InterventionText } from "#lib/constants/copy.ts";
  import { classInterventionRoute, classInterventionsRoute } from "#lib/constants/routes.ts";
  import { PanelHeading } from "#lib/constants/ui.ts";
  import { schoolToday } from "#lib/stores/attendance-day.svelte.ts";
  import { ClassInterventionsCardState } from "#lib/stores/class-interventions-card.svelte.ts";
  import { TIER_LABEL, interventionWeek } from "#lib/utils/mtss-intervention.ts";

  // The interventions going in the class, each with its focus, tier and the week it is in, and the way to the list. Only for whoever reads MTSS.
  const classId = $derived(page.params.id ?? "");
  const list = $derived(new ClassInterventionsCardState(classId));
  const today = schoolToday();

  $effect(() => {
    const current = list;
    untrack(() => void current.load());
  });

  const meta = $derived(list.status === LoadStatus.OK && list.total > 0 ? `${list.total} ${ClassOverviewText.OPEN}` : undefined);
</script>

<Panel title={ClassOverviewText.INTERVENTIONS} heading={PanelHeading.SECTION} {meta}>
  {#if list.status === LoadStatus.OK}
    {#if list.items.length === 0}
      <p class="muted">{ClassOverviewText.NO_INTERVENTIONS}</p>
    {:else}
      <ul class="rows">
        {#each list.items as item (item.id)}
          <li class="row">
            <span class="who">
              <a href={classInterventionRoute(classId, item.id)}>{item.student.full_name}</a>
              <span class="muted">{item.focus_area.name} · {TIER_LABEL[item.tier]}</span>
            </span>
            <span class="week">{ClassOverviewText.WEEK} {interventionWeek(item, today)} {ClassOverviewText.OF} {item.duration_weeks}</span>
          </li>
        {/each}
      </ul>
    {/if}
    <a class="more" href={classInterventionsRoute(classId)}>{InterventionText.OPEN_LIST}</a>
  {:else if list.status === LoadStatus.UNAVAILABLE}
    <ErrorState title={ClassOverviewText.FAILED} onretry={() => list.load()} />
  {:else if list.status === LoadStatus.LOADING}
    <InlineLoader label={ClassOverviewText.LOADING} />
  {:else}
    <EmptyState title={ClassOverviewText.FAILED} />
  {/if}
</Panel>

<style lang="scss">
  .rows {
    display: flex;
    flex-direction: column;
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .row {
    display: flex;
    gap: var(--space-3);
    align-items: center;
    justify-content: space-between;
    padding: var(--space-3) 0;
    border-bottom: 1px solid var(--color-border-subtle);

    &:first-child {
      padding-top: 0;
    }

    &:last-child {
      border-bottom: 0;
    }
  }

  .who {
    display: flex;
    flex-direction: column;
    gap: 2px;
    min-width: 0;
  }

  .muted {
    margin: 0;
    color: var(--color-text-muted);
    font-size: var(--text-xs);
  }

  .week {
    flex: none;
    color: var(--color-text-muted);
    font-size: var(--text-xs);
    font-variant-numeric: tabular-nums;
  }

  a {
    color: var(--color-primary);
    font-weight: 600;
    text-decoration: none;

    &:hover {
      text-decoration: underline;
    }
  }

  .more {
    align-self: flex-start;
  }
</style>
