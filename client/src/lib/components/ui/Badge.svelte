<script lang="ts">
  import { BadgeTone } from "#lib/constants/ui.ts";

  let { label, tone = BadgeTone.NEUTRAL }: { label: string; tone?: BadgeTone } = $props();
</script>

<span class="badge {tone}">{label}</span>

<style lang="scss">
  .badge {
    display: inline-flex;
    align-items: center;
    min-height: 1.25rem;
    padding: 0 var(--space-2);
    border-radius: var(--radius-sm);
    background: var(--color-accent);
    color: var(--color-text);
    font-size: var(--text-xs);
    font-weight: 600;
    white-space: nowrap;
  }

  .primary {
    background: var(--color-primary-soft);
    color: var(--color-primary);
  }

  .info {
    background: var(--color-info-soft);
    color: var(--color-info);
  }

  .success {
    background: var(--color-success-soft);
    color: var(--color-success);
  }

  .warning {
    background: var(--color-warning-soft);
    color: var(--color-warning);
  }
</style>
