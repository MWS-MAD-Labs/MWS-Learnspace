import "dotenv/config";
import { z } from "zod";

const url = () => z.url().transform((value) => value.replace(/\/+$/, ""));

const envSchema = z.object({
  // Public address of the app. The client serves /api from the same origin.
  APP_BASE_URL: url(),
  HUB_BASE_URL: url(),
  HUB_ACCESS_COOKIE_NAME: z.string().min(1).max(64),
  HUB_SSO_APP_ID: z.string().min(1).max(64),
  CENTRAL_API_BASE_URL: url(),
  CENTRAL_API_TOKEN: z.string().max(512),
  CENTRAL_ORGANIZATION_ID: z.string().max(64),
  // Mail for guardian sign-in codes. Without SMTP_HOST no mail can be sent (tests keep mail in memory).
  SMTP_HOST: z.string().max(255).optional(),
  SMTP_PORT: z.coerce.number().int().min(1).max(65535).default(1025),
  SMTP_SECURE: z.enum(["true", "false"]).default("false").transform((value) => value === "true"),
  SMTP_USER: z.string().max(255).optional(),
  SMTP_PASSWORD: z.string().max(255).optional(),
  SMTP_FROM: z.string().min(1).max(255).default("Learnspace <no-reply@millennia21.id>"),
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
});

// Fails at startup so a missing value never surfaces as a runtime auth bug.
export const env = envSchema.parse(process.env);
