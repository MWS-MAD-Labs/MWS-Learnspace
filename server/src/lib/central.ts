import { CentralDataClient } from "mws-central-auth/data-client";
import { env } from "./env";

export const centralClient = new CentralDataClient({
  baseUrl: env.CENTRAL_API_BASE_URL,
  token: env.CENTRAL_API_TOKEN,
  organizationId: env.CENTRAL_ORGANIZATION_ID || undefined,
  timeoutMs: 5000,
});
