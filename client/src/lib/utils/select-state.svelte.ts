import { SelectAction, selectKeyAction, type SelectOption } from "./select";

type SelectStateConfig<T extends string> = {
  options: () => SelectOption<T>[];
  value: () => T | undefined;
  onChoose: (value: T) => void;
};

// Open state and keyboard handling for one Select instance.
export class SelectState<T extends string> {
  open = $state(false);
  activeIndex = $state(0);
  #config: SelectStateConfig<T>;

  constructor(config: SelectStateConfig<T>) {
    this.#config = config;
  }

  #selectedIndex() {
    return Math.max(0, this.#config.options().findIndex((option) => option.value === this.#config.value()));
  }

  toggle() {
    if (this.open) return this.close();
    this.activeIndex = this.#selectedIndex();
    this.open = true;
  }

  close() {
    this.open = false;
  }

  choose(index: number) {
    const option = this.#config.options()[index];
    if (option) this.#config.onChoose(option.value);
    this.close();
  }

  onKeydown(event: KeyboardEvent) {
    const start = this.open ? this.activeIndex : this.#selectedIndex();
    const result = selectKeyAction(event.key, this.open, start, this.#config.options().length);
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
