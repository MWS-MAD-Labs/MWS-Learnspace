# Project Rules

## Codebase context

- For codebase questions, first run `graphify query "<question>"` when `graphify-out/graph.json` exists.
- Use `graphify path "<A>" "<B>"` for relationships.
- Use `graphify explain "<concept>"` for focused concepts.
- If `graphify-out/wiki/index.md` exists, use it for broad navigation instead of raw source browsing.
- Read `graphify-out/GRAPH_REPORT.md` only for broad architecture review or when query, path, or explain do not provide enough context.
- If Graphify is unavailable, state that limitation and use the repository source directly.

## Git and workflow

- Never run `git push`. Push is performed by the user.
- GitHub branches are only `master` and `staging`.
- Work branches are created locally from `staging` and deleted after merging.
- Commit messages must not contain `Co-Authored-By` or any AI attribution.
- Work on one feature per step: API contract, validation, service, tests, then user review.
- Do not make destructive changes without explicit authorization.

## Documentation

- Read this file before modifying the codebase.
- Write every project note or important handoff item in `docs/notes.md`.
- Mark completed notes with `[x]` and the date.
- Do not create temporary files in the repository without user confirmation.

## General implementation

- Use enums for fixed values. Do not use raw strings for fixed-value domains.
- Every user-provided or API-provided field must have a validation limit.
- Add or update the corresponding limits in `server/src/constants/limits.ts`.
- Keep server and client validation limits aligned.
- All `.env` values must use double quotes.
- Do not fabricate data when the repository or requirements are unclear. State the uncertainty and ask for direction when it materially changes the implementation.

## Server rules

- Validation uses strict Zod schemas.
- A strict schema must reject unknown fields.
- Keep API contracts explicit and version-safe.
- Within a transaction, execute one query at a time.
- Do not use `Promise.all` with the transaction client.
- Do not use deeply nested `include` statements with multiple sibling relations in a transaction.
- Read complete response data after the transaction finishes.
- Add server tests for new contracts, permissions, validation, persistence, and edge cases.
- Tests must not depend on local development data. Follow `docs/server/testing.md` when that file exists.

## Client rules

- `.svelte` files are for presentation.
- Put state, derived logic, transformations, and business rules in `.ts` files.
- Put reusable UI primitives in `client/src/lib/components/ui`.
- Validate on both client and server with the same limits.
- Put visibility rules in `.ts` utilities where possible.
- Menus, tabs, buttons, and page sections must only appear for users who are related to their content.
- If only one tab remains, do not show a tab row.
- Direct URLs must redirect when the requested tab or section is not available.
- Add permission-matrix tests for visibility rules.
- Table cells with multiple structured values must use a count that opens a `ListPopover`. Do not concatenate structured sub-values with commas.
- Use Title Case for buttons, tabs, menus, dialog titles, and badges.
- A table cell contains one value and does not combine a primary value with a secondary value.
- Free-text inputs must show a character counter in the form `n/max`.
- Disable buttons that cannot have an effect.
- Save must be disabled when there are no changes, using the store baseline.
- Confirmation actions must be disabled when the required reason or input is missing.
- Actions that materially pull back or change state, such as Back to Draft and Reopen, must ask for confirmation.
- Card actions in the top-right corner may use `IconButton` only when the tooltip fully explains the action.
- Before designing anything new, reuse the existing components, tables, and patterns (Report, Classes).
- In student tables, only the student name is a link.
- Add buttons use `AddButton` (outline, a plus and the word "Add", the full name in the tooltip) at the right end of the heading row.
- Each input has one character counter.
- The table cell rule is tested in `table-cell-rules.test.ts`; the visibility rules in `visibility-rules.test.ts`.

## Communication and review

- Do not automatically agree with a user statement.
- Evaluate proposals critically and identify the most important weaknesses first.
- Fact-check claims when the necessary source is available.
- Clearly separate facts, assumptions, and recommendations.
- State opposing considerations and alternatives when they materially affect the decision.
- State limits and uncertainty plainly.
- Keep responses direct and concise.

## Formatting

- Do not use em dashes in project text, comments, or documentation.
- Prefer plain language.
- Do not add decorative formatting that does not improve clarity.
