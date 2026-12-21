import { CentralDataClient } from "mws-central-auth/data-client";
import { centralOrigin, env } from "./env";

export const centralClient = new CentralDataClient({
  // The package adds /api/internal itself.
  baseUrl: centralOrigin(env.CENTRAL_API_BASE_URL),
  token: env.CENTRAL_API_TOKEN,
  organizationId: env.CENTRAL_ORGANIZATION_ID || undefined,
  timeoutMs: 5000,
});
