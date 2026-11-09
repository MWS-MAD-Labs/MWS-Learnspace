import { SelectAction, selectKeyAction, type SelectOption } from "./select";

type MultiSelectConfig<T extends string> = {
  options: () => SelectOption<T>[];
  values: () => readonly T[];
  max: () => number;
  onChange: (values: T[]) => void;
};

// What the trigger says: nothing picked, the one name, or how many.
export function multiSummary<T extends string>(options: SelectOption<T>[], values: readonly T[], placeholder: string, manyLabel: string): string {
  const picked = options.filter((option) => values.includes(option.value));
  if (picked.length === 0) return placeholder;
  return picked.length === 1 ? picked[0]!.label : `${picked.length} ${manyLabel}`;
}

// Open state and keyboard handling for one MultiSelect. The list stays open while options are ticked.
export class MultiSelectState<T extends string> {
  open = $state(false);
  activeIndex = $state(0);
  #config: MultiSelectConfig<T>;

  constructor(config: MultiSelectConfig<T>) {
    this.#config = config;
  }

  isChecked(value: T) {
    return this.#config.values().includes(value);
  }

  // A full selection stops more from being ticked; unticking is always allowed.
  isLocked(value: T) {
    return !this.isChecked(value) && this.#config.values().length >= this.#config.max();
  }

  toggle() {
    if (this.open) return this.close();
    this.activeIndex = 0;
    this.open = true;
  }

  close() {
    this.open = false;
  }

  // Values come back in the order of the options, so the result never depends on the order of the clicks.
  choose(index: number) {
    const option = this.#config.options()[index];
    if (!option || this.isLocked(option.value)) return;
    const next = this.#config
      .options()
      .map((item) => item.value)
      .filter((value) => (value === option.value ? !this.isChecked(value) : this.isChecked(value)));
    this.#config.onChange(next);
  }

  onKeydown(event: KeyboardEvent) {
    const result = selectKeyAction(event.key, this.open, this.activeIndex, this.#config.options().length);
    if (result.action === SelectAction.NONE) return;

    event.preventDefault();
    if (result.action === SelectAction.OPEN) {
      this.activeIndex = result.index;
      this.open = true;
    } else if (result.action === SelectAction.MOVE) {
      this.activeIndex = result.index;
    } else if (result.action === SelectAction.CHOOSE) {
      this.choose(result.index);
    } else {
      this.close();
    }
  }

  onWindowClick(event: MouseEvent, root: HTMLElement | undefined) {
    if (this.open && root && !root.contains(event.target as Node)) this.close();
  }
}
