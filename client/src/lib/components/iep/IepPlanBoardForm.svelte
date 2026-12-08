<script lang="ts">
  import { Plus, RotateCcw } from "@lucide/svelte";
  import { Badge, Button, IconButton, SegmentedControl } from "#lib/components/ui/index.ts";
  import { IepPlanBoardText } from "#lib/constants/copy.ts";
  import { IepBoardMode } from "#lib/constants/iep.ts";
  import { BadgeTone, ButtonVariant, IconButtonSize } from "#lib/constants/ui.ts";
  import type { IepPlanBoardState } from "#lib/stores/iep-plan-board.svelte.ts";
  import { canAddGroup } from "#lib/utils/iep-plan-board.ts";
  import IepPlanBoardGroup from "./IepPlanBoardGroup.svelte";

  // The goals of the week written once for everyone, or for groups of students, and applied to their plans.
  let { board }: { board: IepPlanBoardState } = $props();
  const modes = [
    { value: IepBoardMode.EVERYONE, label: IepPlanBoardText.MODE_EVERYONE },
    { value: IepBoardMode.GROUPS, label: IepPlanBoardText.MODE_GROUPS },
  ];
  // Only the form of the side chosen is shown; what is written on the other side is kept.
  const shown = $derived(board.groups.filter((group) => group.is_rest === (board.mode === IepBoardMode.EVERYONE)));
</script>

<div class="form">
  <div class="controls">
    <SegmentedControl id="iep-board-mode" legend={IepPlanBoardText.MODE_LEGEND} options={modes} value={board.mode} onchange={(value) => board.setMode(value)} />
    <div class="tools">
      {#if board.hasEntries}<IconButton label={IepPlanBoardText.RESET} icon={RotateCcw} variant={ButtonVariant.GHOST} size={IconButtonSize.COMPACT} disabled={board.working} onclick={() => void board.reset()} />{/if}
      {#if board.mode === IepBoardMode.GROUPS && canAddGroup(board.groups)}
        <IconButton label={IepPlanBoardText.ADD_GROUP} icon={Plus} variant={ButtonVariant.GHOST} size={IconButtonSize.COMPACT} onclick={() => board.addGroup()} />
      {/if}
    </div>
  </div>
  {#each shown as group, index (group.key)}
    <IepPlanBoardGroup {board} {group} title={group.is_rest ? IepPlanBoardText.REST_NAME : `${IepPlanBoardText.GROUP_NAME} ${index + 1}`} />
  {/each}
  <div class="apply">
    <Button label={IepPlanBoardText.APPLY} disabled={!board.canApply} loading={board.working} onclick={() => void board.apply()} />
  </div>
  {#if board.refusal}<p class="problem" role="alert">{board.refusal}</p>{/if}
  {#if !board.canApply && !board.working}
    <!-- One reason at a time, the first that stands in the way. -->
    {#if board.blockers[0]}<p class="blocker" role="status">{board.blockers[0]}</p>{/if}
  {/if}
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

<style lang="scss">
  .form {
    display: flex;
    flex-direction: column;
    gap: var(--space-4);
  }

  .blocker {
    margin: 0;
    text-align: right;
    color: var(--color-text-muted);
    font-size: var(--text-sm);
  }

  .problem {
    margin: 0;
    color: var(--color-danger);
    font-size: var(--text-sm);
  }

  .controls {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-3);
  }

  .tools {
    display: flex;
    align-items: center;
    gap: var(--space-2);
  }

  .apply {
    display: flex;
    justify-content: flex-end;
    gap: var(--space-2);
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
