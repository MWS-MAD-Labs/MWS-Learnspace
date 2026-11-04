<script lang="ts">
  import AttendanceStatusText from "./AttendanceStatusText.svelte";
  import { ActionsMenu, Checkbox, Select, Table, TextInput } from "#lib/components/ui/index.ts";
  import {
    ATTENDANCE_COLUMNS,
    ATTENDANCE_STATUS_OPTIONS,
    AttendanceColumn,
    AttendanceStatus,
    STATUSES_NEEDING_NOTES,
  } from "#lib/constants/attendance.ts";
  import { AttendanceText, ClassText } from "#lib/constants/copy.ts";
  import { LIMITS } from "#lib/constants/limits.ts";
  import { InputType } from "#lib/constants/ui.ts";
  import type { AttendanceDayState } from "#lib/stores/attendance-day.svelte.ts";
  import { isOpenRow } from "#lib/utils/attendance.ts";

  let { attendance, caption }: { attendance: AttendanceDayState; caption: string } = $props();

  const rows = $derived(attendance.view.slice.rows);
</script>

<Table
  columns={ATTENDANCE_COLUMNS}
  {rows}
  rowKey={(record) => record.student.id}
  rowClass={(record) => (isOpenRow(record) ? "needs-attendance" : undefined)}
  {caption}
>
  {#snippet header(column)}
    {#if column.key === AttendanceColumn.SELECT}
      <Checkbox
        id="attendance-select-page"
        label={AttendanceText.SELECT_ALL}
        checked={attendance.selection.pageAllSelected}
        indeterminate={attendance.selection.pageSomeSelected}
        disabled={attendance.selection.pageEligibleCount === 0}
        onchange={(checked) => attendance.selection.togglePage(checked)}
      />
    {:else}
      {column.label}
    {/if}
  {/snippet}
  {#snippet cell(record, column, index)}
    {@const open = isOpenRow(record)}
    {@const row = attendance.draft[record.student.id]}
    {@const errors = attendance.errors[record.student.id]}
    {#if column.key === AttendanceColumn.SELECT}
      {#if open}
        <Checkbox
          id="attendance-select-{record.student.id}"
          label="{AttendanceText.SELECT_STUDENT}: {record.student.full_name}"
          checked={attendance.selection.isSelected(record.student.id)}
          disabled={attendance.saving}
          onchange={(checked) => attendance.selection.toggle(record.student.id, checked)}
        />
      {:else}
        <span class="muted">{ClassText.EMPTY_VALUE}</span>
      {/if}
    {:else if column.key === AttendanceColumn.NUMBER}
      <span class="muted">{attendance.view.slice.start + index}</span>
    {:else if column.key === AttendanceColumn.NIS}
      <span class="muted">{record.student.nis ?? ClassText.EMPTY_VALUE}</span>
    {:else if column.key === AttendanceColumn.STUDENT}
      <span class="name">{record.student.full_name}</span>
    {:else if column.key === AttendanceColumn.STATUS}
      {#if open}
        <div class="field">
          <Select
            id="status-{record.student.id}"
            label="{AttendanceText.STATUS_LABEL}: {record.student.full_name}"
            options={ATTENDANCE_STATUS_OPTIONS}
            value={row?.status ?? undefined}
            placeholder={AttendanceText.STATUS_PLACEHOLDER}
            hideLabel
            disabled={attendance.saving}
            onchange={(status) => attendance.setStatus(record.student.id, status)}
          />
        </div>
      {:else if record.status}
        <AttendanceStatusText status={record.status} />
      {:else}
        <span class="muted">{AttendanceText.NOT_RECORDED}</span>
      {/if}
    {:else if column.key === AttendanceColumn.MINUTES}
      {#if open && row?.status === AttendanceStatus.LATE}
        <div class="field small-field">
          <TextInput
            id="minutes-{record.student.id}"
            label="{AttendanceText.MINUTES_LABEL}: {record.student.full_name}"
            type={InputType.NUMBER}
            min={LIMITS.MINUTES_LATE_MIN}
            max={LIMITS.MINUTES_LATE_MAX}
            hideLabel
            disabled={attendance.saving}
            value={row.minutes_late === null ? "" : String(row.minutes_late)}
            error={errors?.minutes}
            oninput={(value) => attendance.setMinutes(record.student.id, value)}
          />
        </div>
      {:else}
        <span class="muted">{record.minutes_late ?? ClassText.EMPTY_VALUE}</span>
      {/if}
    {:else if column.key === AttendanceColumn.NOTES}
      {#if open && row?.status && STATUSES_NEEDING_NOTES.includes(row.status)}
        <div class="field">
          <TextInput
            id="notes-{record.student.id}"
            label="{AttendanceText.NOTES_LABEL}: {record.student.full_name}"
            hideLabel
            showCount
            maxlength={LIMITS.ATTENDANCE_NOTES_MAX}
            disabled={attendance.saving}
            value={row.notes}
            error={errors?.notes}
            oninput={(value) => attendance.setNotes(record.student.id, value)}
          />
        </div>
      {:else}
        <span class="muted">{ClassText.EMPTY_VALUE}</span>
      {/if}
    {:else if column.key === AttendanceColumn.ACTIONS}
      <ActionsMenu
        id="attendance-actions-{record.student.id}"
        label="{AttendanceText.ROW_ACTIONS}: {record.student.full_name}"
        items={[
          { label: AttendanceText.DETAILS, action: () => attendance.openDetails(record) },
          ...(record.submitted && record.can_edit ? [{ label: AttendanceText.CORRECT, action: () => attendance.openCorrection(record) }] : []),
        ]}
      />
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

  .field {
    min-width: 10rem;
  }

  .small-field {
    min-width: 5rem;
    max-width: 6rem;
  }

</style>
