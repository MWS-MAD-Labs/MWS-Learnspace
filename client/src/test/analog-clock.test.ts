import { render, screen } from "@testing-library/svelte";
import { describe, expect, it } from "vitest";
import AnalogClock from "#lib/components/dashboard/AnalogClock.svelte";
import type { DialArc } from "#lib/utils/school-clock.ts";

const hands = { hour: 90, minute: 180, second: 270 };
const arc = (overrides: Partial<DialArc> = {}): DialArc => ({ unitId: "u1", ring: 0, from: 0, to: 90, sweep: 90, ...overrides });
const svg = () => screen.getByRole("img");
const pathOf = (container: HTMLElement, selector: string) => container.querySelector(selector)!.getAttribute("d")!;

describe("AnalogClock", () => {
  it("is one picture with the time and date as its name, for a screen reader", () => {
    render(AnalogClock, { hands, arcs: [], label: "14:05, Wednesday 4 November 2026" });

    expect(svg()).toHaveAccessibleName("14:05, Wednesday 4 November 2026");
  });

  it("turns each hand to its angle around the centre", () => {
    const { container } = render(AnalogClock, { hands, arcs: [], label: "x" });

    expect(container.querySelector(".hour")).toHaveAttribute("transform", "rotate(90 60 60)");
    expect(container.querySelector(".minute")).toHaveAttribute("transform", "rotate(180 60 60)");
    expect(container.querySelector(".second")).toHaveAttribute("transform", "rotate(270 60 60)");
  });

  it("draws twelve marks, four of them stronger, and the numbers 12, 3, 6 and 9", () => {
    const { container } = render(AnalogClock, { hands, arcs: [], label: "x" });

    expect(container.querySelectorAll(".mark")).toHaveLength(12);
    expect(container.querySelectorAll(".mark.major")).toHaveLength(4);
    expect([...container.querySelectorAll(".numeral")].map((numeral) => numeral.textContent)).toEqual(["12", "3", "6", "9"]);
  });

  it("draws an arc for each school day, one ring each, in the tone of its ring", () => {
    const { container } = render(AnalogClock, { hands, arcs: [arc(), arc({ unitId: "u2", ring: 1, from: 120, to: 300, sweep: 180 })], label: "x" });

    const arcs = [...container.querySelectorAll(".arc")];
    expect(arcs).toHaveLength(2);
    expect([arcs[0]!.classList.contains("tone-0"), arcs[1]!.classList.contains("tone-1")]).toEqual([true, true]);
  });

  it("starts an arc at its angle on its ring and ends it at the angle it sweeps to", () => {
    const { container } = render(AnalogClock, { hands, arcs: [arc({ from: 0, to: 90, sweep: 90 })], label: "x" });

    // Ring 0 has radius 50 around (60, 60): 12 o'clock is (60, 10) and 3 o'clock is (110, 60).
    expect(pathOf(container, ".arc")).toBe("M 60 10 A 50 50 0 0 1 110 60");
  });

  it("marks an arc of more than half the dial as the long way round", () => {
    const { container } = render(AnalogClock, { hands, arcs: [arc({ from: 0, to: 240, sweep: 240 })], label: "x" });

    expect(pathOf(container, ".arc")).toMatch(/A 50 50 0 1 1 /);
  });

  it("draws a full turn as a circle, since an arc cannot start and end on one point", () => {
    const { container } = render(AnalogClock, { hands, arcs: [arc({ from: 90, to: 450, sweep: 360 })], label: "x" });

    expect(pathOf(container, ".arc").match(/A /g)).toHaveLength(2);
  });

  it("puts the next ring inside the first", () => {
    const { container } = render(AnalogClock, { hands, arcs: [arc({ ring: 2, from: 0, to: 90, sweep: 90 })], label: "x" });

    expect(pathOf(container, ".arc")).toBe("M 60 20 A 40 40 0 0 1 100 60");
  });

  it("has no arcs when no unit has school today", () => {
    const { container } = render(AnalogClock, { hands, arcs: [], label: "x" });

    expect(container.querySelectorAll(".arc")).toHaveLength(0);
  });
});
