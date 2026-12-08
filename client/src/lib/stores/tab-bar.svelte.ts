import { untrack } from "svelte";

// A button a page puts at the right of the row of tabs: Send to Coordinator, for the report of the page. `plain` is text in the burgundy with no box.
export type BarAction = { key: string; label: string; primary: boolean; plain?: boolean; disabled: boolean; loading: boolean; title?: string; run: () => void };

// The buttons the pages below a row of tabs put in it. A page puts its buttons there and takes them out when it goes; the layout shows what is there
// in the order it came. `hosted` is true while the layout draws the bar, so a page does not draw its own too.
export class TabBarState {
  entries = $state.raw<{ owner: string; items: BarAction[] }[]>([]);
  hosted = $state(false);

  readonly items = $derived(this.entries.flatMap((entry) => entry.items));

  claim(owner: string, items: BarAction[]) {
    untrack(() => {
      this.entries = [...this.entries.filter((entry) => entry.owner !== owner), { owner, items }];
    });
  }

  release(owner: string) {
    untrack(() => {
      this.entries = this.entries.filter((entry) => entry.owner !== owner);
    });
  }

  holds(owner: string): boolean {
    return this.hosted && this.entries.some((entry) => entry.owner === owner);
  }
}
