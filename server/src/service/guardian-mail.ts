import type { Mail } from "../lib/mailer";

import { COLOR, escapeHtml, page, paragraph } from "./mail-layout";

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

export function noticeMail(args: { to: string; subject: string; studentName: string; signInUrl: string }): Mail {
  const { to, subject, studentName, signInUrl } = args;
  const text = `A new progress report about ${studentName} is ready. Sign in with this email address to read it: ${signInUrl}`;
  const html = page(
    "A new report is ready",
    [
      paragraph(`A new progress report about <strong>${escapeHtml(studentName)}</strong> is ready.`),
      paragraph("Sign in with this email address to read it."),
      `<p style="margin:0 0 16px;"><a href="${escapeHtml(signInUrl)}" style="display:inline-block;padding:12px 24px;background:${COLOR.brand};border-radius:8px;color:#ffffff;font-size:15px;font-weight:bold;text-decoration:none;">Sign In</a></p>`,
      `<p style="margin:0;color:${COLOR.muted};font-size:13px;line-height:1.5;">If the button does not work, copy this address into your browser: ${escapeHtml(signInUrl)}</p>`,
    ].join("\n"),
  );
  return { to, subject, text, html };
}

const button = (href: string, label: string) =>
  `<p style="margin:0 0 16px;"><a href="${escapeHtml(href)}" style="display:inline-block;padding:12px 24px;background:${COLOR.brand};border-radius:8px;color:#ffffff;font-size:15px;font-weight:bold;text-decoration:none;">${escapeHtml(label)}</a></p>`;

// "Ana", "Ana and Budi", "Ana, Budi and Cici".
export const nameList = (names: readonly string[]) => (names.length <= 1 ? (names[0] ?? "") : `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`);

// Sent on the day the portal opens, to a family that has a report to read. when is "26 to 30 Oct".
export function periodOpenMail(args: { to: string; subject: string; names: readonly string[]; when: string; signInUrl: string }): Mail {
  const { to, subject, names, when, signInUrl } = args;
  const text = `The report about ${nameList(names)} is ready. You can read it from ${when}. Sign in with this email address: ${signInUrl}`;
  const html = page(
    "Your child's report is ready",
    [
      paragraph(`The report about <strong>${escapeHtml(nameList(names))}</strong> is ready.`),
      paragraph(`You can read it from <strong>${escapeHtml(when)}</strong>.`),
      button(signInUrl, "Sign In"),
      `<p style="margin:0;color:${COLOR.muted};font-size:13px;line-height:1.5;">After this the portal closes until the next reports.</p>`,
    ].join("\n"),
  );
  return { to, subject, text, html };
}

// Sent two days before the portal closes, to a family that has not opened the report yet.
export function periodClosingMail(args: { to: string; subject: string; names: readonly string[]; closesOn: string; signInUrl: string }): Mail {
  const { to, subject, names, closesOn, signInUrl } = args;
  const text = `You have not opened the report about ${nameList(names)} yet. The portal closes on ${closesOn}. Sign in with this email address: ${signInUrl}`;
  const html = page(
    "The portal closes soon",
    [paragraph(`You have not opened the report about <strong>${escapeHtml(nameList(names))}</strong> yet.`), paragraph(`The portal closes on <strong>${escapeHtml(closesOn)}</strong>.`), button(signInUrl, "Sign In")].join("\n"),
  );
  return { to, subject, text, html };
}
