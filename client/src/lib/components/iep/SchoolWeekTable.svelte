<script lang="ts">
  import { Pencil } from "@lucide/svelte";
  import { Badge, EmptyState, IconButton, ListPopover, Table } from "#lib/components/ui/index.ts";
  import { ClassText, SchoolWeekText } from "#lib/constants/copy.ts";
  import { BadgeTone, ButtonVariant, IconButtonSize } from "#lib/constants/ui.ts";
  import type { SchoolWeeksState } from "#lib/stores/school-weeks.svelte.ts";
  import { CLOSING_LABEL, WEEK_COLUMNS, WeekColumn, isPastWeek, weekCell, weekIsFixed, weekMonthCell, weekMonthLabel, weekNumberLabel } from "#lib/utils/iep-weeks.ts";

  // The weeks of the semester, months as groups, past weeks greyed.
  let { weeks, today }: { weeks: SchoolWeeksState; today: string } = $props();
</script>

{#if weeks.items.length === 0}
  <EmptyState title={SchoolWeekText.EMPTY} />
{:else}
  <Table columns={WEEK_COLUMNS} rows={weeks.items} rowKey={(week) => week.id} rowClass={(week) => (isPastWeek(week, today) ? "past" : undefined)} caption={SchoolWeekText.CAPTION}>
    {#snippet cell(week, column, index)}
      {#if column.key === WeekColumn.MONTH}
        {weekMonthCell(weeks.items, index)}
      {:else if column.key === WeekColumn.CLOSES}
        {#if week.closing.length === 0}
          {ClassText.EMPTY_VALUE}
        {:else if week.closing.length === 1}
          {CLOSING_LABEL[week.closing[0]!]}
        {:else}
          <ListPopover
            id="school-week-closes-{week.id}"
            label="{week.closing.length} {SchoolWeekText.CLOSES_MANY}"
            dialogLabel="{SchoolWeekText.COLUMN_CLOSES}: {weekNumberLabel(week)}, {weekMonthLabel(week)}"
            groups={[{ items: week.closing.map((kind) => ({ label: CLOSING_LABEL[kind] })) }]}
          />
        {/if}
      {:else if column.key === WeekColumn.STATUS}
        {#if week.locked}
          <Badge label={SchoolWeekText.LOCKED} tone={BadgeTone.WARNING} />
        {:else if week.started}
          <Badge label={SchoolWeekText.STARTED} tone={BadgeTone.NEUTRAL} />
        {:else if week.edited}
          <Badge label={SchoolWeekText.EDITED} tone={BadgeTone.INFO} />
        {:else}
          {ClassText.EMPTY_VALUE}
        {/if}
      {:else if column.key === WeekColumn.ACTIONS}
        <IconButton
          label="{week.locked ? SchoolWeekText.LOCKED_HINT : week.started ? SchoolWeekText.STARTED_HINT : SchoolWeekText.EDIT}: {weekNumberLabel(week)}, {weekMonthLabel(week)}"
          icon={Pencil}
          variant={ButtonVariant.GHOST}
          size={IconButtonSize.COMPACT}
          disabled={weekIsFixed(week)}
          onclick={() => weeks.openEdit(week)}
        />
      {:else}
        {weekCell(week, column.key)}
      {/if}
    {/snippet}
  </Table>
{/if}
