<script lang="ts">
  import { Button, Dialog, Textarea, TextInput } from "#lib/components/ui/index.ts";
  import { AttendanceStatus } from "#lib/constants/attendance.ts";
  import { AttendanceText } from "#lib/constants/copy.ts";
  import { LIMITS } from "#lib/constants/limits.ts";
  import { InputType } from "#lib/constants/ui.ts";
  import type { AttendanceDayState } from "#lib/stores/attendance-day.svelte.ts";
  import AttendanceStatusText from "./AttendanceStatusText.svelte";

  let { attendance }: { attendance: AttendanceDayState } = $props();

  const record = $derived(attendance.day?.records.find((item) => item.student.id === attendance.noteFor));
  const row = $derived(record ? attendance.draft[record.student.id] : undefined);
  const errors = $derived(record ? attendance.errors[record.student.id] : undefined);
  const invalid = $derived(errors !== undefined && Object.keys(errors).length > 0);
</script>

<Dialog id="attendance-note" title={AttendanceText.NOTE_TITLE} open={attendance.noteFor !== null} onclose={() => attendance.closeNote()}>
  {#if record && row}
    <header class="identity">
      <strong>{record.student.full_name}</strong>
      {#if row.status}<AttendanceStatusText status={row.status} />{/if}
    </header>
    {#if row.status === AttendanceStatus.LATE}
      <TextInput
        id="note-minutes"
        label={AttendanceText.MINUTES_LABEL}
        type={InputType.NUMBER}
        min={LIMITS.MINUTES_LATE_MIN}
        max={LIMITS.MINUTES_LATE_MAX}
        value={row.minutes_late === null ? "" : String(row.minutes_late)}
        error={errors?.minutes}
        oninput={(value) => attendance.setMinutes(record.student.id, value)}
      />
    {/if}
    <Textarea
      id="note-notes"
      label={AttendanceText.NOTES_LABEL}
      maxlength={LIMITS.ATTENDANCE_NOTES_MAX}
      value={row.notes}
      error={errors?.notes}
      oninput={(value) => attendance.setNotes(record.student.id, value)}
    />
  {/if}
  {#snippet footer()}
    <Button label={AttendanceText.DONE} disabled={invalid} onclick={() => attendance.closeNote()} />
  {/snippet}
</Dialog>

<style lang="scss">
  .identity {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    justify-content: space-between;
    gap: var(--space-3);
    overflow-wrap: anywhere;
  }
</style>
