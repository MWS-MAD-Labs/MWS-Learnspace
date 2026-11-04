<script lang="ts">
  import { BadgeTone } from "#lib/constants/ui.ts";

  let { label, tone = BadgeTone.NEUTRAL }: { label: string; tone?: BadgeTone } = $props();
</script>

<span class="role-badge {tone}"><span class="dot" aria-hidden="true"></span><span class="label">{label}</span></span>

<style lang="scss">
  // A flat pill: a thin border, a soft tint, a dot in the colour of the role. Nothing moves.
  .role-badge {
    --role-color: var(--color-text-muted);
    --role-soft: var(--color-accent);
    --role-text: var(--color-text);

    display: inline-flex;
    align-items: center;
    gap: var(--space-2);
    min-height: 1.75rem;
    padding: 0 var(--space-3);
    border: 1px solid color-mix(in srgb, var(--role-color) 30%, var(--color-surface-card));
    border-radius: var(--radius-full);
    background: var(--role-soft);
    color: var(--role-text);
    font-size: var(--text-xs);
    font-weight: 600;
    white-space: nowrap;
  }

  .dot {
    width: 0.5rem;
    height: 0.5rem;
    flex: none;
    border-radius: var(--radius-full);
    background: var(--role-color);
  }

  .primary {
    --role-color: var(--color-primary);
    --role-soft: var(--color-primary-soft);
    --role-text: var(--color-primary);
  }

  .info {
    --role-color: var(--color-info);
    --role-soft: var(--color-info-soft);
    --role-text: var(--color-info);
  }

  .success {
    --role-color: var(--color-success);
    --role-soft: var(--color-success-soft);
    --role-text: var(--color-success);
  }

  .warning {
    --role-color: var(--color-warning);
    --role-soft: var(--color-warning-soft);
    --role-text: var(--color-warning);
  }
</style>
