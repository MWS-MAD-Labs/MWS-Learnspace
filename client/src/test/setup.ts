import "@testing-library/jest-dom/vitest";
import { vi } from "vitest";

// The env module of SvelteKit only exists in the dev server; tests get the same values.
vi.mock("$app/env/public", () => ({ PUBLIC_APP_BASE_PATH: "", PUBLIC_HUB_BASE_URL: "http://hub.test" }));

// jsdom has no modal dialog support.
HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) {
  this.open = true;
};
HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) {
  this.open = false;
};

// jsdom has no layout, so nothing resizes. Charts read their width through bind:clientWidth, which needs this.
globalThis.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
};
