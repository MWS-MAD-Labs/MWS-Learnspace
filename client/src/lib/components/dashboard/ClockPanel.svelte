<script lang="ts">
  import { AlarmClock } from "@lucide/svelte";
  import { onMount } from "svelte";
  import { IconLink } from "#lib/components/ui/index.ts";
  import { ClockText } from "#lib/constants/copy.ts";
  import { Permission } from "#lib/constants/permissions.ts";
  import { Route } from "#lib/constants/routes.ts";
  import { ClockState } from "#lib/stores/clock.svelte.ts";
  import { schoolHours } from "#lib/stores/school-hours.svelte.ts";
  import { session } from "#lib/stores/session.svelte.ts";

  const clock = new ClockState();
  // Nobody has set school hours yet: whoever may, gets a way to do it, and nobody gets a sentence about it.
  const canSetUp = $derived(schoolHours.loaded && schoolHours.items.length === 0 && (session.user?.permissions.includes(Permission.ATTENDANCE_MANAGE) ?? false));

  onMount(() => {
    void schoolHours.ensureLoaded();
    return clock.start();
  });
</script>

<section class="clock" aria-label={ClockText.LABEL} title={clock.lines.length > 0 ? clock.lines.join("\n") : undefined}>
  <div class="row">
    {#if canSetUp}<IconLink href={Route.SCHOOL_HOURS} label={ClockText.SET_UP} icon={AlarmClock} />{/if}
    <time class="time" datetime="{clock.moment.date}T{clock.time}">{clock.time}</time>
  </div>
  <p class="date">{clock.date}</p>
  {#if clock.headline}<p class="headline">{clock.headline}</p>{/if}
  {#if clock.lines.length > 0}
    <ul class="all" aria-label={ClockText.UNITS}>
      {#each clock.lines as line (line)}<li>{line}</li>{/each}
    </ul>
  {/if}
</section>

<style lang="scss">
  .clock {
    display: flex;
    flex-direction: column;
    align-items: flex-end;
    gap: var(--space-1);
    text-align: right;
  }

  .row {
    display: flex;
    align-items: center;
    gap: var(--space-2);
  }

  .time {
    font-family: var(--font-heading);
    font-size: var(--text-2xl);
    font-variant-numeric: tabular-nums;
    font-weight: 600;
    line-height: 1.1;
  }

  .date,
  .headline {
    margin: 0;
    color: var(--color-text-muted);
    font-size: var(--text-sm);
  }

  // Every unit is in the tooltip; a screen reader gets the same list without it taking room on the screen.
  .all {
    @include visually-hidden;
  }

  @include mobile {
    .clock {
      align-items: flex-start;
      text-align: left;
    }
  }
</style>
