import { describe, expect, it } from "bun:test";
import { buildRawMessage, gmailMailerForTests, parseGmailServiceAccountKey, readGmailConfig } from "../lib/mailer";

describe("Gmail mail configuration", () => {
  it("is disabled by default and uses the Gmail-specific key before the Workspace key", () => {
    expect(readGmailConfig({})).toBeNull();
    expect(readGmailConfig({
      GOOGLE_WORKSPACE_ENABLED: true,
      GMAIL_SENDER_EMAIL: " no-reply@millennia21.id ",
      GMAIL_CREDENTIALS_B64: "gmail-key",
      GOOGLE_WORKSPACE_CREDENTIALS_B64: "workspace-key",
    })).toEqual({ sender: "no-reply@millennia21.id", name: "Millennia Central", credentials: "gmail-key" });
  });

  it("uses the Workspace service account as a fallback and accepts a configured sender name", () => {
    expect(readGmailConfig({
      GOOGLE_WORKSPACE_ENABLED: true,
      GOOGLE_WORKSPACE_CREDENTIALS_B64: "workspace-key",
      GMAIL_SENDER_EMAIL: "no-reply@millennia21.id",
      GMAIL_SENDER_NAME: "Learnspace",
    })).toEqual({ sender: "no-reply@millennia21.id", name: "Learnspace", credentials: "workspace-key" });
  });

  it("validates the delegated service account key without exposing the private key in its errors", () => {
    const encoded = Buffer.from(JSON.stringify({
      type: "service_account",
      client_email: "gmail-service@example.iam.gserviceaccount.com",
      private_key: "private-key-test-value",
      project_id: "test-project",
    })).toString("base64");
    expect(parseGmailServiceAccountKey(encoded)).toMatchObject({ client_email: "gmail-service@example.iam.gserviceaccount.com" });
    expect(() => parseGmailServiceAccountKey(Buffer.from(JSON.stringify({ client_email: "bad" })).toString("base64"))).toThrow("invalid or missing client_email or private_key");
    expect(() => parseGmailServiceAccountKey("not-base64-json")).toThrow("not valid base64 JSON");
    expect(() => parseGmailServiceAccountKey(Buffer.from(JSON.stringify({
      client_email: "gmail-service@example.iam.gserviceaccount.com",
      private_key: "private-key-test-value",
      unrecognized_secret: "must-be-rejected",
    })).toString("base64"))).toThrow("invalid or missing client_email or private_key");
  });
});

describe("Gmail API mailer", () => {
  it("builds a base64url MIME message with plain text and HTML bodies", async () => {
    const raw = await buildRawMessage('"Millennia Central" <no-reply@millennia21.id>', {
      to: "parent@example.org",
      subject: "Your sign-in link",
      text: "Plain text message",
      html: "<p>HTML message</p>",
    });

    expect(raw).toMatch(/^[A-Za-z0-9_-]+$/);
    const mime = Buffer.from(raw, "base64url").toString("utf8");
    expect(mime).toContain("To: parent@example.org");
    expect(mime).toContain("Subject: Your sign-in link");
    expect(mime).toContain("no-reply@millennia21.id");
    expect(mime).toContain("text/plain");
    expect(mime).toContain("text/html");
    expect(mime).toContain("Plain text message");
    expect(mime).toContain("HTML message");
  });

  it("passes the built message to the raw sender and propagates delivery failures", async () => {
    const sent: string[] = [];
    await gmailMailerForTests(async (raw) => void sent.push(raw)).send({ to: "parent@example.org", subject: "Subject", text: "Body" });
    expect(sent).toHaveLength(1);
    expect(Buffer.from(sent[0]!, "base64url").toString("utf8")).toContain("Subject: Subject");

    await expect(gmailMailerForTests(async () => { throw new Error("Gmail API unavailable"); })
      .send({ to: "parent@example.org", subject: "Subject", text: "Body" })).rejects.toThrow("Gmail API unavailable");
  });
});
