import { render, screen } from "@testing-library/svelte";
import { createRawSnippet } from "svelte";
import { describe, expect, it } from "vitest";
import ClassCard from "#lib/components/classes/ClassCard.svelte";
import Badge from "#lib/components/ui/Badge.svelte";
import EmptyState from "#lib/components/ui/EmptyState.svelte";
import ErrorState from "#lib/components/ui/ErrorState.svelte";
import InlineLoader from "#lib/components/ui/InlineLoader.svelte";
import PageHeader from "#lib/components/ui/PageHeader.svelte";
import { BadgeTone, EmptyStateVariant } from "#lib/constants/ui.ts";

const snippet = (html: string) => createRawSnippet(() => ({ render: () => html }));

describe("EmptyState", () => {
  it("shows the title, message and action", () => {
    render(EmptyState, { title: "Nothing here", message: "Add one first.", action: snippet("<button>Add</button>") });

    expect(screen.getByText("Nothing here")).toBeInTheDocument();
    expect(screen.getByText("Add one first.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Add" })).toBeInTheDocument();
  });

  it("leaves out the message when there is none", () => {
    const { container } = render(EmptyState, { title: "Nothing here" });
    expect(container.querySelector(".message")).toBeNull();
  });

  it("shows contextual filter and success treatments", () => {
    const filter = render(EmptyState, { title: "No matches", variant: EmptyStateVariant.FILTER });
    expect(filter.container.querySelector(".filter .icon")).not.toBeNull();
    filter.unmount();

    const success = render(EmptyState, { title: "All done", variant: EmptyStateVariant.SUCCESS });
    expect(success.container.querySelector(".success .icon")).not.toBeNull();
    success.unmount();

    const schedule = render(EmptyState, { title: "No schedule", variant: EmptyStateVariant.SCHEDULE });
    expect(schedule.container.querySelector(".schedule .icon")).not.toBeNull();
  });
});

describe("ErrorState", () => {
  it("shows the default failure and retries", async () => {
    let retried = false;
    render(ErrorState, { onretry: () => (retried = true) });

    expect(screen.getByRole("alert")).toHaveTextContent("Could not load this page");
    expect(screen.getByRole("alert")).toHaveTextContent("Check your connection and try again.");
    screen.getByRole("button", { name: "Try Again" }).click();
    expect(retried).toBe(true);
  });

  it("supports feature copy and compact mode", () => {
    render(ErrorState, { title: "Could not load history", message: "Close and try again.", compact: true });

    expect(screen.getByRole("alert")).toHaveClass("compact");
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("supports a full-page auth failure", () => {
    render(ErrorState, { title: "Access check failed", message: "Try again.", fullPage: true });
    expect(screen.getByRole("alert")).toHaveClass("full-page");
  });
});

describe("PageHeader", () => {
  it("shows the title row, subtitle and eyebrow", () => {
    render(PageHeader, {
      title: "Classes",
      subtitle: "Your classes",
      eyebrow: snippet("<span>Context</span>"),
      action: snippet("<a href='/'>Back</a>"),
    });

    expect(screen.getByRole("heading", { level: 1, name: "Classes" })).toBeInTheDocument();
    expect(screen.getByText("Your classes")).toBeInTheDocument();
    expect(screen.getByText("Context")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Back" })).toBeInTheDocument();
  });
});

describe("InlineLoader", () => {
  it("announces the label as a status", () => {
    render(InlineLoader, { label: "Loading..." });
    expect(screen.getByRole("status")).toHaveTextContent("Loading...");
  });
});

describe("Badge", () => {
  it("shows its label", () => {
    render(Badge, { label: "Homeroom" });
    expect(screen.getByText("Homeroom")).toBeInTheDocument();
  });

  it("shows a status as a colored dot, and a plain label without one", () => {
    const { rerender } = render(Badge, { label: "Active", tone: BadgeTone.SUCCESS });
    expect(screen.getByText("Active")).toHaveClass("success");
    expect(screen.getByText("Active")).not.toHaveClass("plain");

    rerender({ label: "Active", tone: BadgeTone.SUCCESS, dot: false });
    expect(screen.getByText("Active")).toHaveClass("plain");
  });
});

describe("ClassCard", () => {
  it("links to the class with its meta and duties", () => {
    render(ClassCard, { href: "/classes/1", name: "Grade 1 Alpha", meta: "Elementary · Grade 1", duties: ["Homeroom", "Math"] });

    const link = screen.getByRole("link", { name: /Grade 1 Alpha/ });
    expect(link).toHaveAttribute("href", "/classes/1");
    expect(link).toHaveTextContent("Elementary · Grade 1");
    expect(screen.getByText("Homeroom")).toBeInTheDocument();
    expect(screen.getByText("Math")).toBeInTheDocument();
  });
});
