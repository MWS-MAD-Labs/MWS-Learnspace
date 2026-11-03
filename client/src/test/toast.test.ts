import { render, screen } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import Toaster from "#lib/components/ui/Toaster.svelte";
import { TOAST_DURATION_MS, TOAST_MAX_VISIBLE, ToastType } from "#lib/constants/ui.ts";
import { toast } from "#lib/stores/toast.svelte.ts";

describe("toast store", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    toast.clear();
    vi.useRealTimers();
  });

  it.each([
    [ToastType.SUCCESS, () => toast.success("Saved.")],
    [ToastType.ERROR, () => toast.error("Saved.")],
    [ToastType.INFO, () => toast.info("Saved.")],
  ])("adds a %s toast", (type, show) => {
    show();
    expect(toast.items).toMatchObject([{ type, message: "Saved." }]);
  });

  it.each(Object.values(ToastType))("removes a %s toast after its duration", (type) => {
    toast.show(type, "Saved.");
    vi.advanceTimersByTime(TOAST_DURATION_MS[type] - 1);
    expect(toast.items).toHaveLength(1);
    vi.advanceTimersByTime(1);
    expect(toast.items).toHaveLength(0);
  });

  it("does not show the same message twice", () => {
    toast.success("Saved.");
    toast.success("Saved.");
    expect(toast.items).toHaveLength(1);
  });

  it("shows the same text with another type", () => {
    toast.success("Done.");
    toast.info("Done.");
    expect(toast.items).toHaveLength(2);
  });

  it(`keeps at most ${TOAST_MAX_VISIBLE} toasts, dropping the oldest`, () => {
    ["One.", "Two.", "Three.", "Four."].forEach((message) => toast.info(message));
    expect(toast.items.map((item) => item.message)).toEqual(["Two.", "Three.", "Four."]);
  });

  it("dismisses one toast", () => {
    toast.success("One.");
    toast.success("Two.");
    toast.dismiss(toast.items[0]!.id);
    expect(toast.items.map((item) => item.message)).toEqual(["Two."]);
  });
});

describe("Toaster", () => {
  afterEach(() => {
    toast.clear();
  });

  it("renders errors as alerts and others as status", async () => {
    render(Toaster);
    toast.error("Failed.");
    toast.success("Saved.");

    expect(await screen.findByRole("alert")).toHaveTextContent("Failed.");
    expect(screen.getByRole("status")).toHaveTextContent("Saved.");
  });

  it("dismisses a toast on click", async () => {
    render(Toaster);
    toast.success("Saved.");

    await userEvent.click(await screen.findByRole("status"));
    expect(screen.queryByRole("status")).toBeNull();
  });
});
