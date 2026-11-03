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
  CENTRAL_SYNC_INTERVAL_MINUTES: z.coerce.number().int().min(0).max(1440).default(30),
});

// Fails at startup so a missing value never surfaces as a runtime auth bug.
export const env = envSchema.parse(process.env);
