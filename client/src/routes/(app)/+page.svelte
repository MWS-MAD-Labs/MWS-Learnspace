<script lang="ts">
  import { untrack } from "svelte";
  import MyClassesToday from "#lib/components/dashboard/MyClassesToday.svelte";
  import SchoolToday from "#lib/components/dashboard/SchoolToday.svelte";
  import { Button, EmptyState, InlineLoader } from "#lib/components/ui/index.ts";
  import { LoadStatus } from "#lib/constants/academic.ts";
  import { AuthText, ButtonLabel, ClassText, DashboardText, PageText } from "#lib/constants/copy.ts";
  import { Permission } from "#lib/constants/permissions.ts";
  import { schoolToday } from "#lib/stores/attendance-day.svelte.ts";
  import { DashboardState } from "#lib/stores/dashboard.svelte.ts";
  import { holidays } from "#lib/stores/holidays.svelte.ts";
  import { session } from "#lib/stores/session.svelte.ts";
  import { noSchoolReason } from "#lib/utils/dashboard.ts";
  import { weekdayName } from "#lib/utils/school-date.ts";

  const dashboard = new DashboardState(session.user?.permissions.includes(Permission.ATTENDANCE_READ) ?? false);

  // The day shown depends on the holidays, so the page waits for them. The shell loads them as soon as the user is in.
  $effect(() => {
    void holidays.ensureLoaded();
    if (holidays.loaded) untrack(() => dashboard.load());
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
    {#if dashboard.canSeeSchool && (dashboard.school || dashboard.schoolFailed)}
      <SchoolToday school={dashboard.school} failed={dashboard.schoolFailed} date={dashboard.date} />
    {/if}
    {#if !dashboard.hasContent}
      <EmptyState title={DashboardText.NOTHING} />
    {/if}
  {:else if dashboard.status === LoadStatus.INVALID}
    <EmptyState title={dashboard.message ?? DashboardText.NOT_OPEN} />
  {:else if dashboard.status === LoadStatus.LOADING}
    <InlineLoader label={DashboardText.LOADING} />
  {:else}
    <EmptyState title={ClassText.FAILED_TITLE} message={ClassText.FAILED_MESSAGE}>
      {#snippet action()}
        <Button label={ButtonLabel.TRY_AGAIN} onclick={() => dashboard.reload()} />
      {/snippet}
    </EmptyState>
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
