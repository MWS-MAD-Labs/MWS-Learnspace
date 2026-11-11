<script lang="ts">
  import { BadgeTone } from "#lib/constants/ui.ts";

  // A status is a colored dot and its name. A plain label (a duty, a kind) passes dot={false}.
  let { label, tone = BadgeTone.NEUTRAL, dot = true }: { label: string; tone?: BadgeTone; dot?: boolean } = $props();
</script>

<span class="badge {tone}" class:plain={!dot}>{label}</span>

<style lang="scss">
  .badge {
    --badge-dot: var(--color-text-muted);
    display: inline-flex;
    align-items: center;
    gap: var(--space-2);
    min-height: 1.25rem;
    color: var(--color-text);
    font-size: var(--text-sm);
    font-weight: 500;
    white-space: nowrap;

    &::before {
      content: "";
      flex: none;
      width: 0.5rem;
      height: 0.5rem;
      border-radius: 50%;
      background: var(--badge-dot);
    }

    &.plain::before {
      display: none;
    }
  }

  .primary {
    --badge-dot: var(--color-primary);
  }

  .info {
    --badge-dot: var(--color-info);
  }

  .success {
    --badge-dot: var(--color-success);
  }

  .warning {
    --badge-dot: var(--color-warning);
  }

  .danger {
    --badge-dot: var(--color-danger);
  }

  .accent {
    --badge-dot: var(--color-secondary);
  }
</style>
