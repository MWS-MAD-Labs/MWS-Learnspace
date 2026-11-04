<script lang="ts">
  import { untrack } from "svelte";
  import DashboardHeader from "#lib/components/dashboard/DashboardHeader.svelte";
  import ObservationSummary from "#lib/components/dashboard/ObservationSummary.svelte";
  import MyClassesToday from "#lib/components/dashboard/MyClassesToday.svelte";
  import SchoolSummary from "#lib/components/dashboard/SchoolSummary.svelte";
  import { EmptyState, ErrorState, InlineLoader } from "#lib/components/ui/index.ts";
  import { LoadStatus } from "#lib/constants/academic.ts";
  import { DashboardText } from "#lib/constants/copy.ts";
  import { Permission } from "#lib/constants/permissions.ts";
  import { EmptyStateVariant } from "#lib/constants/ui.ts";
  import { schoolToday } from "#lib/stores/attendance-day.svelte.ts";
  import { DashboardState } from "#lib/stores/dashboard.svelte.ts";
  import { holidays } from "#lib/stores/holidays.svelte.ts";
  import { ObservationSummaryState } from "#lib/stores/observation-summary.svelte.ts";
  import { SchoolSummaryState } from "#lib/stores/school-summary.svelte.ts";
  import { session } from "#lib/stores/session.svelte.ts";
  import { noSchoolReason } from "#lib/utils/dashboard.ts";
  import { weekdayName } from "#lib/utils/school-date.ts";

  const canSeeSummary = session.user?.permissions.includes(Permission.ATTENDANCE_READ) ?? false;
  const dashboard = new DashboardState();
  // Those who assign observations get the overview of them, whatever else they hold.
  const canSeeObservations = session.user?.permissions.includes(Permission.OBSERVATION_MANAGE) ?? false;
  const observationSummary = new ObservationSummaryState();
  const summary = new SchoolSummaryState();

  // The day shown depends on the holidays, so the page waits for them. The shell loads them as soon as the user is in.
  $effect(() => {
    void holidays.ensureLoaded();
    if (holidays.loaded) untrack(() => {
      dashboard.load();
      if (canSeeSummary) summary.load();
    });
  });

  $effect(() => {
    if (canSeeObservations) untrack(() => observationSummary.load());
  });

  const reason = $derived(dashboard.date ? noSchoolReason(schoolToday(), holidays.nameOn) : null);
</script>

<section class="page">
  {#if session.user}<DashboardHeader user={session.user} />{/if}

  {#if dashboard.status === LoadStatus.OK}
    {#if reason}
      <p class="notice" role="status">{reason} {DashboardText.SHOWING} {weekdayName(dashboard.date)}, {dashboard.date}.</p>
    {/if}
    {#if dashboard.classes.length > 0 || dashboard.classesFailed}
      <MyClassesToday classes={dashboard.classes} failed={dashboard.classesFailed} date={dashboard.date} />
    {/if}
    {#if !dashboard.hasContent && !canSeeSummary}
      <EmptyState title={DashboardText.NOTHING} message={DashboardText.NOTHING_MESSAGE} variant={EmptyStateVariant.SUCCESS} />
    {/if}
  {:else if dashboard.status === LoadStatus.INVALID}
    <EmptyState title={dashboard.message ?? DashboardText.NOT_OPEN} />
  {:else if dashboard.status === LoadStatus.LOADING}
    <InlineLoader label={DashboardText.LOADING} />
  {:else}
    <ErrorState onretry={() => dashboard.reload()} />
  {/if}

  {#if canSeeSummary}
    <SchoolSummary {summary} />
  {/if}

  {#if canSeeObservations}
    <ObservationSummary summary={observationSummary} />
  {/if}
</section>

<style lang="scss">
  .page {
    display: flex;
    flex-direction: column;
    gap: var(--space-4);

  }

  .notice {
    margin: 0;
    padding: var(--space-3) var(--space-4);
    border: 1px solid var(--color-border-subtle);
    border-radius: var(--radius-md);
    box-shadow: inset 3px 0 0 var(--color-info);
    font-size: var(--text-sm);
  }
</style>
