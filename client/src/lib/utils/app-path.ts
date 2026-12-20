import { PUBLIC_APP_BASE_PATH } from "$app/env/public";

// Prefix an app-local path with SvelteKit's configured deployment base.
export function appPath(path: string): string {
  if (!PUBLIC_APP_BASE_PATH || !path.startsWith("/") || path.startsWith("//")) return path;
  return `${PUBLIC_APP_BASE_PATH}${path}`;
}
