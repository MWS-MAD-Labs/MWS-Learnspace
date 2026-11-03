import { render, screen } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it } from "vitest";
import ConfirmDialog from "#lib/components/ui/ConfirmDialog.svelte";
import { ButtonLabel } from "#lib/constants/copy.ts";
import { confirm } from "#lib/stores/confirm.svelte.ts";

const question = { title: "Delete class?", message: "This cannot be undone." };

describe("confirm store", () => {
  afterEach(() => {
    confirm.answer(false);
  });

  it("resolves true when confirmed", async () => {
    const answer = confirm.ask(question);
    confirm.answer(true);
    await expect(answer).resolves.toBe(true);
    expect(confirm.request).toBeNull();
  });

  it("resolves false when cancelled", async () => {
    const answer = confirm.ask(question);
    confirm.answer(false);
    await expect(answer).resolves.toBe(false);
  });

  it("cancels an open question when a new one is asked", async () => {
    const first = confirm.ask(question);
    confirm.ask({ ...question, title: "Second?" });
    await expect(first).resolves.toBe(false);
    expect(confirm.request?.title).toBe("Second?");
  });

  it("uses default button labels", () => {
    confirm.ask(question);
    expect(confirm.request).toMatchObject({ confirmLabel: ButtonLabel.CONFIRM, cancelLabel: ButtonLabel.CANCEL });
  });
});

describe("ConfirmDialog", () => {
  afterEach(() => {
    confirm.answer(false);
  });

  it("shows the question and confirms", async () => {
    render(ConfirmDialog);
    const answer = confirm.ask({ ...question, confirmLabel: "Delete" });

    expect(await screen.findByText("Delete class?")).toBeInTheDocument();
    expect(screen.getByText("This cannot be undone.")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Delete" }));
    await expect(answer).resolves.toBe(true);
  });

  it("cancels with the cancel button", async () => {
    render(ConfirmDialog);
    const answer = confirm.ask(question);

    await userEvent.click(await screen.findByRole("button", { name: ButtonLabel.CANCEL }));
    await expect(answer).resolves.toBe(false);
  });

  it("closes the dialog after answering", async () => {
    const { container } = render(ConfirmDialog);
    const answer = confirm.ask(question);
    await screen.findByText("Delete class?");
    expect(container.querySelector("dialog")?.open).toBe(true);

    confirm.answer(true);
    await answer;
    await new Promise((resolve) => setTimeout(resolve));
    expect(container.querySelector("dialog")?.open).toBe(false);
  });
});
