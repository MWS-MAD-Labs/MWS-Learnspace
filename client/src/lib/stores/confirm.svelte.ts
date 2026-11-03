import { ButtonLabel } from "#lib/constants/copy.ts";

export type ConfirmOptions = {
  title: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
};

type ConfirmRequest = Required<ConfirmOptions> & { resolve: (value: boolean) => void };

class ConfirmStore {
  request = $state<ConfirmRequest | null>(null);

  ask(options: ConfirmOptions): Promise<boolean> {
    // A new question cancels one still open.
    this.request?.resolve(false);

    return new Promise((resolve) => {
      this.request = {
        confirmLabel: ButtonLabel.CONFIRM,
        cancelLabel: ButtonLabel.CANCEL,
        ...options,
        resolve,
      };
    });
  }

  answer(value: boolean) {
    this.request?.resolve(value);
    this.request = null;
  }
}

export const confirm = new ConfirmStore();
