import { dialArcs, handAngles, schoolMoment, unitClocks, unitRings } from "#lib/utils/school-clock.ts";
import { holidays } from "./holidays.svelte.ts";
import { schoolHours } from "./school-hours.svelte.ts";

const TICK_MS = 1000;

// The school clock of the Dashboard: the time ticks every second, and what it means follows the school hours and holidays.
export class ClockState {
  now = $state(new Date());

  readonly moment = $derived(schoolMoment(this.now));
  readonly hands = $derived(handAngles(this.moment));
  readonly clocks = $derived(unitClocks(schoolHours.items, this.now, holidays.nameOn));
  readonly arcs = $derived(dialArcs(this.clocks));
  readonly rings = $derived(unitRings(this.clocks));

  // Returns the way to stop it, for the component to call when it goes away.
  start(): () => void {
    this.now = new Date();
    const timer = setInterval(() => (this.now = new Date()), TICK_MS);
    return () => clearInterval(timer);
  }
}
