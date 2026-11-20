<script lang="ts">
  import { Pencil } from "@lucide/svelte";
  import { Badge, IconButton, LongText, Table } from "#lib/components/ui/index.ts";
  import { CheckInText, ClassText, InterventionDetailText } from "#lib/constants/copy.ts";
  import { CheckInColumn } from "#lib/constants/mtss.ts";
  import { BadgeTone, type TableColumn } from "#lib/constants/ui.ts";
  import { SKIP_REASON_LABEL, WEEKLY_FOCUS_LABEL, checkInValueLabel } from "#lib/utils/mtss-check-in.ts";
  import { shortDateLabel } from "#lib/utils/school-date.ts";
  import type { MtssCheckIn, MtssIntervention } from "#lib/validation/mtss.ts";

  let { intervention, checkIns, onedit }: { intervention: MtssIntervention; checkIns: readonly MtssCheckIn[]; onedit: (checkIn: MtssCheckIn) => void } = $props();

  const columns = $derived<readonly TableColumn[]>([
    { key: CheckInColumn.DATE, label: CheckInText.COLUMN_DATE },
    { key: CheckInColumn.RESULT, label: CheckInText.COLUMN_RESULT },
    { key: CheckInColumn.VALUE, label: CheckInText.COLUMN_VALUE },
    { key: CheckInColumn.REASON, label: CheckInText.COLUMN_REASON },
    { key: CheckInColumn.FOCUS, label: CheckInText.COLUMN_FOCUS },
    { key: CheckInColumn.NOTE, label: CheckInText.COLUMN_NOTE },
    { key: CheckInColumn.AUTHOR, label: CheckInText.COLUMN_AUTHOR },
    ...(checkIns.some((checkIn) => checkIn.can_edit) ? [{ key: CheckInColumn.ACTIONS, label: CheckInText.COLUMN_ACTIONS, accessibleLabel: CheckInText.COLUMN_ACTIONS }] : []),
  ]);
</script>

{#if checkIns.length === 0}
  <p class="muted">{InterventionDetailText.HISTORY_NONE}</p>
{:else}
  <Table {columns} rows={checkIns} rowKey={(checkIn) => checkIn.id} caption={InterventionDetailText.HISTORY_CAPTION}>
    {#snippet cell(checkIn, column)}
      {#if column.key === CheckInColumn.DATE}
        {shortDateLabel(checkIn.date)}
      {:else if column.key === CheckInColumn.RESULT}
        <Badge label={checkIn.performed ? CheckInText.RESULT_DONE : CheckInText.RESULT_SKIPPED} tone={checkIn.performed ? BadgeTone.SUCCESS : BadgeTone.NEUTRAL} />
      {:else if column.key === CheckInColumn.VALUE}
        {checkInValueLabel(checkIn, intervention) || ClassText.EMPTY_VALUE}
      {:else if column.key === CheckInColumn.REASON}
        {checkIn.skip_reason ? SKIP_REASON_LABEL[checkIn.skip_reason] : ClassText.EMPTY_VALUE}
      {:else if column.key === CheckInColumn.FOCUS}
        {checkIn.weekly_focus ? WEEKLY_FOCUS_LABEL[checkIn.weekly_focus] : ClassText.EMPTY_VALUE}
      {:else if column.key === CheckInColumn.NOTE}
        {#if checkIn.note}<LongText text={checkIn.note} />{:else}{ClassText.EMPTY_VALUE}{/if}
      {:else if column.key === CheckInColumn.AUTHOR}
        {checkIn.author.name}
      {:else if checkIn.can_edit}
        <IconButton label="{CheckInText.EDIT} {shortDateLabel(checkIn.date)}" icon={Pencil} onclick={() => onedit(checkIn)} />
      {/if}
    {/snippet}
  </Table>
{/if}

<style lang="scss">
  .muted {
    margin: 0;
    color: var(--color-text-muted);
    font-size: var(--text-sm);
  }
</style>
