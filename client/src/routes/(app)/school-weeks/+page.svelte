<script lang="ts">
  import { onMount } from "svelte";
  import SchoolWeekDialog from "#lib/components/iep/SchoolWeekDialog.svelte";
  import SchoolWeekTable from "#lib/components/iep/SchoolWeekTable.svelte";
  import { EmptyState, ErrorState, FilterBar, InlineLoader, Page, PageHeader, SegmentedControl } from "#lib/components/ui/index.ts";
  import { LoadStatus } from "#lib/constants/academic.ts";
  import { ClassText, LayoutText, SchoolWeekText } from "#lib/constants/copy.ts";
  import { Permission } from "#lib/constants/permissions.ts";
  import { schoolToday } from "#lib/stores/attendance-day.svelte.ts";
  import { SchoolWeeksState } from "#lib/stores/school-weeks.svelte.ts";
  import { session } from "#lib/stores/session.svelte.ts";
  import { weekSummary } from "#lib/utils/iep-weeks.ts";

  // Only those who move the weeks come here; everyone else sees nothing, as the menu has no item for them.
  const allowed = session.user?.permissions.includes(Permission.IEP_CALENDAR) ?? false;
  const weeks = new SchoolWeeksState(schoolToday);
  const options = $derived(weeks.semesters.map((semester) => ({ value: semester.id, label: semester.name })));

  onMount(() => {
    if (allowed) void weeks.load();
  });
</script>

<Page>
  <PageHeader title={SchoolWeekText.TITLE} />

  {#if !allowed || weeks.status === LoadStatus.FORBIDDEN}
    <EmptyState title={ClassText.FORBIDDEN_TITLE} message={ClassText.FORBIDDEN_MESSAGE} />
  {:else if weeks.status === LoadStatus.OK}
    <FilterBar label={LayoutText.FILTERS}>
      {#if options.length > 1}
        <SegmentedControl id="school-week-semester" legend={SchoolWeekText.SEMESTER_LABEL} {options} value={weeks.semesterId} onchange={(value) => weeks.selectSemester(value)} />
      {/if}
      {#snippet end()}<span class="count">{weekSummary(weeks.items)}</span>{/snippet}
    </FilterBar>
    {#if weeks.reading}
      <InlineLoader label={SchoolWeekText.LOADING} />
    {:else}
      <SchoolWeekTable {weeks} today={schoolToday()} />
    {/if}
    <SchoolWeekDialog {weeks} />
  {:else if weeks.status === LoadStatus.INVALID}
    <EmptyState title={SchoolWeekText.NO_YEAR} />
  {:else if weeks.status === LoadStatus.UNAVAILABLE || weeks.status === LoadStatus.NOT_FOUND}
    <ErrorState title={SchoolWeekText.FAILED_TITLE} onretry={() => weeks.reload()} />
  {:else}
    <InlineLoader label={SchoolWeekText.LOADING} />
  {/if}
</Page>

<style lang="scss">
  .count {
    color: var(--color-text-muted);
    font-size: var(--text-sm);
    font-variant-numeric: tabular-nums;
  }
</style>
