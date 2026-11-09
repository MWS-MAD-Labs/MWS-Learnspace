export enum FloatingAlign {
  START = "start",
  END = "end",
}

export type FloatingOptions = {
  trigger: () => HTMLElement | undefined;
  align?: FloatingAlign;
  matchWidth?: boolean;
  // At least as wide as the trigger, wider when the content needs it.
  minWidth?: boolean;
};

const VIEWPORT_GAP = 8;
const TRIGGER_GAP = 4;

export function floating(node: HTMLElement, options: FloatingOptions) {
  node.style.visibility = "hidden";

  const position = (): boolean => {
    const { align = FloatingAlign.START, matchWidth = false } = options;
    const trigger = options.trigger();
    if (!trigger || !trigger.isConnected) return false;
    const anchor = trigger.getBoundingClientRect();
    const popup = node.getBoundingClientRect();
    const below = window.innerHeight - anchor.bottom - VIEWPORT_GAP;
    const above = anchor.top - VIEWPORT_GAP;
    const opensUp = below < Math.min(popup.height, 256) && above > below;
    const available = Math.max(VIEWPORT_GAP, opensUp ? above - TRIGGER_GAP : below - TRIGGER_GAP);
    const width = matchWidth ? anchor.width : popup.width;
    const wantedLeft = align === FloatingAlign.END ? anchor.right - width : anchor.left;
    const left = Math.min(Math.max(VIEWPORT_GAP, wantedLeft), Math.max(VIEWPORT_GAP, window.innerWidth - width - VIEWPORT_GAP));
    const top = opensUp ? Math.max(VIEWPORT_GAP, anchor.top - Math.min(popup.height, available) - TRIGGER_GAP) : anchor.bottom + TRIGGER_GAP;

    node.style.position = "fixed";
    node.style.left = `${left}px`;
    node.style.top = `${top}px`;
    node.style.width = matchWidth ? `${anchor.width}px` : "";
    node.style.minWidth = options.minWidth && !matchWidth ? `${anchor.width}px` : "";
    node.style.maxWidth = `${window.innerWidth - 2 * VIEWPORT_GAP}px`;
    node.style.maxHeight = `${available}px`;
    node.style.visibility = "visible";
    return true;
  };

  const schedule = () => requestAnimationFrame(position);
  position();
  queueMicrotask(position);
  schedule();
  window.addEventListener("resize", schedule);
  window.addEventListener("scroll", schedule, true);

  return {
    update(nextOptions: FloatingOptions) {
      options = nextOptions;
      schedule();
    },
    destroy() {
      window.removeEventListener("resize", schedule);
      window.removeEventListener("scroll", schedule, true);
    },
  };
}
