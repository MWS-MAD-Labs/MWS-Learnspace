<script lang="ts">
  import { BadgeTone } from "#lib/constants/ui.ts";

  // A status is a soft tint, a colored dot and its name. A plain label (a duty, a kind) passes dot={false}.
  // `compact` is a small mark of the brand colour next to a name, such as the latest version.
  let { label, tone = BadgeTone.NEUTRAL, dot = true, compact = false }: { label: string; tone?: BadgeTone; dot?: boolean; compact?: boolean } = $props();
</script>

<span class="badge {tone}" class:plain={!dot} class:compact>{label}</span>

<style lang="scss">
  // A soft tint of the tone, the word in its ink, and a 6px dot. Neutral and accent keep the text dark; accent has the gold dot.
  .badge {
    --badge-soft: var(--color-surface-sunken);
    --badge-ink: var(--color-text-muted);
    --badge-dot: var(--color-text-placeholder);
    display: inline-flex;
    align-items: center;
    gap: 0.375rem;
    height: 1.375rem;
    padding: 0 var(--space-2);
    border-radius: var(--radius-sm);
    background: var(--badge-soft);
    color: var(--badge-ink);
    font-size: var(--text-xs);
    font-weight: 500;
    line-height: 1;
    white-space: nowrap;

    &::before {
      content: "";
      flex: none;
      width: 0.375rem;
      height: 0.375rem;
      border-radius: 50%;
      background: var(--badge-dot);
    }

    &.plain::before {
      display: none;
    }
  }

  .primary {
    --badge-soft: var(--color-primary-soft);
    --badge-ink: var(--color-primary);
    --badge-dot: var(--color-primary);
  }

  .info {
    --badge-soft: var(--color-info-soft);
    --badge-ink: var(--color-info);
    --badge-dot: var(--color-info);
  }

  .success {
    --badge-soft: var(--color-success-soft);
    --badge-ink: var(--color-success);
    --badge-dot: var(--color-success);
  }

  .warning {
    --badge-soft: var(--color-warning-soft);
    --badge-ink: var(--color-warning);
    --badge-dot: var(--color-warning);
  }

  .danger {
    --badge-soft: var(--color-danger-soft);
    --badge-ink: var(--color-danger);
    --badge-dot: var(--color-danger);
  }

  .accent {
    --badge-ink: var(--color-text);
    --badge-dot: var(--color-secondary);
  }

  .compact {
    height: 1.125rem;
    background: var(--color-primary-soft);
    color: var(--color-primary);
    font-weight: 600;
  }
</style>
