<script lang="ts">
  import { Pencil } from "@lucide/svelte";
  import { Badge, Button, IconButton, ListPopover, Table } from "#lib/components/ui/index.ts";
  import { IepPlanBoardText } from "#lib/constants/copy.ts";
  import { BadgeTone, ButtonSize, ButtonVariant, IconButtonSize } from "#lib/constants/ui.ts";
  import type { IepPlanBoardState } from "#lib/stores/iep-plan-board.svelte.ts";
  import { SAVED_COLUMNS, savedGroupTitle, savedRows, savedStudentsList } from "#lib/utils/iep-plan-board.ts";
  import ClampedText from "./ClampedText.svelte";
  import IepPlanBoardGroup from "./IepPlanBoardGroup.svelte";

  // The goals already written for the week, a row for each goal; a group is edited here, for all its students at once.
  let { board }: { board: IepPlanBoardState } = $props();

  const rows = $derived(savedRows(board.saved));
  const editingIndex = $derived(board.saved.findIndex((info) => board.editing !== null && info.id === board.editing.id));
</script>

{#if board.saved.length > 0}
  <div class="saved">
    <div class="intro">
      <h2>{IepPlanBoardText.SAVED_TITLE}</h2>
      <p>{IepPlanBoardText.SAVED_HINT}</p>
    </div>
    {#if board.editing && editingIndex >= 0}
      <div class="edit">
        <IepPlanBoardGroup {board} group={board.editing.group} title={savedGroupTitle(board.saved, editingIndex)} editing />
        <div class="actions">
          <Button label={IepPlanBoardText.CANCEL_EDIT} variant={ButtonVariant.OUTLINE} size={ButtonSize.COMPACT} disabled={board.working} onclick={() => board.cancelEdit()} />
          <Button label={IepPlanBoardText.SAVE_GROUP} size={ButtonSize.COMPACT} disabled={!board.canSaveEdit} loading={board.working} onclick={() => void board.saveEdit()} />
        </div>
      </div>
    {/if}
    <Table columns={SAVED_COLUMNS} {rows} rowKey={(row) => row.key} caption={IepPlanBoardText.SAVED_CAPTION} rowClass={(row) => (board.editing && row.group.id === board.editing.id ? "editing" : undefined)}>
      {#snippet cell(row, column)}
        {#if column.key === "group"}
          {#if row.first}{row.title}{/if}
        {:else if column.key === "number"}
          {row.number}
        {:else if column.key === "goal"}
          <ClampedText text={row.goal.goal_text} lines={2} />
        {:else if column.key === "strategy"}
          <ClampedText text={row.goal.strategy_support} lines={2} />
        {:else if column.key === "students"}
          {#if row.first}
            <ListPopover id="saved-{row.key}" label={String(row.group.students.length)} dialogLabel="{IepPlanBoardText.STUDENTS_OF_GROUP} {row.title}" groups={savedStudentsList(row.group)} />
          {/if}
        {:else if row.first}
          {#if !row.group.editable}
            <span title={IepPlanBoardText.LOCKED_HINT}><Badge label={IepPlanBoardText.LOCKED} tone={BadgeTone.NEUTRAL} /></span>
          {:else if row.group.id}
            <IconButton label="{IepPlanBoardText.EDIT_GROUP} {row.title}" icon={Pencil} variant={ButtonVariant.GHOST} size={IconButtonSize.COMPACT} disabled={board.editing !== null} onclick={() => board.openEdit(row.group)} />
          {/if}
        {/if}
      {/snippet}
    </Table>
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

  .actions {
    display: flex;
    justify-content: flex-end;
    gap: var(--space-2);
  }

  .saved :global(tr.editing) {
    background: var(--color-surface-subtle, transparent);
    opacity: 0.6;
  }
</style>
