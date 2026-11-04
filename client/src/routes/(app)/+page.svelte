<script lang="ts">
  import { untrack } from "svelte";
  import ClassAnalyticsTable from "#lib/components/classes/ClassAnalyticsTable.svelte";
  import MyClassesToday from "#lib/components/dashboard/MyClassesToday.svelte";
  import SchoolTrend from "#lib/components/dashboard/SchoolTrend.svelte";
  import { EmptyState, ErrorState, InlineLoader } from "#lib/components/ui/index.ts";
  import { LoadStatus } from "#lib/constants/academic.ts";
  import { AuthText, ClassAnalyticsText, DashboardText, PageText, RecapText } from "#lib/constants/copy.ts";
  import { Permission } from "#lib/constants/permissions.ts";
  import { schoolToday } from "#lib/stores/attendance-day.svelte.ts";
  import { ClassAnalyticsState } from "#lib/stores/class-analytics.svelte.ts";
  import { DashboardState } from "#lib/stores/dashboard.svelte.ts";
  import { holidays } from "#lib/stores/holidays.svelte.ts";
  import { session } from "#lib/stores/session.svelte.ts";
  import { noSchoolReason } from "#lib/utils/dashboard.ts";
  import { weekdayName } from "#lib/utils/school-date.ts";

  const canSeeAnalytics = session.user?.permissions.includes(Permission.ATTENDANCE_READ) ?? false;
  const dashboard = new DashboardState(canSeeAnalytics);
  const analytics = new ClassAnalyticsState();

  // The day shown depends on the holidays, so the page waits for them. The shell loads them as soon as the user is in.
  $effect(() => {
    void holidays.ensureLoaded();
    if (holidays.loaded) untrack(() => {
      dashboard.load();
      if (canSeeAnalytics) analytics.load();
    });
  });

  const reason = $derived(dashboard.date ? noSchoolReason(schoolToday(), holidays.nameOn) : null);
</script>

<section class="page">
  <header>
    <h1>{PageText.DASHBOARD_TITLE}</h1>
    {#if session.user}
      <p>{AuthText.WELCOME}, {session.user.email}</p>
    {/if}
  </header>

  {#if dashboard.status === LoadStatus.OK}
    {#if reason}
      <p class="notice" role="status">{reason} {DashboardText.SHOWING} {weekdayName(dashboard.date)}, {dashboard.date}.</p>
    {/if}
    {#if dashboard.classes.length > 0 || dashboard.classesFailed}
      <MyClassesToday classes={dashboard.classes} failed={dashboard.classesFailed} date={dashboard.date} />
    {/if}
    {#if !dashboard.hasContent}
      <EmptyState title={DashboardText.NOTHING} />
    {/if}
    {#if canSeeAnalytics && (dashboard.trend.length > 0 || dashboard.trendFailed)}
      <SchoolTrend points={dashboard.trend} failed={dashboard.trendFailed} />
    {/if}
  {:else if dashboard.status === LoadStatus.INVALID}
    <EmptyState title={dashboard.message ?? DashboardText.NOT_OPEN} />
  {:else if dashboard.status === LoadStatus.LOADING}
    <InlineLoader label={DashboardText.LOADING} />
  {:else}
    <ErrorState onretry={() => dashboard.reload()} />
  {/if}

  {#if canSeeAnalytics}
    {#if analytics.status === LoadStatus.OK || (analytics.status === LoadStatus.LOADING && analytics.rows.length > 0)}
      {#if analytics.status === LoadStatus.LOADING}<InlineLoader label={ClassAnalyticsText.LOADING} />{/if}
      <ClassAnalyticsTable {analytics} />
    {:else if analytics.status === LoadStatus.INVALID}
      <EmptyState title={analytics.message ?? RecapText.NO_YEAR} />
    {:else if analytics.status === LoadStatus.UNAVAILABLE || analytics.status === LoadStatus.FORBIDDEN || analytics.status === LoadStatus.NOT_FOUND}
      <ErrorState title={ClassAnalyticsText.FAILED_TITLE} onretry={() => analytics.reload()} />
    {:else}
      <InlineLoader label={ClassAnalyticsText.LOADING} />
    {/if}
  {/if}
</section>

<style lang="scss">
  .page {
    display: flex;
    flex-direction: column;
    gap: var(--space-4);

    h1 {
      font-size: var(--text-2xl);
    }

    header p {
      color: var(--color-text-muted);
    }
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
