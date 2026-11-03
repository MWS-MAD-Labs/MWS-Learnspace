import { TOAST_DURATION_MS, TOAST_MAX_VISIBLE, ToastType } from "#lib/constants/ui.ts";

export type ToastItem = {
  id: number;
  type: ToastType;
  message: string;
};

class ToastStore {
  items = $state<ToastItem[]>([]);
  #nextId = 1;
  #timers = new Map<number, ReturnType<typeof setTimeout>>();

  success(message: string) {
    this.show(ToastType.SUCCESS, message);
  }

  error(message: string) {
    this.show(ToastType.ERROR, message);
  }

  info(message: string) {
    this.show(ToastType.INFO, message);
  }

  show(type: ToastType, message: string) {
    // The same message twice in a row is shown once.
    if (this.items.some((item) => item.type === type && item.message === message)) return;

    const id = this.#nextId++;
    this.items = [...this.items, { id, type, message }];
    this.#timers.set(id, setTimeout(() => this.dismiss(id), TOAST_DURATION_MS[type]));

    const overflow = this.items.length - TOAST_MAX_VISIBLE;
    for (const item of this.items.slice(0, Math.max(0, overflow))) this.dismiss(item.id);
  }

  dismiss(id: number) {
    clearTimeout(this.#timers.get(id));
    this.#timers.delete(id);
    this.items = this.items.filter((item) => item.id !== id);
  }

  clear() {
    for (const id of this.#timers.keys()) clearTimeout(this.#timers.get(id));
    this.#timers.clear();
    this.items = [];
  }
}

export const toast = new ToastStore();
