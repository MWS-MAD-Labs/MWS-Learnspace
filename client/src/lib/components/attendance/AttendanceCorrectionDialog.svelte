<script lang="ts">
  import { Button, Dialog, Select, Textarea, TextInput } from "#lib/components/ui/index.ts";
  import { ATTENDANCE_STATUS_OPTIONS, AttendanceStatus } from "#lib/constants/attendance.ts";
  import { AttendanceText, ButtonLabel } from "#lib/constants/copy.ts";
  import { LIMITS } from "#lib/constants/limits.ts";
  import { ButtonVariant, InputType } from "#lib/constants/ui.ts";
  import type { AttendanceDayState } from "#lib/stores/attendance-day.svelte.ts";

  let { attendance }: { attendance: AttendanceDayState } = $props();
</script>

<Dialog id="attendance-correction" title={AttendanceText.CORRECT_TITLE} open={attendance.correction !== null} onclose={() => attendance.closeCorrection()}>
  {#if attendance.correction}
    {@const correction = attendance.correction}
    <p class="student">{correction.record.student.full_name}</p>
    <Select
      id="correction-status"
      label={AttendanceText.STATUS_LABEL}
      options={ATTENDANCE_STATUS_OPTIONS}
      value={correction.row.status ?? undefined}
      placeholder={AttendanceText.STATUS_PLACEHOLDER}
      onchange={(status) => attendance.setCorrectionStatus(status)}
    />
    {#if correction.row.status === AttendanceStatus.LATE}
      <TextInput
        id="correction-minutes"
        label={AttendanceText.MINUTES_LABEL}
        type={InputType.NUMBER}
        min={LIMITS.MINUTES_LATE_MIN}
        max={LIMITS.MINUTES_LATE_MAX}
        value={correction.row.minutes_late === null ? "" : String(correction.row.minutes_late)}
        error={attendance.correctionErrors.minutes}
        oninput={(value) => attendance.setCorrectionMinutes(value)}
      />
    {/if}
    <Textarea
      id="correction-notes"
      label={AttendanceText.NOTES_LABEL}
      maxlength={LIMITS.ATTENDANCE_NOTES_MAX}
      value={correction.row.notes}
      error={attendance.correctionErrors.notes}
      oninput={(value) => attendance.setCorrectionNotes(value)}
    />
    <Textarea
      id="correction-reason"
      label={AttendanceText.REASON_LABEL}
      maxlength={LIMITS.CORRECTION_REASON_MAX}
      value={correction.reason}
      error={attendance.correctionReasonError ?? undefined}
      oninput={(value) => attendance.setCorrectionReason(value)}
    />
  {/if}
  {#snippet footer()}
    <Button label={ButtonLabel.CANCEL} variant={ButtonVariant.GHOST} onclick={() => attendance.closeCorrection()} />
    <Button
      label={AttendanceText.SAVE_CORRECTION}
      loading={attendance.saving}
      disabled={!attendance.canSaveCorrection}
      onclick={() => attendance.saveCorrection()}
    />
  {/snippet}
</Dialog>

<style lang="scss">
  .student {
    font-weight: 600;
  }
</style>
