import { SortDirection } from "#lib/constants/ui.ts";

export type SortState = { key: string; direction: SortDirection } | null;

export type PageSlice<T> = {
  rows: T[];
  page: number;
  totalPages: number;
  total: number;
  // 1-based positions of the first and last row shown, 0 when empty.
  start: number;
  end: number;
};

const normalize = (value: string) => value.trim().toLocaleLowerCase();

// Keeps rows where any of the given texts contains the query, ignoring case.
export function filterRows<T>(rows: readonly T[], query: string, texts: (row: T) => string[]): T[] {
  const needle = normalize(query);
  if (!needle) return [...rows];
  return rows.filter((row) => texts(row).some((text) => normalize(text).includes(needle)));
}

// Empty values always go last, whichever way the column is sorted.
export function sortRows<T>(rows: readonly T[], sort: SortState, value: (row: T, key: string) => string): T[] {
  if (!sort) return [...rows];
  const factor = sort.direction === SortDirection.ASC ? 1 : -1;
  return [...rows].sort((left, right) => {
    const a = value(left, sort.key);
    const b = value(right, sort.key);
    if (!a || !b) return a === b ? 0 : a ? -1 : 1;
    return factor * a.localeCompare(b, undefined, { numeric: true, sensitivity: "base" });
  });
}

// A new column starts ascending; the same column flips.
export function nextSort(current: SortState, key: string): SortState {
  if (current?.key !== key) return { key, direction: SortDirection.ASC };
  return { key, direction: current.direction === SortDirection.ASC ? SortDirection.DESC : SortDirection.ASC };
}

// The page is clamped, so a shorter list after a search never shows an empty page.
export function paginate<T>(rows: readonly T[], page: number, pageSize: number): PageSlice<T> {
  const total = rows.length;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const current = Math.min(Math.max(1, page), totalPages);
  const offset = (current - 1) * pageSize;
  const shown = rows.slice(offset, offset + pageSize);
  return {
    rows: shown,
    page: current,
    totalPages,
    total,
    start: shown.length > 0 ? offset + 1 : 0,
    end: offset + shown.length,
  };
}

// One page of rows kept in the browser. A page past the end falls back to the last one, so a delete never leaves it empty.
export function pageOf<T>(rows: readonly T[], page: number, size: number): PageSlice<T> {
  const totalPages = Math.max(1, Math.ceil(rows.length / size));
  const current = Math.min(Math.max(page, 1), totalPages);
  const from = (current - 1) * size;
  const shown = rows.slice(from, from + size);
  return { rows: shown, page: current, totalPages, total: rows.length, start: shown.length === 0 ? 0 : from + 1, end: from + shown.length };
}
