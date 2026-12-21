import "dotenv/config";
import { z } from "zod";
import { LIMITS } from "../constants/limits";

const url = () => z.url().transform((value) => value.replace(/\/+$/, ""));

// Central is given as its internal API address, as Central shows it (".../api/internal"); an origin alone gets the path added.
export const centralOrigin = (value: string) => value.trim().replace(/\/+$/, "").replace(/\/api\/internal$/, "");
export const centralInternalUrl = (value: string) => `${centralOrigin(value)}/api/internal`;

const envSchema = z.object({
  // Public address of the app. The client serves /api from the same origin.
  APP_BASE_URL: url(),
  HUB_BASE_URL: url(),
  HUB_ACCESS_COOKIE_NAME: z.string().min(1).max(64),
  HUB_SSO_APP_ID: z.string().min(1).max(64),
  CENTRAL_API_BASE_URL: z.url().transform(centralInternalUrl),
  CENTRAL_API_TOKEN: z.string().max(512),
  CENTRAL_ORGANIZATION_ID: z.string().max(64),
  // Guardian and report email uses the delegated Gmail API service account, never SMTP.
  GOOGLE_WORKSPACE_ENABLED: z.enum(["true", "false"]).default("false").transform((value) => value === "true"),
  GOOGLE_WORKSPACE_ADMIN_SUBJECT: z.preprocess((value) => value === "" ? undefined : value, z.email().max(LIMITS.GOOGLE_WORKSPACE_SUBJECT_MAX).optional()),
  GOOGLE_WORKSPACE_CREDENTIALS_B64: z.string().max(LIMITS.GOOGLE_CREDENTIALS_B64_MAX).optional(),
  GMAIL_CREDENTIALS_B64: z.string().max(LIMITS.GOOGLE_CREDENTIALS_B64_MAX).optional(),
  GMAIL_SENDER_EMAIL: z.preprocess((value) => value === "" ? undefined : value, z.email().max(LIMITS.EMAIL_MAX).optional()),
  GMAIL_SENDER_NAME: z.string().max(LIMITS.GMAIL_SENDER_NAME_MAX).optional(),
  // Where private files are kept: a folder nobody serves. Left out, a folder in the working directory (a folder of the system in tests).
  PRIVATE_MEDIA_ROOT: z.string().min(1).max(255).optional(),
  // An object store (MinIO) for the same files. With MINIO_ENDPOINT the files go there, without it to the folder above.
  MINIO_ENDPOINT: z.string().min(1).max(255).optional(),
  MINIO_PORT: z.coerce.number().int().min(1).max(65535).default(9000),
  MINIO_USE_SSL: z.enum(["true", "false"]).default("false").transform((value) => value === "true"),
  MINIO_ACCESS_KEY: z.string().max(255).default(""),
  MINIO_SECRET_KEY: z.string().max(255).default(""),
  MINIO_BUCKET: z.string().min(3).max(63).default("mws-learnspace"),
  CENTRAL_SYNC_INTERVAL_MINUTES: z.coerce.number().int().min(0).max(1440).default(30),
}).superRefine((value, context) => {
  if (!value.GOOGLE_WORKSPACE_ENABLED) return;
  if (!value.GMAIL_SENDER_EMAIL) context.addIssue({ code: "custom", path: ["GMAIL_SENDER_EMAIL"], message: "Required when GOOGLE_WORKSPACE_ENABLED is true" });
  if (!value.GMAIL_CREDENTIALS_B64?.trim() && !value.GOOGLE_WORKSPACE_CREDENTIALS_B64?.trim()) {
    context.addIssue({ code: "custom", path: ["GMAIL_CREDENTIALS_B64"], message: "GMAIL_CREDENTIALS_B64 or GOOGLE_WORKSPACE_CREDENTIALS_B64 is required when Google Workspace is enabled" });
  }
});

// Fails at startup so a missing value never surfaces as a runtime auth bug.
export const env = envSchema.parse(process.env);
