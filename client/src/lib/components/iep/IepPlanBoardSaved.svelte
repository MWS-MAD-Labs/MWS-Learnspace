<script lang="ts">
  import { Badge, Button, EmptyState, ListPopover, Table } from "#lib/components/ui/index.ts";
  import { IepPlanBoardText } from "#lib/constants/copy.ts";
  import { ButtonSize, ButtonVariant } from "#lib/constants/ui.ts";
  import type { IepPlanBoardState } from "#lib/stores/iep-plan-board.svelte.ts";
  import { WEEK_STATUS_LABEL, WEEK_STATUS_TONE, groupDecidable, groupStatus, groupsForReader, namesList, SAVED_STACKED_COLUMNS, savedStackedRows, savedStudentsList, withoutGoals } from "#lib/utils/iep-plan-board.ts";
  import ClampedText from "./ClampedText.svelte";
  import IepPlanBoardCarried from "./IepPlanBoardCarried.svelte";

  // The goals written for the week, a row for each goal: who follows them, where their plans stand, and what can be done to a group.
  // The SE teacher only reads it here: a group is changed on the page of the goals; the coordinator approves a group or sends it back.
  let { board, writes, decides, permissions }: { board: IepPlanBoardState; writes: boolean; decides: boolean; permissions: readonly string[] } = $props();

  // The coordinator sees the plans that were sent; the notes of students without goals are the teacher's.
  const shown = $derived(groupsForReader(board.saved, board.rows, writes));
  const rows = $derived(savedStackedRows(shown));
  const missing = $derived(writes ? withoutGoals(board.rows) : []);
</script>

{#if shown.length === 0}
  <EmptyState title={writes ? IepPlanBoardText.NO_GOALS_WRITTEN : IepPlanBoardText.NONE_SENT} />
{:else}
  <Table columns={SAVED_STACKED_COLUMNS} {rows} rowKey={(row) => row.key} rowClass={(row) => (row.start ? "start" : undefined)} caption={IepPlanBoardText.SAVED_CAPTION} stackOnMobile={false} stickyFirst>
    {#snippet cell(row, column)}
      {#if column.key === "field"}
        <strong>{row.label}</strong>
      {:else if row.kind === "title"}
        {@const status = groupStatus(row.group, board.rows)}
        <div class="head">
          <Badge label={WEEK_STATUS_LABEL[status]} tone={WEEK_STATUS_TONE[status]} />
          {#if decides}
            {@const waiting = groupDecidable(row.group, board.rows, permissions).length}
            <span class="acts">
              <Button label={IepPlanBoardText.APPROVE} ariaLabel="{IepPlanBoardText.APPROVE}: {row.title}" variant={ButtonVariant.LINK} size={ButtonSize.COMPACT} disabled={waiting === 0 || board.acting !== null} onclick={() => void board.approveGroup(row.group, permissions)} />
              <Button label={IepPlanBoardText.REQUEST_REVISION} ariaLabel="{IepPlanBoardText.REQUEST_REVISION}: {row.title}" variant={ButtonVariant.LINK} size={ButtonSize.COMPACT} disabled={waiting === 0 || board.acting !== null} onclick={() => board.openRevision(row.title, row.group, permissions)} />
            </span>
          {/if}
        </div>
      {:else if row.kind === "students"}
        <ListPopover id="saved-{row.key}" label={String(row.group.students.length)} dialogLabel="{IepPlanBoardText.STUDENTS_OF_GROUP} {row.title}" groups={savedStudentsList(row.group, board.rows)} />
      {:else}
        {@const goal = row.group.goals[row.goal]}
        <ClampedText text={goal ? (row.kind === "goal" ? goal.goal_text : goal.strategy_support) : IepPlanBoardText.NOTHING} lines={5} wide />
      {/if}
    {/snippet}
  </Table>
{/if}
{#if missing.length > 0}
  <p class="note">{IepPlanBoardText.WITHOUT_GOALS}: <ListPopover id="without-goals" label={String(missing.length)} dialogLabel={IepPlanBoardText.WITHOUT_GOALS} groups={namesList(missing)} /></p>
{/if}
<IepPlanBoardCarried rows={board.rows} week={board.week} />

<style lang="scss">
  // Each group begins under a heavier line, so one group is not read as part of another.
  :global(tr.start > td),
  :global(tr.start > th) {
    border-top: 2px solid var(--color-border);
  }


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
