<script lang="ts">
  import type { DialArc, HandAngles } from "#lib/utils/school-clock.ts";

  type Props = { hands: HandAngles; arcs: readonly DialArc[]; label: string };

  let { hands, arcs, label }: Props = $props();

  const CENTER = 60;
  const FACE = 56;
  const RING_START = 50;
  const RING_STEP = 5;
  const HOUR_MARKS = Array.from({ length: 12 }, (_, index) => index);
  const NUMERALS: { text: string; angle: number }[] = [
    { text: "12", angle: 0 },
    { text: "3", angle: 90 },
    { text: "6", angle: 180 },
    { text: "9", angle: 270 },
  ];

  const point = (radius: number, angle: number) => {
    const radians = ((angle - 90) * Math.PI) / 180;
    return { x: CENTER + radius * Math.cos(radians), y: CENTER + radius * Math.sin(radians) };
  };

  // An arc along a ring. A full turn is drawn as a circle, since an arc can not start and end at one point.
  const arcPath = (arc: DialArc) => {
    const radius = RING_START - arc.ring * RING_STEP;
    if (arc.sweep >= 359.99) return `M ${CENTER} ${CENTER - radius} A ${radius} ${radius} 0 1 1 ${CENTER} ${CENTER + radius} A ${radius} ${radius} 0 1 1 ${CENTER} ${CENTER - radius}`;
    const from = point(radius, arc.from);
    const to = point(radius, arc.to);
    return `M ${from.x} ${from.y} A ${radius} ${radius} 0 ${arc.sweep > 180 ? 1 : 0} 1 ${to.x} ${to.y}`;
  };
</script>

<svg class="clock" viewBox="0 0 120 120" role="img" aria-label={label}>
  <circle class="face" cx={CENTER} cy={CENTER} r={FACE} />
  {#each arcs as arc (arc.unitId)}
    <path class="arc tone-{arc.ring}" d={arcPath(arc)} />
  {/each}
  {#each HOUR_MARKS as mark (mark)}
    {@const outer = point(FACE - 2, mark * 30)}
    {@const inner = point(mark % 3 === 0 ? FACE - 8 : FACE - 5, mark * 30)}
    <line class="mark" class:major={mark % 3 === 0} x1={outer.x} y1={outer.y} x2={inner.x} y2={inner.y} />
  {/each}
  {#each NUMERALS as numeral (numeral.text)}
    {@const spot = point(FACE - 15, numeral.angle)}
    <text class="numeral" x={spot.x} y={spot.y} text-anchor="middle" dominant-baseline="central">{numeral.text}</text>
  {/each}
  <line class="hand hour" x1={CENTER} y1={CENTER} x2={CENTER} y2={CENTER - 26} transform="rotate({hands.hour} {CENTER} {CENTER})" />
  <line class="hand minute" x1={CENTER} y1={CENTER} x2={CENTER} y2={CENTER - 38} transform="rotate({hands.minute} {CENTER} {CENTER})" />
  <line class="hand second" x1={CENTER} y1={CENTER + 8} x2={CENTER} y2={CENTER - 42} transform="rotate({hands.second} {CENTER} {CENTER})" />
  <circle class="pin" cx={CENTER} cy={CENTER} r="2.5" />
</svg>

<style lang="scss">
  .clock {
    width: 7.5rem;
    height: 7.5rem;
    flex: none;
  }

  .face {
    fill: var(--color-surface-card);
    stroke: var(--color-border);
    stroke-width: 1.5;
  }

  .arc {
    fill: none;
    stroke-linecap: butt;
    stroke-width: 3;
    opacity: 0.85;
  }

  .tone-0 {
    stroke: var(--color-primary);
  }

  .tone-1 {
    stroke: var(--color-info);
  }

  .tone-2 {
    stroke: var(--color-success);
  }

  .tone-3 {
    stroke: var(--color-warning);
  }

  .mark {
    stroke: var(--color-border-strong);
    stroke-width: 1;

    &.major {
      stroke: var(--color-text-muted);
      stroke-width: 1.5;
    }
  }

  .numeral {
    fill: var(--color-text-muted);
    font-family: var(--font-heading);
    font-size: 7px;
    font-weight: 600;
  }

  .hand {
    stroke-linecap: round;
  }

  .hour {
    stroke: var(--color-text);
    stroke-width: 3;
  }

  .minute {
    stroke: var(--color-text);
    stroke-width: 2;
  }

  .second {
    stroke: var(--color-primary);
    stroke-width: 1;
  }

  .pin {
    fill: var(--color-primary);
  }

  // A hand that sweeps every second is motion; with reduced motion the clock keeps to the hour and minute hands.
  @media (prefers-reduced-motion: reduce) {
    .second {
      display: none;
    }
  }
</style>
