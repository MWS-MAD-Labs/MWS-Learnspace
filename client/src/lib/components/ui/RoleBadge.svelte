<script lang="ts">
  import { BadgeTone } from "#lib/constants/ui.ts";

  let { label, tone = BadgeTone.NEUTRAL }: { label: string; tone?: BadgeTone } = $props();
</script>

<span class="role-badge {tone}"><span>{label}</span></span>

<style lang="scss">
  .role-badge {
    --role-color: var(--color-text-muted);
    --role-soft: var(--color-accent);

    position: relative;
    isolation: isolate;
    display: inline-grid;
    min-height: 2rem;
    padding: 2px;
    place-items: center;
    border-radius: var(--radius-full);
    overflow: hidden;

    &::before {
      position: absolute;
      z-index: -2;
      width: 160%;
      aspect-ratio: 1;
      background: conic-gradient(from 0deg, transparent 0 22%, var(--role-color) 28% 52%, transparent 58% 74%, var(--role-color) 80% 100%);
      content: "";
      transition: transform 0.8s ease;
    }

    &::after {
      position: absolute;
      z-index: -1;
      inset: 2px;
      border-radius: var(--radius-full);
      background: var(--role-soft);
      content: "";
    }

    &:hover::before,
    &:focus-within::before {
      transform: rotate(180deg);
    }

    span {
      padding: 0 var(--space-4);
      color: var(--role-color);
      font-size: var(--text-xs);
      font-weight: 600;
      white-space: nowrap;
    }
  }

  .primary {
    --role-color: var(--color-primary);
    --role-soft: var(--color-primary-soft);
  }

  .info {
    --role-color: var(--color-info);
    --role-soft: var(--color-info-soft);
  }

  .success {
    --role-color: var(--color-success);
    --role-soft: var(--color-success-soft);
  }

  .warning {
    --role-color: var(--color-warning);
    --role-soft: var(--color-warning-soft);
  }

  @media (prefers-reduced-motion: reduce) {
    .role-badge::before {
      transition: none;
    }
  }
</style>
