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
