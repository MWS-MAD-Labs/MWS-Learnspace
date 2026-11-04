import { clockDate, clockHeadline, clockLines, clockTime, schoolMoment, unitClocks } from "#lib/utils/school-clock.ts";
import { holidays } from "./holidays.svelte.ts";
import { schoolHours } from "./school-hours.svelte.ts";

const TICK_MS = 1000;

// The school clock of the Dashboard: the time ticks, and what it means follows the school hours and holidays.
export class ClockState {
  now = $state(new Date());

  readonly moment = $derived(schoolMoment(this.now));
  readonly time = $derived(clockTime(this.now));
  readonly date = $derived(clockDate(this.now));
  readonly clocks = $derived(unitClocks(schoolHours.items, this.now, holidays.nameOn));
  readonly headline = $derived(clockHeadline(this.clocks));
  readonly lines = $derived(clockLines(this.clocks));

  // Returns the way to stop it, for the component to call when it goes away.
  start(): () => void {
    this.now = new Date();
    const timer = setInterval(() => (this.now = new Date()), TICK_MS);
    return () => clearInterval(timer);
  }
}
