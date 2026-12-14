// What the mails of Learnspace share: a plain white page with the name of the portal as small text, a title and a body. A
// mail has its words twice, as plain text and as a small page, and the page has only inline styles because mail programs
// drop the rest. Whatever comes from outside goes through escapeHtml.
import { SCHOOL_LETTERHEAD } from "../constants/school";

export const BRAND = "Learnspace";
export const COLOR = { brand: "#7e1518", text: "#09090b", muted: "#71717a", border: "#e4e4e7", box: "#f4f4f5", page: "#ffffff" };

export const escapeHtml = (value: string) => value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");

// Plain white, with the name of the portal as small text: no band of colour.
export function page(title: string, body: string): string {
  return `<!doctype html>
<html lang="en"><body style="margin:0;padding:32px 16px;background:${COLOR.page};font-family:Arial,Helvetica,sans-serif;color:${COLOR.text};">
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:480px;margin:0 auto;">
<tr><td style="padding:0 0 24px;color:${COLOR.brand};font-size:16px;font-weight:bold;">${BRAND}</td></tr>
<tr><td>
<h1 style="margin:0 0 12px;font-size:22px;line-height:1.3;">${escapeHtml(title)}</h1>
${body}
</td></tr>
<tr><td style="padding:24px 0 0;border-top:1px solid ${COLOR.border};color:${COLOR.muted};font-size:12px;">This message was sent by ${BRAND} on behalf of your child's school.</td></tr>
</table>
</body></html>`;
}

export const paragraph = (text: string) => `<p style="margin:0 0 16px;font-size:15px;line-height:1.5;">${text}</p>`;


// The mails to families: the letterhead of the school in maroon with its logo, the band of colours, a body and the address of the school.
// Tables, as mail programs lay out little else. The logo comes from the app as a PNG.
const STRIPES = ["#8e44ad", "#3f51b5", "#2196f3", "#4caf50", "#ffeb3b", "#ff9800", "#e53935"];
const MUTED = "#52525b";

export function schoolPage(args: { logoUrl: string; kicker: string; title: string; body: string; note: string }): string {
  const { logoUrl, kicker, title, body, note } = args;
  const stripes = STRIPES.map((colour) => `<td height="5" style="height:5px;background:${colour};font-size:0;line-height:0;">&nbsp;</td>`).join("");
  return `<!doctype html>
<html lang="en"><body style="margin:0;padding:32px 12px;background:${COLOR.box};font-family:Arial,Helvetica,sans-serif;color:${COLOR.text};">
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:560px;margin:0 auto;background:#ffffff;border:1px solid ${COLOR.border};border-radius:4px;">
<tr><td style="padding:20px 24px;background:${COLOR.brand};border-radius:4px 4px 0 0;">
<table role="presentation" cellspacing="0" cellpadding="0"><tr>
<td style="padding-right:16px;"><img src="${escapeHtml(logoUrl)}" width="51" height="52" alt="" style="display:block;border:0;"></td>
<td><div style="color:#ffffff;font-size:18px;font-weight:bold;letter-spacing:0.5px;">${escapeHtml(SCHOOL_LETTERHEAD.NAME.toUpperCase())}</div>
<div style="padding-top:4px;color:#f4e4e4;font-size:11px;">KINDERGARTEN | ELEMENTARY | JUNIOR HIGH</div></td>
</tr></table>
</td></tr>
<tr><td><table role="presentation" width="100%" cellspacing="0" cellpadding="0"><tr>${stripes}</tr></table></td></tr>
<tr><td style="padding:32px 32px 28px;">
<p style="margin:0 0 16px;color:${COLOR.brand};font-size:13px;font-weight:bold;">${escapeHtml(kicker)}</p>
<h1 style="margin:0 0 16px;font-size:24px;line-height:1.3;">${escapeHtml(title)}</h1>
${body}
</td></tr>
<tr><td style="padding:20px 32px;border-top:1px solid ${COLOR.border};background:#fafafa;color:${MUTED};font-size:12px;line-height:1.5;border-radius:0 0 4px 4px;">
<div><strong style="color:${COLOR.text};">${escapeHtml(SCHOOL_LETTERHEAD.NAME)}</strong> | ${escapeHtml(SCHOOL_LETTERHEAD.WEBSITE)}</div>
<div style="padding-top:6px;">${escapeHtml(SCHOOL_LETTERHEAD.ADDRESS_LINES.join(", "))}</div>
<div style="padding-top:6px;">${escapeHtml(note)}</div>
</td></tr>
</table>
</body></html>`;
}

// The one button of a mail to families, as wide as the text.
export const wideButton = (href: string, label: string) =>
  `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin:0 0 16px;"><tr><td align="center" style="background:${COLOR.brand};border-radius:4px;"><a href="${escapeHtml(href)}" style="display:block;padding:15px 24px;color:#ffffff;font-size:16px;font-weight:bold;text-decoration:none;">${escapeHtml(label)}</a></td></tr></table>`;

export const lead = (html: string) => `<p style="margin:0 0 24px;font-size:15px;line-height:1.6;">${html}</p>`;
export const small = (html: string) => `<p style="margin:0;color:${MUTED};font-size:13px;line-height:1.55;">${html}</p>`;
