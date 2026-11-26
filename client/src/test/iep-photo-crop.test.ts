import { describe, expect, it } from "vitest";
import { baseRect, clampView, cropOutputSize, cropRect, cutLabel, frameStyle, initialView, isInitialView, maxZoom, outputLabel, panView, zoomView } from "#lib/utils/iep-photo-crop.ts";

const WIDE = { width: 3000, height: 1500 };
const TALL = { width: 1200, height: 1800 };
const EDGE = { width: 800, height: 600 };

describe("the part of a photo that stays", () => {
  it("is the biggest 4:3 part at first: the whole height of a wide photo, the whole width of a tall one", () => {
    expect(baseRect(WIDE)).toEqual({ width: 2000, height: 1500 });
    expect(baseRect(TALL)).toEqual({ width: 1200, height: 900 });
    expect(cropRect(WIDE, initialView(WIDE))).toEqual({ x: 500, y: 0, width: 2000, height: 1500 });
    expect(isInitialView(WIDE, initialView(WIDE))).toBe(true);
  });

  it("gets smaller with the zoom around the middle of the frame, and stays in the shape of 4:3", () => {
    const rect = cropRect(WIDE, zoomView(WIDE, initialView(WIDE), 2));
    expect(rect).toEqual({ x: 1000, y: 375, width: 1000, height: 750 });
    expect(rect.width / rect.height).toBeCloseTo(4 / 3);
  });

  it("never passes an edge of the photo, when moved or zoomed", () => {
    const zoomed = zoomView(WIDE, initialView(WIDE), 2);
    expect(cropRect(WIDE, { ...zoomed, cx: -500, cy: -500 })).toMatchObject({ x: 0, y: 0 });
    expect(cropRect(WIDE, { ...zoomed, cx: 99999, cy: 99999 })).toMatchObject({ x: 2000, y: 750 });
    expect(clampView(WIDE, { zoom: 0.2, cx: 10, cy: 10 }).zoom).toBe(1);
  });

  it("can be come closer to only while it keeps the least size, and at most four times", () => {
    expect(maxZoom(EDGE)).toBe(1);
    expect(maxZoom({ width: 1600, height: 1200 })).toBe(2);
    expect(maxZoom({ width: 8000, height: 6000 })).toBe(4);
    const near = cropRect(EDGE, zoomView(EDGE, initialView(EDGE), 3));
    expect(near.width).toBeGreaterThanOrEqual(800);
    const wide = cropRect(WIDE, zoomView(WIDE, initialView(WIDE), 9));
    expect(wide.width).toBeGreaterThanOrEqual(800);
    expect(wide.height).toBeGreaterThanOrEqual(600);
  });

  it("is saved at one size for every photo, whatever part of it stays, and tells how much it is cut from", () => {
    expect(cropOutputSize()).toEqual({ width: 1600, height: 1200 });
    expect(outputLabel()).toBe("1600 x 1200 px");
    expect(cutLabel({ x: 0, y: 0, width: 964.6, height: 723.4 })).toBe("965 x 723 px");
    expect(cutLabel({ x: 0, y: 0, width: 3000, height: 2250 })).toBe("3000 x 2250 px");
  });

  it("follows the pointer when moved on the frame, and not at all while the frame has no width", () => {
    const zoomed = zoomView(WIDE, initialView(WIDE), 2);
    // The frame is 500 px wide and shows 1000 photo pixels, so a pixel of the pointer is two of the photo.
    expect(panView(WIDE, zoomed, { dx: -100, dy: 0 }, 500)).toMatchObject({ cx: zoomed.cx + 200, cy: zoomed.cy });
    expect(panView(WIDE, zoomed, { dx: -100, dy: 50 }, 0)).toBe(zoomed);
  });

  it("is put in the frame in percent, so the photo fills it at zoom 1 and the frame shows a part of it when zoomed", () => {
    expect(frameStyle(WIDE, initialView(WIDE))).toEqual({ left: -25, top: 0, width: 150, height: 100 });
    expect(frameStyle(WIDE, zoomView(WIDE, initialView(WIDE), 2))).toEqual({ left: -100, top: -50, width: 300, height: 200 });
  });
});
