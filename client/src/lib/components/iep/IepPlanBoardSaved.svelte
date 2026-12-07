<script lang="ts">
  import { Pencil } from "@lucide/svelte";
  import { Badge, Button, EmptyState, IconButton, ListPopover, Table } from "#lib/components/ui/index.ts";
  import ActionsMenu from "#lib/components/ui/ActionsMenu.svelte";
  import { IepPlanBoardText } from "#lib/constants/copy.ts";
  import { BadgeTone, ButtonSize, ButtonVariant, IconButtonSize } from "#lib/constants/ui.ts";
  import type { IepPlanBoardState } from "#lib/stores/iep-plan-board.svelte.ts";
  import { SAVED_COLUMNS, WEEK_STATUS_LABEL, WEEK_STATUS_TONE, earlierGoalsOnly, groupDecidable, groupStatus, namesList, savedGroupTitle, savedRows, savedStudentsList, withoutGoals } from "#lib/utils/iep-plan-board.ts";
  import ClampedText from "./ClampedText.svelte";
  import IepPlanBoardGroup from "./IepPlanBoardGroup.svelte";

  // The goals written for the week, a row for each goal: who follows them, where their plans stand, and what can be done to a group.
  // The SE teacher edits a group here, for all its students at once; the coordinator approves a group or sends it back.
  let { board, writes, decides, permissions }: { board: IepPlanBoardState; writes: boolean; decides: boolean; permissions: readonly string[] } = $props();

  const rows = $derived(savedRows(board.saved));
  const editingIndex = $derived(board.saved.findIndex((info) => board.editing !== null && info.id === board.editing.id));
  const missing = $derived(writes || decides ? withoutGoals(board.rows) : []);
  const earlier = $derived(earlierGoalsOnly(board.rows, board.saved));
</script>

{#if board.editing && editingIndex >= 0}
  <div class="edit">
    <IepPlanBoardGroup {board} group={board.editing.group} title={savedGroupTitle(board.saved, editingIndex)} editing />
    <div class="actions">
      <Button label={IepPlanBoardText.CANCEL_EDIT} variant={ButtonVariant.OUTLINE} size={ButtonSize.COMPACT} disabled={board.working} onclick={() => board.cancelEdit()} />
      <Button label={IepPlanBoardText.SAVE_GROUP} size={ButtonSize.COMPACT} disabled={!board.canSaveEdit} loading={board.working} onclick={() => void board.saveEdit()} />
    </div>
  </div>
{/if}
{#if board.saved.length === 0}
  <EmptyState title={IepPlanBoardText.NO_GOALS_WRITTEN} />
{:else}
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
      {:else if column.key === "status"}
        {#if row.first}
          {@const status = groupStatus(row.group, board.rows)}
          <Badge label={WEEK_STATUS_LABEL[status]} tone={WEEK_STATUS_TONE[status]} />
        {/if}
      {:else if column.key === "students"}
        {#if row.first}
          <ListPopover id="saved-{row.key}" label={String(row.group.students.length)} dialogLabel="{IepPlanBoardText.STUDENTS_OF_GROUP} {row.title}" groups={savedStudentsList(row.group, board.rows)} />
        {/if}
      {:else if row.first}
        {#if writes}
          {#if !row.group.editable}
            <span title={IepPlanBoardText.LOCKED_HINT}><Badge label={IepPlanBoardText.LOCKED} tone={BadgeTone.NEUTRAL} /></span>
          {:else if row.group.id}
            <IconButton label="{IepPlanBoardText.EDIT_GROUP} {row.title}" icon={Pencil} variant={ButtonVariant.GHOST} size={IconButtonSize.COMPACT} disabled={board.editing !== null} onclick={() => board.openEdit(row.group)} />
          {/if}
        {/if}
        {#if decides}
          {@const waiting = groupDecidable(row.group, board.rows, permissions).length}
          <ActionsMenu
            id="group-actions-{row.key}"
            label="{IepPlanBoardText.GROUP_ACTIONS}: {row.title}"
            items={[
              { label: IepPlanBoardText.APPROVE, disabled: waiting === 0 || board.acting !== null, action: () => void board.approveGroup(row.group, permissions) },
              { label: IepPlanBoardText.REQUEST_REVISION, disabled: waiting === 0 || board.acting !== null, action: () => board.openRevision(row.title, row.group, permissions) },
            ]}
          />
        {/if}
      {/if}
    {/snippet}
  </Table>
{/if}
{#if missing.length > 0}
  <p class="note">{IepPlanBoardText.WITHOUT_GOALS}: <ListPopover id="without-goals" label={String(missing.length)} dialogLabel={IepPlanBoardText.WITHOUT_GOALS} groups={namesList(missing)} /></p>
{/if}
{#if earlier.length > 0}
  <p class="note">{IepPlanBoardText.EARLIER_GOALS}: <ListPopover id="earlier-goals" label={String(earlier.length)} dialogLabel={IepPlanBoardText.EARLIER_GOALS} groups={namesList(earlier)} /></p>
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

  .note {
    display: flex;
    align-items: center;
    gap: var(--space-2);
    margin: 0;
    color: var(--color-text-muted);
    font-size: var(--text-sm);
  }

  :global(tr.editing) {
    opacity: 0.6;
  }
</style>
