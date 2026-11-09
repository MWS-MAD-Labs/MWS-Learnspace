import { z } from "zod";
import type { CentralPath } from "../constants/central";
import { LIMITS } from "../constants/limits";
import { CentralHttpClient } from "../lib/central-http";

export class AcademicSyncValidationError extends Error {}

const MAX_LISTED_PROBLEMS = 5;

// "data.*.workforce_member.person_id: Invalid input ... (3 items)". The same problem on many
// items is listed once, so one broken answer never floods the log.
export function describeIssues(issues: z.core.$ZodIssue[]): string {
  const counts = new Map<string, number>();
  for (const issue of issues) {
    const path = issue.path.map((part) => (typeof part === "number" ? "*" : String(part))).join(".");
    const text = path ? `${path}: ${issue.message}` : issue.message;
    counts.set(text, (counts.get(text) ?? 0) + 1);
  }
  const lines = [...counts].map(([text, count]) => (count > 1 ? `${text} (${count} items)` : text));
  const rest = lines.length - MAX_LISTED_PROBLEMS;
  return [...lines.slice(0, MAX_LISTED_PROBLEMS), ...(rest > 0 ? [`and ${rest} more`] : [])].join("; ");
}

// source names the Central endpoint (and page) in the error, so a failed sync says where to look.
export function parseCentral<T extends z.ZodType>(schema: T, body: unknown, source: string): z.infer<T> {
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    throw new AcademicSyncValidationError(`Central ${source}: ${describeIssues(parsed.error.issues)}`);
  }
  return parsed.data;
}

const pagingSchema = (maxPages: number) => z.object({
  total_page: z.number().int().min(0).max(maxPages),
  total_item: z.number().int().min(0),
});

// Reads every page of a Central list. A list that changes between pages fails
// the sync, so a half-read list is never written.
export async function fetchAllPages<T extends z.ZodType>(path: CentralPath, itemSchema: T, maxPages: number = LIMITS.CENTRAL_PAGES_MAX): Promise<z.infer<T>[]> {
  const pageSchema = z.object({ data: z.array(itemSchema).max(LIMITS.CENTRAL_PAGE_SIZE), paging: pagingSchema(maxPages) });
  const items: z.infer<T>[] = [];
  let expected = 0;

  for (let page = 1; ; page += 1) {
    const response = await CentralHttpClient.get(path, { page, size: LIMITS.CENTRAL_PAGE_SIZE });
    const body = parseCentral(pageSchema, response, `${path} page ${page}`);
    if (page === 1) expected = body.paging.total_item;
    items.push(...body.data);
    if (page >= body.paging.total_page) break;
  }

  if (items.length !== expected) throw new AcademicSyncValidationError(`Central ${path} changed during sync`);
  return items;
}
