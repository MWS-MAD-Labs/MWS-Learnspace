<script lang="ts">
  import type { Snippet } from "svelte";
  import AttendanceStatusText from "./AttendanceStatusText.svelte";
  import AttendanceStatusPicker from "./AttendanceStatusPicker.svelte";
  import { ActionsMenu, Button, Table } from "#lib/components/ui/index.ts";
  import {
    ATTENDANCE_COLUMNS,
    AttendanceColumn,
    AttendanceStatus,
    STATUSES_NEEDING_NOTES,
  } from "#lib/constants/attendance.ts";
  import { AttendanceText, ClassText } from "#lib/constants/copy.ts";
  import { ButtonVariant } from "#lib/constants/ui.ts";
  import type { AttendanceDayState } from "#lib/stores/attendance-day.svelte.ts";
  import { isOpenRow } from "#lib/utils/attendance.ts";

  let { attendance, caption, footer }: { attendance: AttendanceDayState; caption: string; footer?: Snippet } = $props();

  const rows = $derived(attendance.view.slice.rows);
</script>

<Table
  columns={ATTENDANCE_COLUMNS}
  {rows}
  rowKey={(record) => record.student.id}
  rowClass={(record) => (isOpenRow(record) ? "needs-attendance" : undefined)}
  {caption}
  {footer}
>
  {#snippet cell(record, column, index)}
    {@const open = isOpenRow(record)}
    {@const row = attendance.draft[record.student.id]}
    {@const errors = attendance.errors[record.student.id]}
    {#if column.key === AttendanceColumn.NUMBER}
      <span class="muted">{attendance.view.slice.start + index}</span>
    {:else if column.key === AttendanceColumn.NIS}
      <span class="muted">{record.student.nis ?? ClassText.EMPTY_VALUE}</span>
    {:else if column.key === AttendanceColumn.STUDENT}
      <span class="name">{record.student.full_name}</span>
    {:else if column.key === AttendanceColumn.STATUS}
      {#if open}
        <AttendanceStatusPicker
          id="status-{record.student.id}"
          label="{AttendanceText.STATUS_LABEL}: {record.student.full_name}"
          value={row?.status ?? null}
          disabled={attendance.saving}
          onchange={(status) => attendance.setStatus(record.student.id, status)}
        />
      {:else if record.status}
        <AttendanceStatusText status={record.status} />
      {:else}
        <span class="muted">{AttendanceText.NOT_RECORDED}</span>
      {/if}
    {:else if column.key === AttendanceColumn.DETAILS}
      {#if open && row?.status && STATUSES_NEEDING_NOTES.includes(row.status)}
        <div class="details">
          {#if errors && Object.keys(errors).length > 0}
            <Button label={AttendanceText.ADD_DETAILS} variant={ButtonVariant.OUTLINE} onclick={() => attendance.openNote(record.student.id)} />
          {:else}
            {#if row.status === AttendanceStatus.LATE && row.minutes_late !== null}
              <span class="chip">{row.minutes_late} {AttendanceText.MINUTES_UNIT}</span>
            {/if}
            <Button
              label={AttendanceText.NOTE}
              ariaLabel="{AttendanceText.EDIT_NOTE}: {record.student.full_name}"
              variant={ButtonVariant.OUTLINE}
              onclick={() => attendance.openNote(record.student.id)}
            />
          {/if}
        </div>
      {:else if !open}
        <div class="details">
          {#if record.minutes_late !== null}<span class="chip">{record.minutes_late} {AttendanceText.MINUTES_UNIT}</span>{/if}
          {#if record.notes}
            <Button
              label={AttendanceText.NOTE}
              ariaLabel="{AttendanceText.VIEW_NOTE}: {record.student.full_name}"
              variant={ButtonVariant.GHOST}
              onclick={() => attendance.openDetails(record)}
            />
          {:else if record.minutes_late === null}
            <span class="muted">{ClassText.EMPTY_VALUE}</span>
          {/if}
        </div>
      {:else}
        <span class="muted">{ClassText.EMPTY_VALUE}</span>
      {/if}
    {:else if column.key === AttendanceColumn.ACTIONS}
      {#if record.submitted}
        <ActionsMenu
          id="attendance-actions-{record.student.id}"
          label="{AttendanceText.ROW_ACTIONS}: {record.student.full_name}"
          items={[
            { label: AttendanceText.DETAILS, action: () => attendance.openDetails(record) },
            ...(record.can_edit ? [{ label: AttendanceText.CORRECT, action: () => attendance.openCorrection(record) }] : []),
          ]}
        />
      {/if}
    {/if}
  {/snippet}
</Table>

<style lang="scss">
  .name {
    font-weight: 500;
  }

  .muted {
    color: var(--color-text-muted);
  }

  .details {
    display: flex;
    align-items: center;
    gap: var(--space-2);
  }

  .chip {
    font-size: var(--text-sm);
    white-space: nowrap;
  }
</style>
