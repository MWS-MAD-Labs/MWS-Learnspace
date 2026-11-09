import { afterEach, describe, expect, it, vi } from "vitest";
import { FloatingAlign, floating } from "#lib/utils/floating.ts";

const rect = (values: Partial<DOMRect>): DOMRect =>
  ({ x: 0, y: 0, top: 0, left: 0, right: 0, bottom: 0, width: 0, height: 0, toJSON: () => ({}), ...values }) as DOMRect;

describe("floating", () => {
  afterEach(() => document.body.replaceChildren());

  it("opens upward near the viewport bottom", () => {
    const trigger = document.createElement("button");
    const popup = document.createElement("div");
    document.body.appendChild(trigger);
    vi.spyOn(trigger, "getBoundingClientRect").mockReturnValue(rect({ top: 700, bottom: 736, left: 100, right: 200, width: 100, height: 36 }));
    vi.spyOn(popup, "getBoundingClientRect").mockReturnValue(rect({ width: 160, height: 200 }));

    const action = floating(popup, { trigger: () => trigger, align: FloatingAlign.END });

    expect(Number.parseFloat(popup.style.top)).toBeLessThan(700);
    expect(popup.style.position).toBe("fixed");
    action.destroy();
  });

  it("matches the trigger width for selects", () => {
    const trigger = document.createElement("button");
    const popup = document.createElement("div");
    document.body.appendChild(trigger);
    vi.spyOn(trigger, "getBoundingClientRect").mockReturnValue(rect({ top: 100, bottom: 136, left: 20, right: 220, width: 200, height: 36 }));
    vi.spyOn(popup, "getBoundingClientRect").mockReturnValue(rect({ width: 50, height: 100 }));

    const action = floating(popup, { trigger: () => trigger, matchWidth: true });

    expect(popup.style.width).toBe("200px");
    expect(Number.parseFloat(popup.style.top)).toBeGreaterThan(136);
    action.destroy();
  });

  it("opens at least as wide as the trigger, and wider when its content needs it", () => {
    const trigger = document.createElement("button");
    const popup = document.createElement("div");
    document.body.appendChild(trigger);
    vi.spyOn(trigger, "getBoundingClientRect").mockReturnValue(rect({ top: 100, bottom: 136, left: 20, right: 220, width: 200, height: 36 }));
    vi.spyOn(popup, "getBoundingClientRect").mockReturnValue(rect({ width: 320, height: 100 }));

    const action = floating(popup, { trigger: () => trigger, minWidth: true });

    expect(popup.style.minWidth).toBe("200px");
    expect(popup.style.width).toBe("");
    action.destroy();
  });

  it("keeps a popup inside an open dialog top layer", () => {
    const dialog = document.createElement("dialog");
    dialog.setAttribute("open", "");
    const trigger = document.createElement("button");
    const popup = document.createElement("div");
    dialog.appendChild(trigger);
    dialog.appendChild(popup);
    document.body.appendChild(dialog);
    vi.spyOn(trigger, "getBoundingClientRect").mockReturnValue(rect({ top: 100, bottom: 136, left: 20, right: 220, width: 200, height: 36 }));
    vi.spyOn(popup, "getBoundingClientRect").mockReturnValue(rect({ width: 200, height: 100 }));

    const action = floating(popup, { trigger: () => trigger, matchWidth: true });

    expect(popup.parentElement).toBe(dialog);
    action.destroy();
  });
});
