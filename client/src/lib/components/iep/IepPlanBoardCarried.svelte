<script lang="ts">
  import { ListPopover, Table } from "#lib/components/ui/index.ts";
  import { IepPlanBoardText, IepWeeklySectionText } from "#lib/constants/copy.ts";
  import type { TableColumn } from "#lib/constants/ui.ts";
  import { weekOfMonth } from "#lib/utils/iep-evidence.ts";
  import { carriedFieldRows, carriedGoals } from "#lib/utils/iep-plan-board.ts";
  import type { IepPlanBoardRow } from "#lib/validation/iep.ts";
  import ClampedText from "./ClampedText.svelte";

  // The goals of earlier weeks that are not achieved yet and go on this week: read only, they are written once and scored again each week.
  // Read like the week: what is about each goal on the left and its words on the right, each goal under the one before.
  let { rows, week }: { rows: readonly IepPlanBoardRow[]; week: string | null } = $props();

  const goals = $derived(carriedGoals(rows, week));
  const fields = $derived(carriedFieldRows(goals));
  const columns: readonly TableColumn[] = [
    { key: "field", label: IepWeeklySectionText.COL_FIELD, width: "9rem" },
    { key: "value", label: IepWeeklySectionText.GOAL_NAME },
  ];
</script>

{#if goals.length > 0}
  <div class="carried">
    <h2>{IepPlanBoardText.CARRIED_HEADING}</h2>
    <Table {columns} rows={fields} rowKey={(field) => field.key} rowClass={(field) => (field.start ? "start" : undefined)} caption={IepPlanBoardText.CARRIED_TITLE} stackOnMobile={false} stickyFirst>
      {#snippet cell(field, column)}
        {#if column.key === "field"}
          <strong>{field.label}</strong>
        {:else if field.kind === "since"}
          {IepPlanBoardText.CARRIED_WEEK} {weekOfMonth(field.goal.since)}
        {:else if field.kind === "students"}
          <ListPopover id="carried-{field.goal.key}" label={String(field.goal.students.length)} dialogLabel="{IepPlanBoardText.CARRIED_STUDENTS}: {IepPlanBoardText.CARRIED_TITLE}" groups={[{ items: field.goal.students.map((student) => ({ label: student.full_name })) }]} />
        {:else}
          <ClampedText text={field.text} lines={5} wide />
        {/if}
      {/snippet}
    </Table>
  </div>
{/if}

<style lang="scss">
  .carried {
    display: flex;
    flex-direction: column;
    gap: var(--space-2);
  }

  h2 {
    margin: 0;
    font-family: var(--font-heading);
    font-size: var(--text-lg);
  }

  // Each goal begins under a heavier line, so one goal is not read as part of another.
  :global(tr.start > td),
  :global(tr.start > th) {
    border-top: 2px solid var(--color-border);
  }
</style>
