<script lang="ts">
  import { Button, Dialog, Select, Textarea, TextInput } from "#lib/components/ui/index.ts";
  import { ATTENDANCE_STATUS_OPTIONS, AttendanceStatus } from "#lib/constants/attendance.ts";
  import { AttendanceText, ButtonLabel } from "#lib/constants/copy.ts";
  import { LIMITS } from "#lib/constants/limits.ts";
  import { ButtonVariant, InputType } from "#lib/constants/ui.ts";
  import type { AttendanceDayState } from "#lib/stores/attendance-day.svelte.ts";

  let { attendance }: { attendance: AttendanceDayState } = $props();
</script>

<Dialog id="attendance-bulk" title={AttendanceText.BULK_TITLE} open={attendance.selection.bulk !== null} onclose={() => attendance.selection.closeBulk()}>
  {#if attendance.selection.bulk}
    <p>{attendance.selection.count} {AttendanceText.SELECTED.toLocaleLowerCase()}</p>
    <Select
      id="bulk-status"
      label={AttendanceText.STATUS_LABEL}
      options={ATTENDANCE_STATUS_OPTIONS}
      value={attendance.selection.bulk.status ?? undefined}
      placeholder={AttendanceText.STATUS_PLACEHOLDER}
      onchange={(status) => attendance.selection.setBulkStatus(status)}
    />
    {#if attendance.selection.bulk.status === AttendanceStatus.LATE}
      <TextInput
        id="bulk-minutes"
        label={AttendanceText.MINUTES_LABEL}
        type={InputType.NUMBER}
        min={LIMITS.MINUTES_LATE_MIN}
        max={LIMITS.MINUTES_LATE_MAX}
        value={attendance.selection.bulk.minutes}
        error={attendance.selection.bulkErrors.minutes}
        oninput={(value) => attendance.selection.setBulkMinutes(value)}
      />
    {/if}
    {#if attendance.selection.bulk.status}
      <Textarea
        id="bulk-notes"
        label={AttendanceText.NOTES_LABEL}
        maxlength={LIMITS.ATTENDANCE_NOTES_MAX}
        value={attendance.selection.bulk.notes}
        error={attendance.selection.bulkErrors.notes}
        oninput={(value) => attendance.selection.setBulkNotes(value)}
      />
    {/if}
  {/if}
  {#snippet footer()}
    <Button label={ButtonLabel.CANCEL} variant={ButtonVariant.GHOST} onclick={() => attendance.selection.closeBulk()} />
    <Button label={AttendanceText.APPLY_STATUS} disabled={!attendance.selection.canApplyBulk} onclick={() => attendance.selection.applyBulk()} />
  {/snippet}
</Dialog>
