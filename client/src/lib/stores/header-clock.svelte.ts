import { headerClockLabel } from "#lib/utils/school-clock.ts";

// Minutes are enough for the header, so it moves every half minute.
const TICK_MS = 30_000;

class HeaderClock {
  now = $state(new Date());
  readonly label = $derived(headerClockLabel(this.now));

  // Returns the stop, for an $effect to call when the shell goes away.
  start(): () => void {
    this.now = new Date();
    const timer = setInterval(() => (this.now = new Date()), TICK_MS);
    return () => clearInterval(timer);
  }
}

export const headerClock = new HeaderClock();
