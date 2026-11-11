// What the mails of Learnspace share: a plain white page with the name of the portal as small text, a title and a body. A
// mail has its words twice, as plain text and as a small page, and the page has only inline styles because mail programs
// drop the rest. Whatever comes from outside goes through escapeHtml.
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

