import type { Mail } from "../lib/mailer";

import { GUARDIAN_MAIL_LOGO_PATH } from "../constants/guardian-auth";
import { env } from "../lib/env";
import { monthLabel } from "../utils/narrative-tokens";
import { COLOR, escapeHtml, lead, page, paragraph, schoolPage, small, wideButton } from "./mail-layout";

export { escapeHtml };

export function codeMail(args: { to: string; subject: string; code: string; minutes: number }): Mail {
  const { to, subject, code, minutes } = args;
  const text = `Your Learnspace sign-in code is ${code}. It is valid for ${minutes} minutes. If you did not ask for it, you can ignore this message.`;
  const html = page(
    "Your sign-in code",
    [
      paragraph("Enter this code on the sign-in page to read your child's reports."),
      `<p style="margin:0 0 16px;padding:20px 16px;background:${COLOR.box};border:1px solid ${COLOR.border};border-radius:8px;text-align:center;font-size:36px;font-weight:bold;letter-spacing:10px;">${escapeHtml(code)}</p>`,
      paragraph(`The code is valid for ${minutes} minutes.`),
      `<p style="margin:0;color:${COLOR.muted};font-size:13px;line-height:1.5;">If you did not ask for it, you can ignore this message. Nobody can sign in without the code.</p>`,
    ].join("\n"),
  );
  return { to, subject, text, html };
}

// "Ana", "Ana and Budi", "Ana, Budi and Cici".
export const nameList = (names: readonly string[]) => (names.length <= 1 ? (names[0] ?? "") : `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`);

// A child as the mails name them: in full, and by the name the school calls them.
export type MailChild = { full: string; first: string };

// What a mail about one report says: the line above the title, and what the report is, after "Dear Parents,".
export type ReportNotice = { kicker: string; child: MailChild; about: string };

export const progressNotice = (child: MailChild): ReportNotice => ({ kicker: "Progress Report", child, about: `a new progress report about ${child.first} is ready.` });

// month is "2026-12".
export const monthlyNotice = (child: MailChild, className: string, month: string): ReportNotice => ({
  kicker: `Monthly Report · ${monthLabel(month)}`,
  child,
  about: `the teachers of ${className} have finished the ${monthLabel(month).split(" ")[0]} report for ${child.first}. It covers what the class learned this month, ${child.first}'s highlights, and how you can support your child at home.`,
});

export const midSemesterNotice = (child: MailChild, className: string): ReportNotice => ({
  kicker: "Mid Semester Report",
  child,
  about: `the teachers of ${className} have finished the Mid Semester report for ${child.first}.`,
});

// "30 December 2026" from "2026-12-30".
const longDate = (isoDate: string) => `${Number(isoDate.slice(8, 10))} ${monthLabel(isoDate)}`;
const logoUrl = () => `${env.APP_BASE_URL}${GUARDIAN_MAIL_LOGO_PATH}`;

const footNote = (children: readonly MailChild[]) =>
  `You receive this because you are a guardian of ${nameList(children.map((child) => child.full))}. Please do not forward this email: the button opens your ${children.length > 1 ? "children's reports" : "child's report"}.`;

// The mail that tells a guardian a report was shared with them. link signs in this address alone.
export function noticeMail(args: { to: string; subject: string; notice: ReportNotice; link: string }): Mail {
  const { to, subject, notice, link } = args;
  const title = `${notice.child.full}'s report is ready`;
  const text = `${title}\n\nDear Parents, ${notice.about}\n\nRead the report: ${link}`;
  const html = schoolPage({
    logoUrl: logoUrl(),
    kicker: notice.kicker,
    title,
    body: [lead(`Dear Parents, ${escapeHtml(notice.about)}`), wideButton(link, "Read the Report")].join("\n"),
    note: footNote([notice.child]),
  });
  return { to, subject, text, html };
}

const readLabel = (children: readonly MailChild[]) => (children.length > 1 ? "Read the Reports" : "Read the Report");

// Sent on the day the portal opens, to a family that has a report to read. when is "26 to 30 Oct", closesOn "2026-10-30".
export function periodOpenMail(args: { to: string; subject: string; children: readonly MailChild[]; when: string; closesOn: string; link: string }): Mail {
  const { to, subject, children, when, closesOn, link } = args;
  const title = children.length > 1 ? `Reports for ${nameList(children.map((child) => child.first))} are ready` : `${children[0]!.first}'s report is ready`;
  const reports = `${children.length > 1 ? "the reports" : "the report"} for ${nameList(children.map((child) => child.full))}`;
  const text = `${title}\n\nDear Parents, the Family Portal is open from ${when}. You can read ${reports} there.\n\n${readLabel(children)}: ${link}\n\nIt works until the portal closes on ${longDate(closesOn)}.`;
  const html = schoolPage({
    logoUrl: logoUrl(),
    kicker: `Family Portal · Open ${when}`,
    title,
    body: [
      lead(`Dear Parents, the Family Portal is open from <strong>${escapeHtml(when)}</strong>. You can read ${escapeHtml(reports)} there.`),
      wideButton(link, readLabel(children)),
      small(`It works until the portal closes on <strong style="color:${COLOR.text};">${escapeHtml(longDate(closesOn))}</strong>. The portal then stays closed until the next reports.`),
    ].join("\n"),
    note: footNote(children),
  });
  return { to, subject, text, html };
}

// Sent before the portal closes, to a family that has not opened a report yet. daysLeft counts the days after today it is still open.
export function periodClosingMail(args: { to: string; subject: string; children: readonly MailChild[]; closesOn: string; daysLeft: number; link: string }): Mail {
  const { to, subject, children, closesOn, daysLeft, link } = args;
  const title = daysLeft <= 0 ? "Last day to read the reports" : `${daysLeft === 1 ? "One day" : `${daysLeft} days`} left to read the reports`;
  const reports = `${children.length > 1 ? "the reports" : "the report"} for ${nameList(children.map((child) => child.full))}`;
  const closes = `${Number(closesOn.slice(8, 10))} ${monthLabel(closesOn).split(" ")[0]}`;
  const text = `${title}\n\nDear Parents, you have not opened ${reports} yet. The Family Portal closes on ${closes}.\n\n${readLabel(children)}: ${link}`;
  const html = schoolPage({
    logoUrl: logoUrl(),
    kicker: `Family Portal · Closes ${closes}`,
    title,
    body: [lead(`Dear Parents, you have not opened ${escapeHtml(reports)} yet. The Family Portal closes on <strong>${escapeHtml(closes)}</strong>.`), wideButton(link, readLabel(children))].join("\n"),
    note: footNote(children),
  });
  return { to, subject, text, html };
}
