import { PUBLIC_HUB_BASE_URL } from "$app/env/public";
import { goto } from "$app/navigation";
import { ApiPath, SsoQuery } from "#lib/constants/api.ts";
import { Route } from "#lib/constants/routes.ts";
import { appPath } from "#lib/utils/app-path.ts";

export function ssoUrl(returnTo: string): string {
  const params = new URLSearchParams({ [SsoQuery.RETURN_TO]: returnTo });
  return `${appPath(ApiPath.AUTH_SSO)}?${params}`;
}

// Sends the browser through the Hub and back to the page it is on.
export function redirectToSso() {
  window.location.assign(ssoUrl(window.location.href));
}

// Leaves Learnspace for the Hub. The Hub session stays, so coming back needs no sign-in.
export function goToHub(homeUrl: string = PUBLIC_HUB_BASE_URL) {
  window.location.assign(homeUrl);
}

// Only paths inside the app, so a crafted link can not send anyone elsewhere.
export function safeReturnPath(value: string | null): string {
  if (!value || !value.startsWith("/") || value.startsWith("//") || value.startsWith("/\\")) return Route.HOME;
  return value;
}

// Entry point the Hub opens (/auth/sso). The session gate on the next page does the sign-in.
export function enterApp(url: { searchParams: Pick<URLSearchParams, "get"> }) {
  return goto(safeReturnPath(url.searchParams.get(SsoQuery.RETURN_TO)), { replaceState: true });
}
