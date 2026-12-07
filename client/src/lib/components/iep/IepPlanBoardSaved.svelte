<script lang="ts">
  import { Pencil } from "@lucide/svelte";
  import { Badge, Button, IconButton, ListPopover } from "#lib/components/ui/index.ts";
  import { IepFormText, IepPlanBoardText } from "#lib/constants/copy.ts";
  import { BadgeTone, ButtonSize, ButtonVariant, IconButtonSize } from "#lib/constants/ui.ts";
  import type { IepPlanBoardState } from "#lib/stores/iep-plan-board.svelte.ts";
  import { savedGroupTitle, savedStudentsList } from "#lib/utils/iep-plan-board.ts";
  import ClampedText from "./ClampedText.svelte";
  import IepPlanBoardGroup from "./IepPlanBoardGroup.svelte";

  // The goals already written for the week, a card for each group; a group is edited here, for all its students at once.
  let { board }: { board: IepPlanBoardState } = $props();
</script>

{#if board.saved.length > 0}
  <div class="saved">
    <div class="intro">
      <h2>{IepPlanBoardText.SAVED_TITLE}</h2>
      <p>{IepPlanBoardText.SAVED_HINT}</p>
    </div>
    {#each board.saved as info, index (info.id ?? `legacy-${index}`)}
      {@const title = savedGroupTitle(board.saved, index)}
      {#if board.editing && board.editing.id === info.id}
        <div class="edit">
          <IepPlanBoardGroup {board} group={board.editing.group} {title} editing />
          <div class="actions">
            <Button label={IepPlanBoardText.CANCEL_EDIT} variant={ButtonVariant.OUTLINE} size={ButtonSize.COMPACT} disabled={board.working} onclick={() => board.cancelEdit()} />
            <Button label={IepPlanBoardText.SAVE_GROUP} size={ButtonSize.COMPACT} disabled={!board.canSaveEdit} loading={board.working} onclick={() => void board.saveEdit()} />
          </div>
        </div>
      {:else}
        <section class="card" aria-label={title}>
          <header>
            <h3>{title}</h3>
            <div class="tools">
              <ListPopover id="saved-{index}" label={String(info.students.length)} dialogLabel="{IepPlanBoardText.STUDENTS_OF_GROUP} {title}" groups={savedStudentsList(info)} />
              {#if info.editable && info.id}
                <IconButton label="{IepPlanBoardText.EDIT_GROUP} {title}" icon={Pencil} variant={ButtonVariant.GHOST} size={IconButtonSize.COMPACT} onclick={() => board.openEdit(info)} />
              {:else if !info.editable}
                <span title={IepPlanBoardText.LOCKED_HINT}><Badge label={IepPlanBoardText.LOCKED} tone={BadgeTone.NEUTRAL} /></span>
              {/if}
            </div>
          </header>
          {#each info.goals as goal, goalIndex (goalIndex)}
            <div class="goal">
              <h4>{IepFormText.GOAL_LABEL} {goalIndex + 1}</h4>
              <ClampedText text={goal.goal_text} lines={3} />
              <h5>{IepFormText.STRATEGY_LABEL}</h5>
              <ClampedText text={goal.strategy_support} lines={3} />
            </div>
          {/each}
        </section>
      {/if}
    {/each}
  </div>
{/if}

<style lang="scss">
  .saved,
  .edit {
    display: flex;
    flex-direction: column;
    gap: var(--space-4);
  }

  .intro h2 {
    margin: 0;
    font-family: var(--font-heading);
    font-size: var(--text-lg);
  }

  .intro p {
    margin: var(--space-1) 0 0;
    color: var(--color-text-muted);
    font-size: var(--text-sm);
  }

  .card {
    display: flex;
    flex-direction: column;
    gap: var(--space-3);
    padding: var(--space-4);
    border: 1px solid var(--color-border-subtle);
    border-radius: var(--radius-md);
    background: var(--color-surface-card);
  }

  header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-3);
  }

  .tools {
    display: flex;
    align-items: center;
    gap: var(--space-2);
  }

  h3 {
    margin: 0;
    color: var(--color-primary);
    font-family: var(--font-heading);
    font-size: var(--text-md);
  }

  h4,
  h5 {
    margin: 0;
    font-size: var(--text-sm);
    font-weight: 600;
  }

  h5 {
    color: var(--color-text-muted);
  }

  .goal {
    display: flex;
    flex-direction: column;
    gap: var(--space-2);
    padding-top: var(--space-3);
    border-top: 1px solid var(--color-border-subtle);
  }

  .actions {
    display: flex;
    justify-content: flex-end;
    gap: var(--space-2);
  }
</style>
