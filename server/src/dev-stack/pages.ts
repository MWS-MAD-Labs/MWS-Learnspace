import { Scenario, StackPath } from "./constants";
import { DEV_ACTORS, type DevActor } from "./actors";
import type { DevWorld } from "./world";

const escapeHtml = (value: string) => value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

const STYLE = `
  body { margin: 2rem auto; max-width: 64rem; padding: 0 1rem; font: 15px/1.5 system-ui, sans-serif; color: #09090b; }
  h1 { font-size: 1.4rem; margin-bottom: .25rem; } p.lead { color: #71717a; margin-top: 0; }
  table { width: 100%; border-collapse: collapse; margin-top: 1rem; }
  th, td { padding: .5rem .6rem; border-bottom: 1px solid #e4e4e7; text-align: left; vertical-align: top; }
  th { font-size: .8rem; color: #71717a; font-weight: 600; }
  a.actor { font-weight: 600; color: #7e1518; text-decoration: none; } a.actor:hover { text-decoration: underline; }
  .perm { display: inline-block; margin: 0 .25rem .25rem 0; padding: 0 .4rem; border-radius: 4px; background: #f4f4f5; font-size: .75rem; }
  .none { color: #8f2f33; } .note { padding: .6rem .8rem; border: 1px solid #e4e4e7; border-left: 3px solid #25638e; border-radius: 6px; margin: 1rem 0; }
  nav a { margin-right: 1rem; } form { display: inline; } button { font: inherit; padding: .35rem .7rem; border: 1px solid #d4d4d8; border-radius: 6px; background: #fff; cursor: pointer; }
  button:hover { background: #f4f4f5; } .warn { color: #7a5311; }
`;

const shell = (title: string, body: string) =>
  `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${escapeHtml(title)}</title><style>${STYLE}</style></head><body>${body}</body></html>`;

const html = (value: string) => new Response(value, { headers: { "Content-Type": "text/html; charset=utf-8" } });

const permissionTags = (actor: DevActor) =>
  actor.entitled
    ? actor.permissions.map((key) => `<span class="perm">${escapeHtml(key.replace("learnspace.", ""))}</span>`).join("")
    : '<span class="none">no Learnspace access: Learnspace must turn this person away</span>';

// Pick who to be. One click signs in, with no Google account.
export function pickerPage(returnUrl: string, signedInAs: DevActor | null): Response {
  const rows = DEV_ACTORS.map((actor) => {
    const link = `${StackPath.LOGIN}?actor=${encodeURIComponent(actor.id)}&return=${encodeURIComponent(returnUrl)}`;
    return `<tr><td>${escapeHtml(actor.code)}</td><td><a class="actor" href="${escapeHtml(link)}">${escapeHtml(actor.name)}</a><br><small>${escapeHtml(actor.email)}</small></td><td>${escapeHtml(actor.role)}</td><td>${permissionTags(actor)}</td><td>${escapeHtml(actor.covers)}</td></tr>`;
  }).join("");
  const current = signedInAs ? `<div class="note">Signed in as <strong>${escapeHtml(signedInAs.name)}</strong>. <a href="${StackPath.LOGOUT}">Sign out</a></div>` : "";
  return html(
    shell(
      "Dev stack",
      `<h1>Dev stack: sign in as</h1><p class="lead">A stand-in for Hub and Central. Pick a person and you are signed in to Learnspace. Letters match docs/uat.md.</p>
      <nav><a href="${StackPath.HOME}">People</a><a href="${StackPath.SCENARIOS}">Change Central</a></nav>${current}
      <table><thead><tr><th>Code</th><th>Person</th><th>Role</th><th>Permissions</th><th>Used in</th></tr></thead><tbody>${rows}</tbody></table>`,
    ),
  );
}

const SCENARIO_BUTTONS: readonly { scenario: Scenario; label: string; hint: string }[] = [
  { scenario: Scenario.MOVE_STUDENT, label: "Move a student to Grade 1 Beta", hint: "UAT-22: a student changes class, effective today." },
  { scenario: Scenario.REMOVE_STUDENT, label: "Remove a student from Grade 1 Beta", hint: "UAT-23: a student leaves the school." },
  { scenario: Scenario.ADD_STUDENT, label: "Add a student to Grade 1 Alpha", hint: "A new student appears at the next sync." },
  { scenario: Scenario.MOVE_SUPPORT, label: "Move a support student from Guru SE to Guru SE 2", hint: "UAT-14, 31: who supports whom changes." },
  { scenario: Scenario.REVOKE_RECORD, label: "Take attendance.record away from Wali Kelas", hint: "UAT-02, 03: access changes without a new login." },
  { scenario: Scenario.RESET, label: "Put everything back", hint: "Central goes back to how the stack started." },
];

// Buttons that change the fake Central. Learnspace sees the change at its next sync.
export function scenariosPage(world: DevWorld, message: string | null): Response {
  const counts = world.data.classes.map((klass) => `${escapeHtml(klass.class_name)}: ${world.data.students.filter((student) => student.current_class_id === klass.class_id).length}`).join(" · ");
  const rows = SCENARIO_BUTTONS.map(
    (item) =>
      `<tr><td><form method="post" action="${StackPath.SCENARIOS}"><input type="hidden" name="scenario" value="${item.scenario}"><button type="submit">${escapeHtml(item.label)}</button></form></td><td>${escapeHtml(item.hint)}</td></tr>`,
  ).join("");
  return html(
    shell(
      "Change Central",
      `<h1>Change Central</h1><p class="lead">These change the fake Central in memory. Then run <code>bun run uat:sync</code> so Learnspace sees it.</p>
      <nav><a href="${StackPath.HOME}">People</a><a href="${StackPath.SCENARIOS}">Change Central</a></nav>
      ${message ? `<div class="note" role="status">${escapeHtml(message)}</div>` : ""}
      <p><strong>Students now:</strong> ${counts}, ${world.data.students.filter((student) => student.current_class_id === null).length} without a class.</p>
      <table><tbody>${rows}</tbody></table>`,
    ),
  );
}

