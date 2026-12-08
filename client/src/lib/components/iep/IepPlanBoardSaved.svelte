<script lang="ts">
  import { Badge, Button, EmptyState, ListPopover, Table } from "#lib/components/ui/index.ts";
  import { IepPlanBoardText } from "#lib/constants/copy.ts";
  import { ButtonSize, ButtonVariant } from "#lib/constants/ui.ts";
  import type { IepPlanBoardState } from "#lib/stores/iep-plan-board.svelte.ts";
  import { WEEK_STATUS_LABEL, WEEK_STATUS_TONE, groupDecidable, groupStatus, groupsForReader, namesList, savedColumns, savedFieldRows, savedGroupKey, savedStudentsList, withoutGoals } from "#lib/utils/iep-plan-board.ts";
  import ClampedText from "./ClampedText.svelte";
  import IepPlanBoardCarried from "./IepPlanBoardCarried.svelte";

  // The goals written for the week, a row for each goal: who follows them, where their plans stand, and what can be done to a group.
  // The SE teacher only reads it here: a group is changed on the page of the goals; the coordinator approves a group or sends it back.
  let { board, writes, decides, permissions }: { board: IepPlanBoardState; writes: boolean; decides: boolean; permissions: readonly string[] } = $props();

  // The coordinator sees the plans that were sent; the notes of students without goals are the teacher's.
  const shown = $derived(groupsForReader(board.saved, board.rows, writes));
  const columns = $derived(savedColumns(shown));
  const fields = $derived(savedFieldRows(shown));
  const missing = $derived(writes ? withoutGoals(board.rows) : []);
</script>

{#if shown.length === 0}
  <EmptyState title={writes ? IepPlanBoardText.NO_GOALS_WRITTEN : IepPlanBoardText.NONE_SENT} />
{:else}
  <Table columns={columns} rows={fields} rowKey={(field) => field.key} caption={IepPlanBoardText.SAVED_CAPTION} stackOnMobile={false} stickyFirst>
    {#snippet header(column)}
      {@const group = shown.find((info, at) => savedGroupKey(info, at) === column.key)}
      {#if group && decides}
        {@const waiting = groupDecidable(group, board.rows, permissions).length}
        <div class="head">
          <span>{column.label}</span>
          <span class="acts">
            <Button label={IepPlanBoardText.APPROVE} ariaLabel="{IepPlanBoardText.APPROVE}: {column.label}" variant={ButtonVariant.LINK} size={ButtonSize.COMPACT} disabled={waiting === 0 || board.acting !== null} onclick={() => void board.approveGroup(group, permissions)} />
            <Button label={IepPlanBoardText.REQUEST_REVISION} ariaLabel="{IepPlanBoardText.REQUEST_REVISION}: {column.label}" variant={ButtonVariant.LINK} size={ButtonSize.COMPACT} disabled={waiting === 0 || board.acting !== null} onclick={() => board.openRevision(column.label, group, permissions)} />
          </span>
        </div>
      {:else}
        {column.label}
      {/if}
    {/snippet}
    {#snippet cell(field, column)}
      {@const index = shown.findIndex((info, at) => savedGroupKey(info, at) === column.key)}
      {@const group = shown[index]}
      {#if column.key === "field"}
        <strong>{field.label}</strong>
      {:else if !group}
        {IepPlanBoardText.NOTHING}
      {:else if field.kind === "students"}
        <ListPopover id="saved-{column.key}" label={String(group.students.length)} dialogLabel="{IepPlanBoardText.STUDENTS_OF_GROUP} {column.label}" groups={savedStudentsList(group, board.rows)} />
      {:else if field.kind === "status"}
        {@const status = groupStatus(group, board.rows)}
        <Badge label={WEEK_STATUS_LABEL[status]} tone={WEEK_STATUS_TONE[status]} />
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


  .head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-3);
  }

  .acts {
    display: flex;
    align-items: center;
    justify-content: flex-end;
    gap: var(--space-3);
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
