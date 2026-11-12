<script lang="ts">
  import { ArrowLeft, ChevronLeft, ChevronRight } from "@lucide/svelte";
  import { onMount, type Snippet } from "svelte";
  import { afterNavigate, goto } from "$app/navigation";
  import { page } from "$app/state";
  import { Badge, Button, EmptyState, ErrorState, IconButton, IconLink, InlineLoader, PageHeader, Tabs } from "#lib/components/ui/index.ts";
  import { LoadStatus } from "#lib/constants/academic.ts";
  import { IepPlanText, IepTabLabel, IepText } from "#lib/constants/copy.ts";
  import { IepPlanStatus } from "#lib/constants/iep.ts";
  import { Permission } from "#lib/constants/permissions.ts";
  import { iepStudentRoute, Route } from "#lib/constants/routes.ts";
  import { ButtonVariant } from "#lib/constants/ui.ts";
  import { schoolToday } from "#lib/stores/attendance-day.svelte.ts";
  import { IepDesignState } from "#lib/stores/iep-design.svelte.ts";
  import { provideIepStudent } from "#lib/stores/iep-student-context.ts";
  import { session } from "#lib/stores/session.svelte.ts";
  import { PLAN_STATUS_LABEL, PLAN_STATUS_TONE, activeTabHref, iepBackTarget, iepStudentTabs, needsReadyPlan, planHasWeeks, planPeriodLabel } from "#lib/utils/iep.ts";

  let { children }: { children: Snippet } = $props();

  const studentId = page.params.id ?? "";
  const allowed = $derived(session.user?.permissions.includes(Permission.IEP_READ) ?? false);
  // The page before this one, so Back takes one step back inside the student. The layout stays through every tab.
  let previous = $state<{ pathname: string; search: string } | null>(null);
  afterNavigate(({ from }) => {
    previous = from ? { pathname: from.url.pathname, search: from.url.search } : null;
  });
  const backHref = $derived(iepBackTarget(previous, page.url.pathname, studentId));
  const student = new IepDesignState(studentId, schoolToday);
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
  const tabs = $derived(iepStudentTabs(studentId, ready));
  // Evidence and reports are for a ready plan; for any other the address goes back to the overview.
  const waiting = $derived(needsReadyPlan(page.url.pathname, studentId) && !ready);

  $effect(() => {
    if (student.status === LoadStatus.OK && waiting) void goto(iepStudentRoute(studentId), { replaceState: true });
  });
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
      </p>
      {#if design.plan}
        <div class="weeks" role="group" aria-label={IepPlanText.SWITCH}>
          <IconButton label={IepPlanText.PREVIOUS} icon={ChevronLeft} disabled={student.olderPlanId === null} onclick={() => student.selectPlan(student.olderPlanId)} />
          <span class="week">{planPeriodLabel(design.plan)}</span>
          <IconButton label={IepPlanText.NEXT} icon={ChevronRight} disabled={student.newerPlanId === null} onclick={() => student.selectPlan(student.newerPlanId)} />
          {#if !student.isThisWeek}
            <Button label={IepPlanText.THIS_WEEK} variant={ButtonVariant.GHOST} onclick={() => student.selectPlan(null)} />
          {/if}
        </div>
      {/if}
      <Tabs label={IepTabLabel.NAVIGATION} {tabs} current={activeTabHref(page.url.pathname, tabs) ?? ""} />
      {#if !waiting}
        {@render children()}
      {/if}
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

  .weeks {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--space-2);
  }

  .week {
    font-weight: 600;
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
