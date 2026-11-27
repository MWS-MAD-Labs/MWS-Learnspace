<script lang="ts">
  import { ArrowLeft } from "@lucide/svelte";
  import { onDestroy, onMount, type Snippet } from "svelte";
  import { afterNavigate, goto } from "$app/navigation";
  import { page } from "$app/state";
  import { Badge, Button, EmptyState, ErrorState, IconLink, InlineLoader, PageHeader, Tabs } from "#lib/components/ui/index.ts";
  import { LoadStatus } from "#lib/constants/academic.ts";
  import { ButtonSize, ButtonVariant } from "#lib/constants/ui.ts";
  import IepSectionsIndex from "#lib/components/iep/IepSectionsIndex.svelte";
  import IepLockedPage from "#lib/components/iep/IepLockedPage.svelte";
  import IepMidPanel from "#lib/components/iep/IepMidPanel.svelte";
  import IepMonthPanel from "#lib/components/iep/IepMonthPanel.svelte";
  import IepStudentWeeks from "#lib/components/iep/IepStudentWeeks.svelte";
  import { IepTabLabel, IepText } from "#lib/constants/copy.ts";
  import { IepPlanStatus, IepReportType } from "#lib/constants/iep.ts";
  import { Permission } from "#lib/constants/permissions.ts";
  import { iepMidSemesterRoute, iepMonthlyRoute, iepStudentReportsRoute, iepStudentRoute, Route } from "#lib/constants/routes.ts";
  import { schoolToday } from "#lib/stores/attendance-day.svelte.ts";
  import { monthRowsOf } from "#lib/utils/iep-running.ts";
  import { monthPanelRows } from "#lib/utils/iep-month-panel.ts";
  import { IepDesignState } from "#lib/stores/iep-design.svelte.ts";
  import { provideIepStudent } from "#lib/stores/iep-student-context.ts";
  import { session } from "#lib/stores/session.svelte.ts";
  import { canReviewReports } from "#lib/utils/iep-report.ts";
  import { PLAN_STATUS_LABEL, PLAN_STATUS_TONE, activeTabHref, iepBackTarget, iepStudentTabs, leavesForPlan, onMonthPage, onPrintPage, onReportPage, onWeekPage, planHasWeeks, planPeriodLabel, planMonthName, weekOfSearch, weekReportTarget, withWeek } from "#lib/utils/iep.ts";

  let { children }: { children: Snippet } = $props();

  const studentId = page.params.id ?? "";
  const allowed = $derived(session.user?.permissions.includes(Permission.IEP_READ) ?? false);
  // The page before this one, so Back takes one step back inside the student. The layout stays through every tab.
  let previous = $state<{ pathname: string; search: string } | null>(null);
  afterNavigate(({ from }) => {
    previous = from ? { pathname: from.url.pathname, search: from.url.search } : null;
  });
  const backHref = $derived(iepBackTarget(previous, page.url.pathname, studentId));
  const student = new IepDesignState(studentId, schoolToday, weekOfSearch(page.url.searchParams), canReviewReports(session.user?.permissions ?? []));
  provideIepStudent(student);
  // Pages tell their report to the row of tabs while this layout is there.
  student.barHosted = true;
  onDestroy(() => (student.barHosted = false));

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
  // The week looked at stays in the address, so a reload and a shared link come back to it. This week needs no mark.
  const week = $derived(student.addressWeek);
  const plainTabs = $derived(iepStudentTabs(studentId));
  const tabs = $derived(plainTabs.map((tab) => ({ ...tab, href: withWeek(tab.href, week) })));
  const currentTab = $derived(withWeek(activeTabHref(page.url.pathname, plainTabs, studentId, student.reportType) ?? "", week));

  // The semester and the months are not a week, so they have no weeks beside them; the weeks, and the pages of a week, have.
  // A report has the weeks beside it when it is a weekly one and the months when it is a monthly one; its sheet for print has neither, and
  // the semester has none.
  const onReport = $derived(onReportPage(page.url.pathname, studentId));
  const monthPage = $derived(onMonthPage(page.url.pathname, studentId) || (onReport && student.reportType === IepReportType.MONTHLY));
  const weekPage = $derived(onReport ? student.reportType === IepReportType.WEEKLY : onWeekPage(page.url.pathname, studentId));
  // The overview is of the whole year, so no week is picked beside it.
  // The middle of the semester has its reports beside it, and no plan is needed to read them.
  const midPage = $derived(page.url.pathname === iepMidSemesterRoute(studentId));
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
      {#if tabs.length > 1 || barItems.length > 0}
        <div class="tabrow">
          {#if tabs.length > 1}<Tabs label={IepTabLabel.NAVIGATION} {tabs} current={currentTab} />{/if}
          {#if barItems.length > 0}
            <div class="bar">
              {#each barItems as action (action.key)}
                <Button label={action.label} size={ButtonSize.COMPACT} variant={action.primary ? ButtonVariant.DEFAULT : ButtonVariant.OUTLINE} loading={action.loading} disabled={action.disabled} onclick={action.run} />
              {/each}
            </div>
          {/if}
        </div>
      {/if}
      <div class="body" class:with-panel={showSide}>
        <div class="content">
          {#if waiting && !student.switching}
            <IepLockedPage {design} name={lockedName} {week} plans={student.plans} route={page.url.pathname} onpick={(day) => pick(day)} />
          {:else if !waiting}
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
  // The tabs and, at the right, what is done to the report of the page; under each other on a narrow screen.
  .tabrow {
    display: flex;
    flex-wrap: wrap;
    align-items: flex-end;
    justify-content: space-between;
    gap: var(--space-3);
    border-bottom: 1px solid var(--color-border-subtle);

    :global(.tabs) {
      border-bottom: none;
    }
  }

  .bar {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--space-2);
    padding-bottom: var(--space-2);
    margin-inline-start: auto;
  }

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
