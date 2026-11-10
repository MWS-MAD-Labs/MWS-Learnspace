<script lang="ts">
  type Props = { value: number | null; max: number | null; label: string };

  let { value, max, label }: Props = $props();

  const RADIUS = 40;
  const CIRCUMFERENCE = 2 * Math.PI * RADIUS;
  const share = $derived(value === null || !max ? 0 : Math.min(1, value / max));
  const known = $derived(value !== null && !!max);
</script>

<div class="ring" role="img" aria-label={label}>
  <svg viewBox="0 0 100 100" aria-hidden="true">
    <circle class="track" cx="50" cy="50" r={RADIUS} />
    <circle class="bar" cx="50" cy="50" r={RADIUS} stroke-dasharray={CIRCUMFERENCE} stroke-dashoffset={CIRCUMFERENCE * (1 - share)} />
  </svg>
  <span class="value">{known ? `${Math.round(share * 100)}%` : "-"}</span>
</div>

<style lang="scss">
  .ring {
    position: relative;
    width: 6rem;
    height: 6rem;
    flex: none;
  }

  svg {
    width: 100%;
    height: 100%;
    transform: rotate(-90deg);
  }

  circle {
    fill: none;
    stroke-width: 9;
  }

  .track {
    stroke: var(--color-border-subtle);
  }

  .bar {
    stroke: var(--color-primary);
    stroke-linecap: round;
  }

  .value {
    position: absolute;
    inset: 0;
    display: flex;
    align-items: center;
    justify-content: center;
    font-size: var(--text-md);
    font-weight: 600;
  }
</style>
