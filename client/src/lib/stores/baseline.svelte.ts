// Tells whether a value differs from how it was when the baseline was last taken, so a Save button can stay off
// until there is something to save. Take the baseline when the form is opened or loaded, and again after a save.
export class Baseline<T> {
  #snapshot = $state("");
  readonly #current: () => T;
  constructor(current: () => T) {
    this.#current = current;
    this.#snapshot = JSON.stringify(current());
  }

  // Reads state, so a $derived that uses it follows every change.
  get dirty() {
    return JSON.stringify(this.#current()) !== this.#snapshot;
  }

  reset() {
    this.#snapshot = JSON.stringify(this.#current());
  }
}
