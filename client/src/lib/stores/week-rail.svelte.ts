// Whether the rail of weeks beside a student is open. It is kept on the device, so it stays as the person left it; a browser that gives
// no place to keep it simply opens the rail each time.
const KEY = "learnspace.iep.week-rail";

function read(): boolean {
  try {
    return globalThis.localStorage?.getItem(KEY) !== "closed";
  } catch {
    return true;
  }
}

function write(open: boolean) {
  try {
    globalThis.localStorage?.setItem(KEY, open ? "open" : "closed");
  } catch {
    // The rail still opens and closes; it just is not remembered.
  }
}

class WeekRailStore {
  open = $state(read());

  toggle() {
    this.open = !this.open;
    write(this.open);
  }
}

export const weekRail = new WeekRailStore();
