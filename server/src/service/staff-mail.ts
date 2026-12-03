import type { Mail } from "../lib/mailer";
import { COLOR, escapeHtml, page, paragraph } from "./mail-layout";

export type OwedStudent = { name: string; weeks: readonly string[] };

// Sent to a teacher before the day the notes for the reports are due, with each student and the weeks still empty.
export function deadlineMail(args: { to: string; subject: string; deadline: string; students: readonly OwedStudent[]; appUrl: string }): Mail {
  const { to, subject, deadline, students, appUrl } = args;
  const lines = students.map((student) => `${student.name}: ${student.weeks.join(", ")}`);
  const text = `The notes for the reports are due on ${deadline}. Still empty:\n${lines.join("\n")}\n${appUrl}`;
  const rows = students.map((student) => `<li style="margin:0 0 8px;"><strong>${escapeHtml(student.name)}</strong><br /><span style="color:${COLOR.muted};">${escapeHtml(student.weeks.join(", "))}</span></li>`).join("");
  const html = page(
    `Notes are due ${deadline}`,
    [paragraph("These weeks still have no submitted notes. The reports are made from them."), `<ul style="margin:0 0 16px;padding-left:20px;font-size:15px;line-height:1.5;">${rows}</ul>`].join("\n"),
  );
  return { to, subject, text, html };
}

export type SentBackPart = { student: string; part: string };

// Sent to a teacher when the editor sends back what they wrote for a student on its own: which parts, why, and where to look.
export function editSentBackMail(args: { to: string; editor: string; comment: string; parts: readonly SentBackPart[]; appUrl: string }): Mail {
  const { to, editor, comment, parts, appUrl } = args;
  const lines = parts.map((part) => `${part.student}: ${part.part}`);
  const text = `${editor} sent back what you wrote for a student. It is back to the words of the narrative.\n${lines.join("\n")}\nWhy: ${comment}\n${appUrl}`;
  const rows = parts.map((part) => `<li style="margin:0 0 8px;"><strong>${escapeHtml(part.student)}</strong><br /><span style="color:${COLOR.muted};">${escapeHtml(part.part)}</span></li>`).join("");
  const html = page(
    "A part was sent back",
    [
      paragraph(`${escapeHtml(editor)} sent back what you wrote for a student. It is back to the words of the narrative.`),
      `<ul style="margin:0 0 16px;padding-left:20px;font-size:15px;line-height:1.5;">${rows}</ul>`,
      paragraph(`<strong>Why:</strong> ${escapeHtml(comment)}`),
      paragraph(`<a href="${escapeHtml(appUrl)}" style="color:${COLOR.brand};">Open the narrative</a>`),
    ].join(""),
  );
  return { to, subject: "A part you wrote for a student was sent back", text, html };
}
