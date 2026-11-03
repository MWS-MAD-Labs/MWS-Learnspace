import { PUBLIC_HUB_BASE_URL } from "$app/env/public";
import { HUB_REQUEST_HEADER, HubPath } from "#lib/constants/api.ts";

// Asks the Hub for a new access token without leaving the page. The refresh
// token stays in the Hub's httpOnly cookie; this code never sees it.
export async function refreshHubToken(): Promise<boolean> {
  try {
    const response = await fetch(`${PUBLIC_HUB_BASE_URL}${HubPath.REFRESH}`, {
      method: "POST",
      credentials: "include",
      headers: HUB_REQUEST_HEADER,
    });
    return response.ok;
  } catch {
    return false;
  }
}
