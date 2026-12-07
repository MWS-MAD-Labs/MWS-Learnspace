<script lang="ts">
  import { Pencil } from "@lucide/svelte";
  import ActionsMenu from "#lib/components/ui/ActionsMenu.svelte";
  import { Badge, Button, EmptyState, IconButton, ListPopover, Table } from "#lib/components/ui/index.ts";
  import { IepPlanBoardText } from "#lib/constants/copy.ts";
  import { ButtonSize, ButtonVariant, IconButtonSize } from "#lib/constants/ui.ts";
  import type { IepPlanBoardState } from "#lib/stores/iep-plan-board.svelte.ts";
  import { WEEK_STATUS_LABEL, WEEK_STATUS_TONE, earlierGoalsOnly, groupDecidable, groupStatus, namesList, savedColumns, savedFieldRows, savedGroupKey, savedGroupTitle, savedStudentsList, withoutGoals } from "#lib/utils/iep-plan-board.ts";
  import ClampedText from "./ClampedText.svelte";
  import IepPlanBoardGroup from "./IepPlanBoardGroup.svelte";

  // The goals written for the week, a row for each goal: who follows them, where their plans stand, and what can be done to a group.
  // The SE teacher edits a group here, for all its students at once; the coordinator approves a group or sends it back.
  let { board, writes, decides, permissions }: { board: IepPlanBoardState; writes: boolean; decides: boolean; permissions: readonly string[] } = $props();

  const columns = $derived(savedColumns(board.saved));
  const fields = $derived(savedFieldRows(board.saved, writes, decides));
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
  <Table columns={columns} rows={fields} rowKey={(field) => field.key} caption={IepPlanBoardText.SAVED_CAPTION} stackOnMobile={false} stickyFirst>
    {#snippet cell(field, column)}
      {@const index = board.saved.findIndex((info, at) => savedGroupKey(info, at) === column.key)}
      {@const group = board.saved[index]}
      {#if column.key === "field"}
        <strong>{field.label}</strong>
      {:else if !group}
        {IepPlanBoardText.NOTHING}
      {:else if field.kind === "students"}
        <ListPopover id="saved-{column.key}" label={String(group.students.length)} dialogLabel="{IepPlanBoardText.STUDENTS_OF_GROUP} {column.label}" groups={savedStudentsList(group, board.rows)} />
      {:else if field.kind === "status"}
        {@const status = groupStatus(group, board.rows)}
        <Badge label={WEEK_STATUS_LABEL[status]} tone={WEEK_STATUS_TONE[status]} />
      {:else if field.kind === "actions"}
        {#if writes && group.editable && group.id}
          <div class="end"><IconButton label="{IepPlanBoardText.EDIT_GROUP} {column.label}" icon={Pencil} variant={ButtonVariant.GHOST} size={IconButtonSize.COMPACT} disabled={board.editing !== null} onclick={() => board.openEdit(group)} /></div>
        {/if}
        {#if decides}
          {@const waiting = groupDecidable(group, board.rows, permissions).length}
          <div class="end">
            <ActionsMenu
              id="group-actions-{column.key}"
              label="{IepPlanBoardText.GROUP_ACTIONS}: {column.label}"
              items={[
                { label: IepPlanBoardText.APPROVE, disabled: waiting === 0 || board.acting !== null, action: () => void board.approveGroup(group, permissions) },
                { label: IepPlanBoardText.REQUEST_REVISION, disabled: waiting === 0 || board.acting !== null, action: () => board.openRevision(column.label, group, permissions) },
              ]}
            />
          </div>
        {/if}
      {:else}
        {@const goal = group.goals[field.number - 1]}
        {#if goal}
          <ClampedText text={field.kind === "goal" ? goal.goal_text : goal.strategy_support} lines={5} wide />
        {:else}
          {IepPlanBoardText.NOTHING}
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

  .end {
    display: flex;
    justify-content: flex-end;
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
