import { KeyboardKey } from "#lib/constants/ui.ts";

export type SelectOption<T extends string = string> = {
  value: T;
  label: string;
  // A coloured dot before the label for the state of the option, with the word for it as the hint (read aloud, and shown as the title).
  tone?: "success" | "info" | "warning" | "danger" | "neutral";
  hint?: string;
  // A muted second line under the label, in the list only; the button shows the label alone.
  detail?: string;
};

export enum SelectAction {
  OPEN = "open",
  CLOSE = "close",
  MOVE = "move",
  CHOOSE = "choose",
  NONE = "none",
}

export type SelectKeyResult = { action: SelectAction; index: number };

const clamp = (index: number, length: number) => Math.min(Math.max(index, 0), length - 1);

// Maps a key press to what the select should do, without touching the DOM.
export function selectKeyAction(key: string, open: boolean, index: number, length: number): SelectKeyResult {
  const none = { action: SelectAction.NONE, index };
  if (length === 0) return none;

  if (!open) {
    const opens = [KeyboardKey.ARROW_DOWN, KeyboardKey.ARROW_UP, KeyboardKey.ENTER, KeyboardKey.SPACE];
    return opens.includes(key as KeyboardKey) ? { action: SelectAction.OPEN, index: clamp(index, length) } : none;
  }

  switch (key) {
    case KeyboardKey.ARROW_DOWN:
      return { action: SelectAction.MOVE, index: clamp(index + 1, length) };
    case KeyboardKey.ARROW_UP:
      return { action: SelectAction.MOVE, index: clamp(index - 1, length) };
    case KeyboardKey.HOME:
      return { action: SelectAction.MOVE, index: 0 };
    case KeyboardKey.END:
      return { action: SelectAction.MOVE, index: length - 1 };
    case KeyboardKey.ENTER:
    case KeyboardKey.SPACE:
      return { action: SelectAction.CHOOSE, index };
    case KeyboardKey.ESCAPE:
      return { action: SelectAction.CLOSE, index };
    default:
      return none;
  }
}

export const optionLabel = <T extends string>(options: SelectOption<T>[], value: T | undefined) =>
  options.find((option) => option.value === value)?.label;
