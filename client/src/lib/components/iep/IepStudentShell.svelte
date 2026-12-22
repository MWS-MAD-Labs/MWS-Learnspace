<script lang="ts">
  import { onDestroy, onMount, type Snippet } from "svelte";
  import { afterNavigate, goto } from "$app/navigation";
  import { page } from "$app/state";
  import { Badge, EmptyState, ErrorState, InlineLoader, PageHeader, TabRow } from "#lib/components/ui/index.ts";
  import { LoadStatus } from "#lib/constants/academic.ts";
    import IepSectionsIndex from "#lib/components/iep/IepSectionsIndex.svelte";
  import IepLockedPage from "#lib/components/iep/IepLockedPage.svelte";
  import IepMidPanel from "#lib/components/iep/IepMidPanel.svelte";
  import IepMonthPanel from "#lib/components/iep/IepMonthPanel.svelte";
  import IepStudentWeeks from "#lib/components/iep/IepStudentWeeks.svelte";
  import { IepProgramTabLabel, IepTabLabel, IepText, NavLabel } from "#lib/constants/copy.ts";
  import { IepPlanStatus, IepReportType } from "#lib/constants/iep.ts";
  import { Permission } from "#lib/constants/permissions.ts";
  import { prettyAddress } from "#lib/utils/iep-address.ts";
  import { iepMidSemesterRoute, iepMonthlyRoute, iepStudentReportsRoute, iepStudentRoute, IEP_STUDENTS_TAB, Route } from "#lib/constants/routes.ts";
  import { schoolToday } from "#lib/stores/attendance-day.svelte.ts";
  import { monthRowsOf } from "#lib/utils/iep-running.ts";
  import { monthPanelRows } from "#lib/utils/iep-month-panel.ts";
  import { IepDesignState } from "#lib/stores/iep-design.svelte.ts";
  import { provideIepStudent } from "#lib/stores/iep-student-context.ts";
  import { session } from "#lib/stores/session.svelte.ts";
  import { canReviewReports } from "#lib/utils/iep-report.ts";
  import { visibleIepTabs, visibleStudentTabs } from "#lib/utils/iep-tabs.ts";
  import { PLAN_STATUS_LABEL, PLAN_STATUS_TONE, activeTabHref, lockedRedirect, iepBackTarget, leavesForPlan, onMonthPage, onPlanPage, onPlanIepPage, onPrintPage, onReportPage, onWeekPage, planHasWeeks, planPeriodLabel, planName, weekOfSearch, weekReportTarget, withWeek } from "#lib/utils/iep.ts";

  let { children }: { children: Snippet } = $props();

  const studentId = page.params.id ?? "";
  const allowed = $derived(session.user?.permissions.includes(Permission.IEP_READ) ?? false);
  // The page before this one, so Back takes one step back inside the student. The layout stays through every tab.
  let previous = $state<{ pathname: string; search: string } | null>(null);
  afterNavigate(({ from }) => {
    previous = from ? { pathname: from.url.pathname, search: from.url.search } : null;
  });
  const backHref = $derived(iepBackTarget(previous, page.url.pathname, studentId));
  const back = $derived({ href: backHref, text: NavLabel.IEP, label: IepText.BACK });
  const student = new IepDesignState(studentId, schoolToday, weekOfSearch(page.url.searchParams), canReviewReports(session.user?.permissions ?? []));
  provideIepStudent(student);
  // Pages tell their report to the row of tabs while this layout is there.
  student.barHosted = true;
  onDestroy(() => (student.barHosted = false));

  // Someone with no part in the IEP has no business here: this address goes home.
  $effect(() => {
    if (session.user && !allowed) void goto(Route.HOME, { replaceState: true });
  });

  // An old address of a page of the student (/iep/students/{id}/weekly) goes to the one under its tab.
  $effect(() => {
    const pretty = prettyAddress(page.url.pathname);
    if (pretty) void goto(`${pretty}${page.url.search}${page.url.hash}`, { replaceState: true });
  });

  onMount(() => {
    if (allowed) student.load();
  });

  const design = $derived(student.design);
  const status = $derived(design?.plan_status ?? IepPlanStatus.NOT_STARTED);
  const ready = $derived(planHasWeeks(status));
  // The week looked at stays in the address, so a reload and a shared link come back to it. This week needs no mark.
  const week = $derived(student.addressWeek);
  // One row of tabs for the whole IEP: a student is opened under the tab it is read from, so the tab of that page stays lit.
  const tabs = $derived(visibleIepTabs(session.user?.permissions ?? []));

  // The semester and the months are not a week, so they have no weeks beside them; the weeks, and the pages of a week, have.
  // A report has the weeks beside it when it is a weekly one and the months when it is a monthly one; its sheet for print has neither, and
  // the semester has none.
  const onReport = $derived(onReportPage(page.url.pathname, studentId));
  const monthPage = $derived(onMonthPage(page.url.pathname, studentId) || (onReport && student.reportType === IepReportType.MONTHLY));
  const weekPage = $derived(onReport ? student.reportType === IepReportType.WEEKLY : onWeekPage(page.url.pathname, studentId));
  // The overview is of the whole year, so no week is picked beside it.
  // The middle of the semester has its reports beside it, and no plan is needed to read them.
  const midPage = $derived(page.url.pathname === iepMidSemesterRoute(studentId));
  const atPlan = $derived(onPlanPage(page.url.pathname, studentId));
  const studentTabs = $derived(visibleStudentTabs(session.user?.permissions ?? [], studentId, design?.plan_iep_approved ?? true));
  // An address under a tab that waits for the Plan IEP goes to the Plan IEP.
  const lockedTo = $derived(lockedRedirect(page.url.pathname, studentTabs, studentId));
  $effect(() => {
    if (lockedTo) void goto(lockedTo, { replaceState: true });
  });
  const studentCurrent = $derived(activeTabHref(page.url.pathname, studentTabs, studentId, student.reportType) ?? "");
  const onOverview = $derived(page.url.pathname === iepStudentRoute(studentId));
  const showPanel = $derived(student.plans.length > 0 && design !== null && design.plan !== null && !onPrintPage(page.url.pathname, studentId) && !onOverview && (weekPage || monthPage));
  // What the page puts at the right of the row of tabs, such as Send to Coordinator.
  const barItems = $derived(student.barActions.flatMap((entry) => entry.items));
  // The months of the school year with their reports, for the card beside the page of a month.
  const monthRows = $derived(monthPanelRows(monthRowsOf(student.calendar, student.plans, student.recentReports), student.calendar, student.plans, schoolToday()));
  const showSide = $derived(showPanel || midPage);
  async function pickMid(id: string) {
    await goto(`${iepMidSemesterRoute(studentId)}?report=${encodeURIComponent(id)}`, { replaceState: true });
  }

  async function pickMonth(month: string) {
    if (!(await student.selectMonth(month))) return;
    await goto(withWeek(iepMonthlyRoute(studentId), student.addressWeek), { replaceState: true });
  }

  // The address is set once, from the week that is now looked at; a week whose plan is not ready stays on its page, which says so.
  async function pick(day: string | null) {
    await student.selectWeek(day);
    if (!student.design) return;
    // From a report the week leads to the report of that week; from any other page the page stays on the week.
    await goto(onReport ? weekReportTarget(student.plans, studentId, student.weekLooked) : withWeek(page.url.pathname, week), { replaceState: true });
  }
  // The weeks, the months and the reports are for a ready plan; for any other they say so and where the plan stands, in place of the page.
  const waiting = $derived(leavesForPlan(page.url.pathname, studentId) && !ready);
  const lockedName = $derived(onMonthPage(page.url.pathname, studentId) || page.url.pathname.startsWith(iepStudentReportsRoute(studentId)) ? IepTabLabel.MONTHLY : IepTabLabel.WEEKLY);
</script>

{#if allowed}
  <section class="page">
    {#if student.status === LoadStatus.OK && design}
      <PageHeader title={IepText.TITLE} />
      <TabRow label={IepProgramTabLabel.NAVIGATION} {tabs} current={atPlan || onPlanIepPage(page.url.pathname, studentId) ? IEP_STUDENTS_TAB : page.url.pathname} actions={barItems} />
      <PageHeader title={design.student.full_name} {back} />
      <p class="state">
        {#if design.student.class}<span>{design.student.class.name}</span>{/if}
        {IepText.PLAN_LABEL}
        <Badge label={PLAN_STATUS_LABEL[status]} tone={PLAN_STATUS_TONE[status]} />
        {#if design.plan}<span title={planPeriodLabel(design.plan)}>{planName(design.plan)}</span>{/if}
      </p>
      <TabRow label={IepTabLabel.NAVIGATION} tabs={studentTabs} current={studentCurrent} />
      <div class="body" class:with-panel={showSide}>
        <div class="content">
          {#if waiting && !student.switching}
            <IepLockedPage {design} name={lockedName} {week} plans={student.plans} route={page.url.pathname} onpick={(day) => pick(day)} />
          {:else if !waiting && !lockedTo}
            {@render children()}
          {/if}
        </div>
        {#if showSide}
          <div class="side">
          {#if midPage}
            <IepMidPanel {studentId} selected={page.url.searchParams.get("report")} onselect={(id) => pickMid(id)} />
          {:else if monthPage}
            <IepMonthPanel rows={monthRows} selected={design.plan?.month ?? ""} onselect={(month) => pickMonth(month)} />
          {:else}
          <IepStudentWeeks onpick={(day) => pick(day)} />
          {/if}
            {#if student.sections.length > 0}<IepSectionsIndex sections={student.sections} />{/if}
          </div>
        {/if}
      </div>
    {:else if student.status === LoadStatus.FORBIDDEN || student.status === LoadStatus.NOT_FOUND}
      <PageHeader title={IepText.TITLE} {back} />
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
