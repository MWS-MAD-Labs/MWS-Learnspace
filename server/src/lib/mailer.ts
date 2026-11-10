import nodemailer from "nodemailer";
import { isTestEnvironment } from "../constants/environment";
import { env } from "./env";

export type Mail = { to: string; subject: string; text: string; html?: string };

// Mail sent while testing stays here, so no test needs a mail server.
export const testOutbox: Mail[] = [];

const transport = () =>
  nodemailer.createTransport({
    host: env.SMTP_HOST,
    port: env.SMTP_PORT,
    secure: env.SMTP_SECURE,
    // A mail server that does not answer must not hold up the request that asked for the mail.
    connectionTimeout: 5000,
    greetingTimeout: 5000,
    socketTimeout: 10000,
    auth: env.SMTP_USER ? { user: env.SMTP_USER, pass: env.SMTP_PASSWORD } : undefined,
  });

export async function sendMail(mail: Mail) {
  if (isTestEnvironment()) {
    testOutbox.push(mail);
    return;
  }
  if (!env.SMTP_HOST) throw new Error("SMTP_HOST is not set");
  await transport().sendMail({ from: env.SMTP_FROM, ...mail });
}
