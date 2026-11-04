<script lang="ts">
  import { ATTENDANCE_STATUS_LABEL, ATTENDANCE_STATUS_TONE, AttendanceStatus } from "#lib/constants/attendance.ts";

  type Props = { id: string; label: string; value: AttendanceStatus | null; disabled?: boolean; onchange: (status: AttendanceStatus) => void };

  let { id, label, value, disabled = false, onchange }: Props = $props();
</script>

<div class="picker" role="group" aria-label={label} {id}>
  {#each Object.values(AttendanceStatus) as status (status)}
    <button
      type="button"
      class="option {ATTENDANCE_STATUS_TONE[status]}"
      class:active={value === status}
      aria-pressed={value === status}
      aria-label={ATTENDANCE_STATUS_LABEL[status]}
      title={ATTENDANCE_STATUS_LABEL[status]}
      {disabled}
      onclick={() => onchange(status)}
    >
      {ATTENDANCE_STATUS_LABEL[status].charAt(0)}
    </button>
  {/each}
</div>

<style lang="scss">
  .picker {
    display: inline-flex;
    gap: var(--space-1);
  }

  .option {
    width: 2.25rem;
    height: 2.25rem;
    border: 1px solid var(--color-border);
    border-radius: var(--radius-md);
    background: var(--color-surface-card);
    color: var(--color-text-muted);
    font: inherit;
    font-size: var(--text-sm);
    font-weight: 600;
    cursor: pointer;

    &:disabled {
      cursor: not-allowed;
      opacity: 0.5;
    }

    &.active {
      color: var(--color-text-inverse);
    }

    &.active.success {
      border-color: var(--color-success);
      background: var(--color-success);
    }

    &.active.warning {
      border-color: var(--color-warning);
      background: var(--color-warning);
    }

    &.active.danger {
      border-color: var(--color-danger);
      background: var(--color-danger);
    }

    &.active.info {
      border-color: var(--color-info);
      background: var(--color-info);
    }

    &.active.primary {
      border-color: var(--color-primary);
      background: var(--color-primary);
    }
  }
</style>
