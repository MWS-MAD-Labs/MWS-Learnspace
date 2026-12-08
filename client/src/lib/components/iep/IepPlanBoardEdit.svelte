<script lang="ts">
  import { Button } from "#lib/components/ui/index.ts";
  import { IepPlanBoardText } from "#lib/constants/copy.ts";
  import { ButtonSize, ButtonVariant } from "#lib/constants/ui.ts";
  import type { IepPlanBoardState } from "#lib/stores/iep-plan-board.svelte.ts";
  import { savedGroupTitle } from "#lib/utils/iep-plan-board.ts";
  import IepPlanBoardGroup from "./IepPlanBoardGroup.svelte";

  // A group already written, in the form it was written in: its goals change for all its students at once.
  let { board }: { board: IepPlanBoardState } = $props();
  const index = $derived(board.saved.findIndex((info) => board.editing !== null && info.id === board.editing.id));
</script>

{#if board.editing && index >= 0}
  <div class="edit">
    <IepPlanBoardGroup {board} group={board.editing.group} title={savedGroupTitle(board.saved, index)} editing />
    <div class="actions">
      <Button label={IepPlanBoardText.CANCEL_EDIT} variant={ButtonVariant.OUTLINE} size={ButtonSize.COMPACT} disabled={board.working} onclick={() => board.cancelEdit()} />
      <Button label={IepPlanBoardText.SAVE_GROUP} size={ButtonSize.COMPACT} disabled={!board.canSaveEdit} loading={board.working} onclick={() => void board.saveEdit()} />
    </div>
  </div>
{/if}

<style lang="scss">
  .edit {
    display: flex;
    flex-direction: column;
    gap: var(--space-4);
  }

  .actions {
    display: flex;
    justify-content: flex-end;
    gap: var(--space-2);
  }
</style>
