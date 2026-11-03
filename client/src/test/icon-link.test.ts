import { ArrowLeft } from "@lucide/svelte";
import { render, screen } from "@testing-library/svelte";
import { expect, it } from "vitest";
import IconLink from "#lib/components/ui/IconLink.svelte";

it("renders an accessible icon-only link", () => {
  render(IconLink, { href: "/classes", label: "Back to Classes", icon: ArrowLeft });

  const link = screen.getByRole("link", { name: "Back to Classes" });
  expect(link).toHaveAttribute("href", "/classes");
  expect(link).toHaveAttribute("title", "Back to Classes");
  expect(link).toHaveTextContent("");
});
