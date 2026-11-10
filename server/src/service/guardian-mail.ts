import type { Mail } from "../lib/mailer";

// The two mails a guardian gets. A mail has its words twice, as plain text and as a small page, and the page has only
// inline styles because mail programs drop the rest. Whatever comes from outside goes through escapeHtml.
const BRAND = "Learnspace";
const COLOR = { brand: "#7e1518", text: "#09090b", muted: "#71717a", border: "#e4e4e7", soft: "#f5e7e8", page: "#f4f4f5" };

export const escapeHtml = (value: string) => value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");

function page(title: string, body: string): string {
  return `<!doctype html>
<html lang="en"><body style="margin:0;padding:24px;background:${COLOR.page};font-family:Arial,Helvetica,sans-serif;color:${COLOR.text};">
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:480px;margin:0 auto;background:#ffffff;border:1px solid ${COLOR.border};border-radius:12px;overflow:hidden;">
<tr><td style="background:${COLOR.brand};padding:16px 24px;color:#ffffff;font-size:18px;font-weight:bold;">${BRAND}</td></tr>
<tr><td style="padding:24px;">
<h1 style="margin:0 0 12px;font-size:20px;">${escapeHtml(title)}</h1>
${body}
</td></tr>
<tr><td style="padding:16px 24px;border-top:1px solid ${COLOR.border};color:${COLOR.muted};font-size:12px;">This message was sent by ${BRAND} on behalf of your child's school.</td></tr>
</table>
</body></html>`;
}

const paragraph = (text: string) => `<p style="margin:0 0 16px;font-size:15px;line-height:1.5;">${text}</p>`;

export function codeMail(args: { to: string; subject: string; code: string; minutes: number }): Mail {
  const { to, subject, code, minutes } = args;
  const text = `Your Learnspace sign-in code is ${code}. It is valid for ${minutes} minutes. If you did not ask for it, you can ignore this message.`;
  const html = page(
    "Your sign-in code",
    [
      paragraph("Enter this code on the sign-in page to read your child's reports."),
      `<p style="margin:0 0 16px;padding:16px;background:${COLOR.soft};border-radius:8px;text-align:center;font-size:32px;font-weight:bold;letter-spacing:8px;">${escapeHtml(code)}</p>`,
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
