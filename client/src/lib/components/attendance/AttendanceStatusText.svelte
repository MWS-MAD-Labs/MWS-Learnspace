<script lang="ts">
  import { ATTENDANCE_STATUS_LABEL, ATTENDANCE_STATUS_TONE, type AttendanceStatus } from "#lib/constants/attendance.ts";

  // A status as coloured text, with no chip.
  let { status }: { status: AttendanceStatus } = $props();
</script>

<span class="status {ATTENDANCE_STATUS_TONE[status]}">{ATTENDANCE_STATUS_LABEL[status]}</span>

<style lang="scss">
  .status {
    font-weight: 600;
    white-space: nowrap;

    &.success {
      color: var(--color-success);
    }

    &.warning {
      color: var(--color-warning);
    }

    &.danger {
      color: var(--color-danger);
    }

    &.info {
      color: var(--color-info);
    }

    &.primary {
      color: var(--color-primary);
    }
  }
</style>
