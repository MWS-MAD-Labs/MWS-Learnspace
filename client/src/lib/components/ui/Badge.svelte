<script lang="ts">
  import { BadgeTone } from "#lib/constants/ui.ts";

  // A status is a colored dot and its name. A plain label (a duty, a kind) passes dot={false}.
  // `compact` is a small mark of the brand colour next to a name, such as the latest version.
  let { label, tone = BadgeTone.NEUTRAL, dot = true, compact = false }: { label: string; tone?: BadgeTone; dot?: boolean; compact?: boolean } = $props();
</script>

<span class="badge {tone}" class:plain={!dot} class:compact>{label}</span>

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

  .compact {
    min-height: 1.125rem;
    padding: 0 var(--space-2);
    border-radius: var(--radius-sm);
    background: var(--color-primary-soft);
    color: var(--color-primary);
    font-size: var(--text-xs);
    font-weight: 600;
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
