<script lang="ts">
  import { ArrowLeft } from "@lucide/svelte";
  import { onMount, type Snippet } from "svelte";
  import { goto } from "$app/navigation";
  import { page } from "$app/state";
  import { Badge, EmptyState, ErrorState, IconLink, InlineLoader, PageHeader, Tabs } from "#lib/components/ui/index.ts";
  import { LoadStatus } from "#lib/constants/academic.ts";
  import { IepTabLabel, IepText } from "#lib/constants/copy.ts";
  import { IepPlanStatus } from "#lib/constants/iep.ts";
  import { Permission } from "#lib/constants/permissions.ts";
  import { iepStudentRoute, Route } from "#lib/constants/routes.ts";
  import { schoolToday } from "#lib/stores/attendance-day.svelte.ts";
  import { IepDesignState } from "#lib/stores/iep-design.svelte.ts";
  import { provideIepStudent } from "#lib/stores/iep-student-context.ts";
  import { session } from "#lib/stores/session.svelte.ts";
  import { PLAN_STATUS_LABEL, PLAN_STATUS_TONE, activeTabHref, iepStudentTabs, needsReadyPlan } from "#lib/utils/iep.ts";

  let { children }: { children: Snippet } = $props();

  const studentId = page.params.id ?? "";
  const allowed = $derived(session.user?.permissions.includes(Permission.IEP_READ) ?? false);
  const state = new IepDesignState(studentId, schoolToday);
  provideIepStudent(state);

  // Someone with no part in the IEP has no business here: this address goes home.
  $effect(() => {
    if (session.user && !allowed) void goto(Route.HOME, { replaceState: true });
  });

  onMount(() => {
    if (allowed) state.load();
  });

  const design = $derived(state.design);
  const status = $derived(design?.plan_status ?? IepPlanStatus.NOT_STARTED);
  const ready = $derived(status === IepPlanStatus.READY);
  const tabs = $derived(iepStudentTabs(studentId, ready));
  // Evidence and reports are for a ready plan; for any other the address goes back to the overview.
  const waiting = $derived(needsReadyPlan(page.url.pathname, studentId) && !ready);

  $effect(() => {
    if (state.status === LoadStatus.OK && waiting) void goto(iepStudentRoute(studentId), { replaceState: true });
  });
</script>

{#snippet back()}
  <IconLink href={Route.IEP} label={IepText.BACK} icon={ArrowLeft} />
{/snippet}

{#if allowed}
  <section class="page">
    {#if state.status === LoadStatus.OK && design}
      <PageHeader title={design.student.full_name} action={back} />
      <p class="state">
        {#if design.student.class}<span>{design.student.class.name}</span>{/if}
        {IepText.PLAN_LABEL}
        <Badge label={PLAN_STATUS_LABEL[status]} tone={PLAN_STATUS_TONE[status]} />
      </p>
      <Tabs label={IepTabLabel.NAVIGATION} {tabs} current={activeTabHref(page.url.pathname, tabs) ?? ""} />
      {#if !waiting}
        {@render children()}
      {/if}
    {:else if state.status === LoadStatus.FORBIDDEN || state.status === LoadStatus.NOT_FOUND}
      <PageHeader title={IepText.TITLE} action={back} />
      <EmptyState title={IepText.FAILED_TITLE} />
    {:else if state.status === LoadStatus.UNAVAILABLE}
      <ErrorState title={IepText.FAILED_TITLE} onretry={() => state.load()} />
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

  .state {
    display: inline-flex;
    align-items: center;
    gap: var(--space-2);
    margin: 0;
    color: var(--color-text-muted);
    font-size: var(--text-sm);
  }
</style>
