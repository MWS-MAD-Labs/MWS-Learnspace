import { render, screen } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import DeliveryPanel from "#lib/components/review/DeliveryPanel.svelte";
import { BadgeTone } from "#lib/constants/ui.ts";
import { emailStep, trackSteps, type TrackStep } from "#lib/utils/delivery-track.ts";

const steps: TrackStep[] = [
  { key: "approved", title: "Approved", status: "Done", tone: BadgeTone.SUCCESS, details: ["27 Nov 2026"] },
  { key: "email", title: "Email Notice", status: "Failed", tone: BadgeTone.DANGER, details: ["no route"] },
];
const props = (overrides: Record<string, unknown> = {}) => ({ id: "any-delivery", title: "Delivery to Guardians", badge: { label: "Sent", tone: BadgeTone.SUCCESS }, steps, trackCaption: "Where it is", resendLabel: "Resend", saving: false, ...overrides });

describe("the delivery card every shared report uses", () => {
  it("shows where the delivery stands, each stop with one word and its lines", () => {
    render(DeliveryPanel, props({ note: "Guardians get an email." }));

    expect(screen.getByRole("heading", { name: "Delivery to Guardians" })).toBeInTheDocument();
    expect(screen.getByText("Sent")).toBeInTheDocument();
    expect(screen.getByText("Email Notice")).toBeInTheDocument();
    expect(screen.getByText("Failed · no route")).toBeInTheDocument();
    expect(screen.getByText("Guardians get an email.")).toBeInTheDocument();
  });

  it("has a button only for the one who may send, and Resend only on the stop of the email when it is offered", async () => {
    const run = vi.fn();
    const onresend = vi.fn();
    const { unmount } = render(DeliveryPanel, props({ action: { label: "Send Now", run }, onresend }));
    await userEvent.click(screen.getByRole("button", { name: "Send Now" }));
    await userEvent.click(screen.getByRole("button", { name: "Resend" }));
    expect(run).toHaveBeenCalled();
    expect(onresend).toHaveBeenCalled();
    unmount();

    render(DeliveryPanel, props());
    expect(screen.queryByRole("button", { name: "Send Now" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Resend" })).toBeNull();
  });

  it("warns in a line of its own", () => {
    render(DeliveryPanel, props({ warning: "A newer version was not shared." }));
    expect(screen.getByRole("status")).toHaveTextContent("A newer version was not shared.");
  });
});

describe("the stops as a short list of steps", () => {
  it("marks done stops, the first one not done as now, those after as ahead, and keeps the colour of one that went wrong", () => {
    const base = { status: "s", details: [] as string[] };
    const list = trackSteps([
      { key: "approved", title: "Approved", tone: BadgeTone.SUCCESS, ...base },
      { key: "portal", title: "Portal", tone: BadgeTone.INFO, ...base },
      { key: "email", title: "Email", tone: BadgeTone.DANGER, ...base },
      { key: "read", title: "Read", tone: BadgeTone.NEUTRAL, ...base },
    ], { label: "Resend", run: () => undefined });
    expect(list.map((step) => step.state)).toEqual(["done", "current", "danger", "open"]);
    expect(list.find((step) => step.key === "email")?.action?.label).toBe("Resend");
    expect(list.filter((step) => step.action)).toHaveLength(1);
  });
});

describe("the stop of the email", () => {
  const guardian = (state: string | null, error: string | null = null) => ({ notice: state === null ? null : { state, error } });

  it("is not yet before the report is sent, and not recorded when a guardian has no notice", () => {
    expect(emailStep([guardian("SENT")], false).status).toBe("Not Yet");
    expect(emailStep([guardian("SENT"), guardian(null)], true).status).toBe("Not Recorded");
    expect(emailStep([], true).status).toBe("Not Recorded");
  });

  it("is a success when every notice went, partly sent when some failed, failed when all did, and waiting while the portal is closed", () => {
    expect(emailStep([guardian("SENT"), guardian("SENT")], true)).toMatchObject({ status: "Success", tone: BadgeTone.SUCCESS });
    expect(emailStep([guardian("SENT"), guardian("FAILED", "bounced")], true)).toMatchObject({ status: "Partly Sent", tone: BadgeTone.WARNING });
    expect(emailStep([guardian("FAILED", "bounced")], true)).toMatchObject({ status: "Failed", tone: BadgeTone.DANGER, details: ["bounced"] });
    expect(emailStep([guardian("SKIPPED")], true)).toMatchObject({ status: "Waiting", tone: BadgeTone.INFO });
  });
});
