<script lang="ts">
  import ActionsMenu from "#lib/components/ui/ActionsMenu.svelte";
  import { Badge, EmptyState, ListPopover, Table } from "#lib/components/ui/index.ts";
  import { IepPlanBoardText } from "#lib/constants/copy.ts";
    import type { IepPlanBoardState } from "#lib/stores/iep-plan-board.svelte.ts";
  import { WEEK_STATUS_LABEL, WEEK_STATUS_TONE, groupDecidable, groupStatus, namesList, savedColumns, savedFieldRows, savedGroupKey, savedStudentsList, withoutGoals } from "#lib/utils/iep-plan-board.ts";
  import ClampedText from "./ClampedText.svelte";
  import IepPlanBoardCarried from "./IepPlanBoardCarried.svelte";

  // The goals written for the week, a row for each goal: who follows them, where their plans stand, and what can be done to a group.
  // The SE teacher only reads it here: a group is changed on the page of the goals; the coordinator approves a group or sends it back.
  let { board, writes, decides, permissions }: { board: IepPlanBoardState; writes: boolean; decides: boolean; permissions: readonly string[] } = $props();

  const columns = $derived(savedColumns(board.saved));
  const fields = $derived(savedFieldRows(board.saved, false, decides));
  const missing = $derived(writes || decides ? withoutGoals(board.rows) : []);
</script>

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
<IepPlanBoardCarried rows={board.rows} week={board.week} />

<style lang="scss">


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

</style>
