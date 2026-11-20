import { DEFAULT_PAGE_SIZE, type PageSize } from "#lib/constants/ui.ts";

// Which page of a list kept in the browser is shown, and how many rows a page holds. Until a page is chosen the list opens on its
// last page (for a list that grows at the end) or its first, and a page that is gone when the list gets shorter falls back by itself.
export class ListPageState {
  size = $state<PageSize>(DEFAULT_PAGE_SIZE);
  chosen = $state<number | null>(null);
  readonly #opensOnLast: boolean;

  constructor(opensOnLast: boolean) {
    this.#opensOnLast = opensOnLast;
  }

  // The rows of a page as a number; the size is kept as the value the pagination reads.
  get perPage(): number {
    return Number(this.size);
  }

  at(total: number): number {
    const pages = Math.max(1, Math.ceil(total / this.perPage));
    return Math.min(this.chosen ?? (this.#opensOnLast ? pages : 1), pages);
  }

  go(page: number) {
    this.chosen = page;
  }

  setSize(size: PageSize) {
    this.size = size;
    this.chosen = null;
  }
}
