import { auth, gmail } from "@googleapis/gmail";
import nodemailer from "nodemailer";
import { z } from "zod";
import { isTestEnvironment } from "../constants/environment";
import { LIMITS } from "../constants/limits";
import { env } from "./env";

export type Mail = { to: string; subject: string; text: string; html?: string };
export type Mailer = { enabled: boolean; send(mail: Mail): Promise<void> };
export type GmailConfig = { sender: string; name: string; credentials: string };
export type RawSender = (raw: string) => Promise<void>;
type GmailEnvironment = {
  GOOGLE_WORKSPACE_ENABLED?: boolean;
  GOOGLE_WORKSPACE_CREDENTIALS_B64?: string;
  GMAIL_CREDENTIALS_B64?: string;
  GMAIL_SENDER_EMAIL?: string;
  GMAIL_SENDER_NAME?: string;
};

// Tests and local test suites use an in-memory delivery sink. No test sends through Google.
export const testOutbox: Mail[] = [];

export function readGmailConfig(values: GmailEnvironment = env): GmailConfig | null {
  if (values.GOOGLE_WORKSPACE_ENABLED !== true) return null;
  const sender = values.GMAIL_SENDER_EMAIL?.trim() ?? "";
  const credentials = values.GMAIL_CREDENTIALS_B64?.trim() || values.GOOGLE_WORKSPACE_CREDENTIALS_B64?.trim() || "";
  if (!sender || !credentials) return null;
  const name = values.GMAIL_SENDER_NAME?.trim() || "Millennia Central";
  return { sender, name, credentials };
}

const keySchema = z.object({
  type: z.literal("service_account").optional(),
  project_id: z.string().max(255).optional(),
  private_key_id: z.string().max(255).optional(),
  client_email: z.email().max(LIMITS.EMAIL_MAX),
  private_key: z.string().min(1).max(8192),
  client_id: z.string().max(255).optional(),
  auth_uri: z.url().max(2048).optional(),
  token_uri: z.url().max(2048).optional(),
  auth_provider_x509_cert_url: z.url().max(2048).optional(),
  client_x509_cert_url: z.url().max(2048).optional(),
  universe_domain: z.string().max(255).optional(),
}).strict();

enum GmailScope {
  SEND = "https://www.googleapis.com/auth/gmail.send",
}

export function parseGmailServiceAccountKey(encoded: string) {
  let parsed: unknown;
  try {
    parsed = JSON.parse(Buffer.from(encoded, "base64").toString("utf8"));
  } catch {
    throw new Error("Google service account credentials are not valid base64 JSON");
  }
  const key = keySchema.safeParse(parsed);
  if (!key.success) throw new Error("Google service account credentials are invalid or missing client_email or private_key");
  return key.data;
}

const rawBuilder = nodemailer.createTransport({ streamTransport: true, buffer: true });

// Nodemailer builds the RFC message and attachments; Gmail API sends the resulting message.
export async function buildRawMessage(from: string, mail: Mail): Promise<string> {
  const built = await rawBuilder.sendMail({ from, ...mail });
  return Buffer.from(built.message as Buffer).toString("base64url");
}

class GmailApiMailer implements Mailer {
  readonly enabled = true;

  constructor(private readonly from: string, private readonly sendRaw: RawSender) {}

  async send(mail: Mail): Promise<void> {
    await this.sendRaw(await buildRawMessage(this.from, mail));
  }
}

class MemoryMailer implements Mailer {
  readonly enabled = true;
  async send(mail: Mail): Promise<void> {
    testOutbox.push(mail);
  }
}

const disabled: Mailer = {
  enabled: false,
  async send() {
    throw new Error("Google Workspace email is not enabled");
  },
};

function gmailRawSender(config: GmailConfig): RawSender {
  const key = parseGmailServiceAccountKey(config.credentials);
  const client = gmail({
    version: "v1",
    auth: new auth.JWT({ email: key.client_email, key: key.private_key, scopes: [GmailScope.SEND], subject: config.sender }),
  });
  return async (raw) => {
    const response = await client.users.messages.send({ userId: "me", requestBody: { raw } });
    if (!response.data.id) throw new Error("Gmail API did not return a message ID");
  };
}

let cached: Mailer | null = null;
let testMailer: Mailer | null = null;

export function gmailMailerForTests(sendRaw: RawSender, from = '"Millennia Central" <no-reply@millennia21.id>'): Mailer {
  return new GmailApiMailer(from, sendRaw);
}

export function setMailerForTests(mailer: Mailer | null): void {
  testMailer = mailer;
}

export function getMailer(): Mailer {
  if (testMailer) return testMailer;
  if (isTestEnvironment()) return new MemoryMailer();
  if (cached) return cached;
  const config = readGmailConfig();
  if (!config) return disabled;
  cached = new GmailApiMailer(`${JSON.stringify(config.name)} <${config.sender}>`, gmailRawSender(config));
  return cached;
}

export async function sendMail(mail: Mail): Promise<void> {
  await getMailer().send(mail);
}
