<script lang="ts">
  import { Plus } from "@lucide/svelte";
  import { onMount } from "svelte";
  import { Badge, Button, EmptyState, ErrorState, IconButton, InlineLoader, Select } from "#lib/components/ui/index.ts";
  import { LoadStatus } from "#lib/constants/academic.ts";
  import { IepPlanBoardText } from "#lib/constants/copy.ts";
  import { ButtonVariant, BadgeTone, IconButtonSize } from "#lib/constants/ui.ts";
  import { IepPlanBoardState } from "#lib/stores/iep-plan-board.svelte.ts";
  import { canAddGroup, monthOptions } from "#lib/utils/iep-plan-board.ts";
  import IepPlanBoardGroup from "./IepPlanBoardGroup.svelte";

  // The plan of a month for all the students of the SE teacher: the goals written once for groups of them.
  const board = new IepPlanBoardState();
  const months = monthOptions();
  onMount(() => void board.load());
</script>

<section class="board">
  <div class="bar">
    <Select id="iep-plan-month" label={IepPlanBoardText.MONTH} hideLabel options={months} value={board.month} onchange={(value) => void board.setMonth(value)} />
  </div>

  {#if board.status === LoadStatus.LOADING && board.rows.length === 0}
    <InlineLoader label={IepPlanBoardText.LOADING} />
  {:else if board.status !== LoadStatus.OK && board.status !== LoadStatus.LOADING}
    <ErrorState title={IepPlanBoardText.FAILED} onretry={() => void board.load()} />
  {:else if board.rows.length === 0}
    <EmptyState title={IepPlanBoardText.NO_PLANS} />
  {:else}
    <div class="groups">
      <div class="intro">
        <div class="intro-head">
          <h2>{IepPlanBoardText.GROUPS_TITLE}</h2>
          {#if canAddGroup(board.groups)}<IconButton label={IepPlanBoardText.ADD_GROUP} icon={Plus} variant={ButtonVariant.GHOST} size={IconButtonSize.COMPACT} onclick={() => board.addGroup()} />{/if}
        </div>
        <p>{IepPlanBoardText.GROUPS_HINT}</p>
      </div>
      {#each board.groups as group, index (group.key)}
        <IepPlanBoardGroup {board} {group} title={group.is_rest ? IepPlanBoardText.REST_NAME : `${IepPlanBoardText.GROUP_NAME} ${index}`} />
      {/each}
      {#each board.problems as problem (problem)}<p class="problem" role="alert">{problem}</p>{/each}
      {#if board.refusal}<p class="problem" role="alert">{board.refusal}</p>{/if}
      <div class="apply"><Button label={IepPlanBoardText.APPLY} disabled={!board.canApply} loading={board.working} onclick={() => void board.apply()} /></div>
      {#if board.outcome}
        <div class="outcome" role="status">
          <p>{board.outcome.applied}</p>
          {#if board.outcome.skipped.length > 0}
            <h3>{IepPlanBoardText.SKIPPED_TITLE} <Badge label={String(board.outcome.skipped.length)} tone={BadgeTone.WARNING} /></h3>
            <ul>{#each board.outcome.skipped as line (line)}<li>{line}</li>{/each}</ul>
          {/if}
        </div>
      {/if}
    </div>
  {/if}
</section>

<style lang="scss">
  .board,
  .groups {
    display: flex;
    flex-direction: column;
    gap: var(--space-4);
  }

  .bar {
    max-width: 16rem;
  }

  .intro {
    padding-top: var(--space-4);
    border-top: 1px solid var(--color-border-subtle);

    .intro-head {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: var(--space-3);
      margin-bottom: var(--space-1);
    }

    h2 {
      margin: 0;
      font-family: var(--font-heading);
      font-size: var(--text-lg);
    }

    p {
      margin: 0;
      color: var(--color-text-muted);
      font-size: var(--text-sm);
    }
  }

  .problem {
    margin: 0;
    color: var(--color-danger);
    font-size: var(--text-sm);
  }

  .apply {
    display: flex;
    justify-content: flex-end;
  }

  .outcome {
    padding: var(--space-4);
    border: 1px solid var(--color-border-subtle);
    border-radius: var(--radius-md);
    background: var(--color-surface-card);

    p,
    h3 {
      margin: 0 0 var(--space-2);
    }

    h3 {
      font-size: var(--text-sm);
    }

    ul {
      margin: 0;
      padding-left: var(--space-5);
      font-size: var(--text-sm);
    }
  }
</style>
