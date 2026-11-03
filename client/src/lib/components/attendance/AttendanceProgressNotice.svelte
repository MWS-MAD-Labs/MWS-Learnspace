<script lang="ts">
  import type { AttendanceProgress } from "#lib/utils/attendance-progress.ts";

  let { progress }: { progress: AttendanceProgress } = $props();
</script>

<section class="notice {progress.tone}" role="status" aria-live="polite">
  <strong>{progress.title}</strong>
  <p>{progress.message}</p>
</section>

<style lang="scss">
  .notice {
    padding: var(--space-3) var(--space-4);
    border: 1px solid var(--color-border-subtle);
    border-left-width: 3px;
    border-radius: var(--radius-md);
    background: var(--color-surface-card);
    font-size: var(--text-sm);

    &.warning {
      border-left-color: var(--color-warning);
    }

    &.info {
      border-left-color: var(--color-info);
    }

    &.success {
      border-left-color: var(--color-success);
    }

    &.danger {
      border-left-color: var(--color-danger);
    }
  }

  p {
    margin-top: var(--space-1);
    color: var(--color-text-muted);
  }
</style>
