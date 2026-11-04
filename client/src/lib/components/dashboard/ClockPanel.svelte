<script lang="ts">
  import { onMount } from "svelte";
  import AnalogClock from "#lib/components/dashboard/AnalogClock.svelte";
  import { SCHOOL_TIME_ZONE } from "#lib/constants/attendance.ts";
  import { ClockText } from "#lib/constants/copy.ts";
  import { Permission } from "#lib/constants/permissions.ts";
  import { Route } from "#lib/constants/routes.ts";
  import { ClockState } from "#lib/stores/clock.svelte.ts";
  import { schoolHours } from "#lib/stores/school-hours.svelte.ts";
  import { session } from "#lib/stores/session.svelte.ts";
  import { MAX_RINGS, clockLine } from "#lib/utils/school-clock.ts";

  const clock = new ClockState();
  const canSetUp = $derived(session.user?.permissions.includes(Permission.ATTENDANCE_MANAGE) ?? false);

  const dateText = $derived(new Intl.DateTimeFormat("en-GB", { timeZone: SCHOOL_TIME_ZONE, weekday: "long", day: "numeric", month: "long", year: "numeric" }).format(clock.now));
  const timeText = $derived(new Intl.DateTimeFormat("en-GB", { timeZone: SCHOOL_TIME_ZONE, hour: "2-digit", minute: "2-digit" }).format(clock.now));

  onMount(() => {
    void schoolHours.ensureLoaded();
    return clock.start();
  });
</script>

<section class="panel" aria-label={ClockText.LABEL}>
  <AnalogClock hands={clock.hands} arcs={clock.arcs} label="{timeText}, {dateText}" />
  <div class="info">
    <p class="date">{dateText}</p>
    {#if clock.clocks.length > 0}
      <ul class="units" aria-label={ClockText.UNITS}>
        {#each clock.clocks as item (item.unit.id)}
          {@const ring = clock.rings.get(item.unit.id)}
          <li class="unit">
            {#if ring !== undefined && ring < MAX_RINGS}<span class="dot tone-{ring}" aria-hidden="true"></span>{/if}
            <span class="name">{item.unit.name}</span>
            <span class="line">{clockLine(item)}</span>
          </li>
        {/each}
      </ul>
    {:else if schoolHours.loaded}
      <p class="empty">{ClockText.NOT_SET}</p>
      {#if canSetUp}<a class="setup" href={Route.SCHOOL_HOURS}>{ClockText.SET_UP}</a>{/if}
    {/if}
  </div>
</section>

<style lang="scss">
  .panel {
    display: flex;
    align-items: center;
    gap: var(--space-4);
  }

  .info {
    display: flex;
    flex-direction: column;
    gap: var(--space-2);
    min-width: 0;
  }

  .date {
    margin: 0;
    color: var(--color-text-muted);
    font-size: var(--text-sm);
  }

  .units {
    display: flex;
    flex-direction: column;
    gap: var(--space-1);
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .unit {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    gap: var(--space-2);
    font-size: var(--text-sm);
  }

  .dot {
    align-self: center;
    width: 0.5rem;
    height: 0.5rem;
    border-radius: var(--radius-sm);
  }

  .tone-0 {
    background: var(--color-primary);
  }

  .tone-1 {
    background: var(--color-info);
  }

  .tone-2 {
    background: var(--color-success);
  }

  .tone-3 {
    background: var(--color-warning);
  }

  .name {
    font-weight: 600;
  }

  .line {
    color: var(--color-text-muted);
  }

  .empty {
    margin: 0;
    color: var(--color-text-muted);
    font-size: var(--text-sm);
  }

  .setup {
    color: var(--color-primary);
    font-size: var(--text-sm);
    font-weight: 600;
    text-decoration: none;

    &:hover {
      text-decoration: underline;
    }

    &:focus-visible {
      @include focus-ring;
    }
  }

  @include mobile {
    .panel {
      flex-wrap: wrap;
    }
  }
</style>
