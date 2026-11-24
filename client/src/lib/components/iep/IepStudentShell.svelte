<script lang="ts">
  import { ArrowLeft } from "@lucide/svelte";
  import { onMount, type Snippet } from "svelte";
  import { afterNavigate, goto } from "$app/navigation";
  import { page } from "$app/state";
  import { Badge, EmptyState, ErrorState, IconLink, InlineLoader, PageHeader, Tabs } from "#lib/components/ui/index.ts";
  import { LoadStatus } from "#lib/constants/academic.ts";
  import IepSectionsIndex from "#lib/components/iep/IepSectionsIndex.svelte";
  import IepLockedPage from "#lib/components/iep/IepLockedPage.svelte";
  import IepMonthPanel from "#lib/components/iep/IepMonthPanel.svelte";
  import IepWeekPanel from "#lib/components/iep/IepWeekPanel.svelte";
  import { IepTabLabel, IepText } from "#lib/constants/copy.ts";
  import { IepPlanStatus } from "#lib/constants/iep.ts";
  import { Permission } from "#lib/constants/permissions.ts";
  import { iepMonthlyRoute, iepStudentReportsRoute, Route } from "#lib/constants/routes.ts";
  import { schoolToday } from "#lib/stores/attendance-day.svelte.ts";
  import { monthRowsOf } from "#lib/utils/iep-running.ts";
  import { IepDesignState } from "#lib/stores/iep-design.svelte.ts";
  import { provideIepStudent } from "#lib/stores/iep-student-context.ts";
  import { session } from "#lib/stores/session.svelte.ts";
  import { PLAN_STATUS_LABEL, PLAN_STATUS_TONE, activeTabHref, iepBackTarget, iepStudentTabs, leavesForPlan, onMonthPage, onWeekPage, planHasWeeks, planMonths, planPeriodLabel, planMonthName, weekOfSearch, weeksOfMonth, withWeek } from "#lib/utils/iep.ts";

  let { children }: { children: Snippet } = $props();

  const studentId = page.params.id ?? "";
  const allowed = $derived(session.user?.permissions.includes(Permission.IEP_READ) ?? false);
  // The page before this one, so Back takes one step back inside the student. The layout stays through every tab.
  let previous = $state<{ pathname: string; search: string } | null>(null);
  afterNavigate(({ from }) => {
    previous = from ? { pathname: from.url.pathname, search: from.url.search } : null;
  });
  const backHref = $derived(iepBackTarget(previous, page.url.pathname, studentId));
  const student = new IepDesignState(studentId, schoolToday, weekOfSearch(page.url.searchParams));
  provideIepStudent(student);

  // Someone with no part in the IEP has no business here: this address goes home.
  $effect(() => {
    if (session.user && !allowed) void goto(Route.HOME, { replaceState: true });
  });

  onMount(() => {
    if (allowed) student.load();
  });

  const design = $derived(student.design);
  const status = $derived(design?.plan_status ?? IepPlanStatus.NOT_STARTED);
  const ready = $derived(planHasWeeks(status));
  const months = $derived(planMonths(student.calendar, student.plans));
  const shownMonth = $derived(student.weekMonth ?? design?.plan?.month ?? "");
  // The week looked at stays in the address, so a reload and a shared link come back to it. This week needs no mark.
  const week = $derived(student.addressWeek);
  const plainTabs = $derived(iepStudentTabs(studentId));
  const tabs = $derived(plainTabs.map((tab) => ({ ...tab, href: withWeek(tab.href, week) })));
  const currentTab = $derived(withWeek(activeTabHref(page.url.pathname, plainTabs, studentId) ?? "", week));

  // The semester and the months are not a week, so they have no weeks beside them; the weeks, and the pages of a week, have.
  const monthPage = $derived(onMonthPage(page.url.pathname, studentId));
  const showPanel = $derived(student.plans.length > 0 && design !== null && design.plan !== null && (onWeekPage(page.url.pathname, studentId) || monthPage));
  // The months of the school year with their reports, for the card beside the page of a month.
  const monthRows = $derived(monthRowsOf(student.calendar, student.plans, student.recentReports));
  const planOfMonth = (month: string) => student.plans.find((plan) => plan.month === month) ?? null;
  async function pickMonth(month: string) {
    const plan = planOfMonth(month);
    if (!plan) return;
    await student.selectPlan(plan.id);
    if (!student.design) return;
    await goto(withWeek(iepMonthlyRoute(studentId), student.addressWeek), { replaceState: true });
  }

  // The address is set once, from the week that is now looked at; a week whose plan is not ready stays on its page, which says so.
  async function pick(day: string | null) {
    await student.selectWeek(day);
    if (!student.design) return;
    await goto(withWeek(page.url.pathname, week), { replaceState: true });
  }
  // The weeks, the months and the reports are for a ready plan; for any other they say so and where the plan stands, in place of the page.
  const waiting = $derived(leavesForPlan(page.url.pathname, studentId) && !ready);
  const lockedName = $derived(onMonthPage(page.url.pathname, studentId) || page.url.pathname.startsWith(iepStudentReportsRoute(studentId)) ? IepTabLabel.MONTHLY : IepTabLabel.WEEKLY);
</script>

{#snippet back()}
  <IconLink href={backHref} label={IepText.BACK} icon={ArrowLeft} />
{/snippet}

{#if allowed}
  <section class="page">
    {#if student.status === LoadStatus.OK && design}
      <PageHeader title={design.student.full_name} action={back} />
      <p class="state">
        {#if design.student.class}<span>{design.student.class.name}</span>{/if}
        {IepText.PLAN_LABEL}
        <Badge label={PLAN_STATUS_LABEL[status]} tone={PLAN_STATUS_TONE[status]} />
        {#if design.plan}<span title={planPeriodLabel(design.plan)}>{planMonthName(design.plan)}</span>{/if}
      </p>
      {#if tabs.length > 1}
        <Tabs label={IepTabLabel.NAVIGATION} {tabs} current={currentTab} />
      {/if}
      <div class="body" class:with-panel={showPanel}>
        <div class="content">
          {#if waiting && !student.switching}
            <IepLockedPage {design} name={lockedName} {week} />
          {:else if !waiting}
            {@render children()}
          {/if}
        </div>
        {#if showPanel}
          <div class="side">
          {#if monthPage}
            <IepMonthPanel rows={monthRows} selected={design.plan?.month ?? ""} hasPlan={(month) => planOfMonth(month) !== null} onselect={(month) => pickMonth(month)} />
          {:else}
          <IepWeekPanel
            months={months}
            month={shownMonth}
            weeks={weeksOfMonth(student.calendar, student.plans, shownMonth)}
            selected={student.weekLooked}
            away={!student.isThisWeek}
            onselect={(start) => pick(start)}
            onmonth={(month) => student.setWeekMonth(month)}
            onthisweek={() => pick(null)}
          />
          {/if}
            {#if student.sections.length > 0}<IepSectionsIndex sections={student.sections} />{/if}
          </div>
        {/if}
      </div>
    {:else if student.status === LoadStatus.FORBIDDEN || student.status === LoadStatus.NOT_FOUND}
      <PageHeader title={IepText.TITLE} action={back} />
      <EmptyState title={IepText.FAILED_TITLE} />
    {:else if student.status === LoadStatus.UNAVAILABLE}
      <ErrorState title={IepText.FAILED_TITLE} onretry={() => student.load()} />
    {:else}
      <InlineLoader label={IepText.LOADING} />
    {/if}
  </section>
{/if}

<style lang="scss">
  .page {
    display: flex;
    flex-direction: column;
    gap: var(--space-6);
  }

  // The page and, beside it, the weeks of the student; above it on a narrow screen.
  .body {
    display: flex;
    flex-direction: column;
    gap: var(--space-6);

    &.with-panel {
      @include desktop-up {
        display: grid;
        grid-template-columns: minmax(0, 1fr) 12rem;
        align-items: start;

        > .side {
          position: sticky;
          top: var(--space-4);
        }
      }

      @include below-desktop {
        > .side {
          order: -1;
        }
      }
    }
  }

  .side {
    display: flex;
    flex-direction: column;
    gap: var(--space-4);
    min-width: 0;
  }

  .content {
    display: flex;
    flex-direction: column;
    gap: var(--space-6);
    min-width: 0;
  }

  .state {
    display: inline-flex;
    align-items: center;
    gap: var(--space-2);
    margin: 0;
    color: var(--color-text-muted);
    font-size: var(--text-sm);
  }
</style>
