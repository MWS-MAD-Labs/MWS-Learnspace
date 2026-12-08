<script lang="ts">
  import { goto } from "$app/navigation";
  import { page } from "$app/state";
  import { ArrowLeft } from "@lucide/svelte";
  import type { Snippet } from "svelte";
  import { onMount } from "svelte";
  import { EmptyState, ErrorState, IconButton, InlineLoader } from "#lib/components/ui/index.ts";
  import { LoadStatus } from "#lib/constants/academic.ts";
  import { IepPlanBoardText } from "#lib/constants/copy.ts";
  import { Route } from "#lib/constants/routes.ts";
  import { ButtonVariant, IconButtonSize } from "#lib/constants/ui.ts";
  import { IepPlanBoardState } from "#lib/stores/iep-plan-board.svelte.ts";
  import { session } from "#lib/stores/session.svelte.ts";
  import { canOpenPlan } from "#lib/utils/iep-tabs.ts";
  import { planQuery, planRoute } from "#lib/utils/iep-plan-board.ts";
  import { monthYearLabel } from "#lib/utils/school-date.ts";

  // The page of the goals of a week under the Plan tab: the month and the week come with the address, and Back to Plan returns to them.
  // The people who may not open the Plan tab go back to the overview.
  let { title, children }: { title: string; children: Snippet<[IepPlanBoardState]> } = $props();
  const board = new IepPlanBoardState();
  const allowed = $derived(canOpenPlan(session.user?.permissions ?? []));

  $effect(() => {
    if (session.user && !allowed) void goto(Route.IEP, { replaceState: true });
  });
  onMount(() => {
    const { month, week } = planQuery(page.url.searchParams);
    board.start(month, week);
    void board.load();
  });
</script>

{#if allowed}
  <section class="step">
    <header class="head">
      <IconButton label={IepPlanBoardText.BACK_TO_PLAN} icon={ArrowLeft} variant={ButtonVariant.GHOST} size={IconButtonSize.COMPACT} onclick={() => void goto(planRoute(board.month, board.week))} />
      <h1>{title}</h1>
      <span class="when">{monthYearLabel(`${board.month}-01`)}</span>
    </header>
    {#if board.status === LoadStatus.LOADING && board.rows.length === 0}
      <InlineLoader label={IepPlanBoardText.LOADING} />
    {:else if board.status !== LoadStatus.OK && board.status !== LoadStatus.LOADING}
      <ErrorState title={IepPlanBoardText.FAILED} onretry={() => void board.load()} />
    {:else if board.rows.length === 0 || !board.week}
      <EmptyState title={IepPlanBoardText.NO_PLANS} />
    {:else}
      {@render children(board)}
    {/if}
  </section>
{/if}

<style lang="scss">
  .step {
    display: flex;
    flex-direction: column;
    gap: var(--space-4);
  }

  .head {
    display: flex;
    align-items: center;
    gap: var(--space-3);

    h1 {
      margin: 0;
      font-size: var(--text-lg);
    }
  }

  .when {
    margin-inline-start: auto;
    color: var(--color-text-muted);
    font-size: var(--text-sm);
  }
</style>
