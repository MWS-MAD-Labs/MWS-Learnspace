import { cleanup, render, screen } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import IepSectionsMenu from "#lib/components/iep/IepSectionsMenu.svelte";
import { IepPeriodPickerText, IepProgramText } from "#lib/constants/copy.ts";
import { stepFrom, type PeriodRow } from "#lib/utils/iep-period-picker.ts";

const row = (key: string, disabled = false): PeriodRow => ({ key, label: key, hint: "", status: "", title: key, disabled });

afterEach(cleanup);

describe("the arrows of the picker", () => {
  it("skip a period with nothing to open, and end at the first and the last", () => {
    const rows = [row("a"), row("b", true), row("c"), row("d", true)];
    expect(stepFrom(rows, "a", 1)).toBe("c");
    expect(stepFrom(rows, "c", -1)).toBe("a");
    expect(stepFrom(rows, "a", -1)).toBeNull();
    expect(stepFrom(rows, "c", 1)).toBeNull();
    expect(stepFrom(rows, "gone", 1)).toBeNull();
  });
});

describe("the list of the sections of a document", () => {
  it("marks the sections that hold something and jumps to the one picked", async () => {
    const target = document.createElement("section");
    target.id = "week-notes";
    target.scrollIntoView = vi.fn();
    document.body.append(target);
    render(IepSectionsMenu, { sections: [{ id: "week-goals", number: 1, label: "Goals", filled: true }, { id: "week-notes", number: 2, label: "Notes", filled: false }] });

    await userEvent.click(screen.getByRole("button", { name: IepProgramText.GO_TO_SECTION }));
    expect(screen.getAllByRole("img", { name: IepPeriodPickerText.FILLED })).toHaveLength(1);
    await userEvent.click(screen.getByRole("menuitem", { name: /2\. Notes/ }));
    expect(target.scrollIntoView).toHaveBeenCalledOnce();
    target.remove();
  });
});
