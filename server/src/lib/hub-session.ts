import { createHubSession } from "mws-central-auth/server";
import { env } from "./env";

export const hubSession = createHubSession({
  hubBaseUrl: env.HUB_BASE_URL,
  cookieName: env.HUB_ACCESS_COOKIE_NAME,
  discovery: false,
});
